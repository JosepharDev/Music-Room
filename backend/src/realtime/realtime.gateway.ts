import { HttpException, Logger } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';

import { TokenService } from '../auth/services/token.service.js';
import { ErrorCode } from '../common/errors/error-code.js';
import { MusicEventsService } from '../music-events/music-events.service.js';
import { PlaylistsService } from '../playlists/playlists.service.js';
import {
  REALTIME_NAMESPACE,
  type RealtimeAck,
  RealtimeCommand,
  RealtimeEvent,
  eventRoom,
  playlistRoom,
  userRoom,
} from './realtime.events.js';
import { RealtimeService } from './realtime.service.js';

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Commands allowed per socket in one rate window. */
export const COMMAND_LIMIT = 30;
export const COMMAND_WINDOW_MS = 10_000;
/** Resource rooms a single socket may join (its private user room excluded). */
export const MAX_RESOURCE_ROOMS = 50;

interface SocketData {
  userId: string;
  tokenExpiresAt?: number;
}

type ConnectError = Error & { data?: { code: string } };

/**
 * Socket.IO entry point at the `/realtime` namespace.
 *
 * - The handshake must carry a valid access token, so every socket belongs to
 *   an authenticated user. The socket is disconnected when the token expires.
 * - Each socket automatically joins its private `user:<id>` room, used for
 *   invitation notices.
 * - Joining a playlist or event room runs the same access check as the REST
 *   API. Users can never subscribe to a resource they cannot read.
 *
 * The global HTTP throttler does not understand socket contexts, so this
 * gateway skips it and applies its own per-socket command limit.
 */
@SkipThrottle()
@WebSocketGateway({ namespace: REALTIME_NAMESPACE, cors: { origin: '*' } })
export class RealtimeGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly expiryTimers = new Map<string, NodeJS.Timeout>();
  private readonly commandWindows = new Map<
    string,
    { startedAt: number; count: number }
  >();

  constructor(
    private readonly tokenService: TokenService,
    private readonly realtime: RealtimeService,
    private readonly playlists: PlaylistsService,
    private readonly musicEvents: MusicEventsService,
  ) {}

  afterInit(server: Namespace) {
    this.realtime.bindServer(server);
    server.use((socket, next) => {
      const token = this.extractToken(socket);
      if (!token) {
        next(this.connectError('Missing access token.'));
        return;
      }
      try {
        const payload = this.tokenService.verifyAccessToken(token);
        const data: SocketData = {
          userId: payload.sub,
          tokenExpiresAt: payload.exp,
        };
        socket.data = data;
        next();
      } catch {
        next(this.connectError('Invalid or expired access token.'));
      }
    });
  }

  async handleConnection(client: Socket) {
    const { userId, tokenExpiresAt } = client.data as SocketData;
    await client.join(userRoom(userId));

    if (tokenExpiresAt) {
      const remainingMs = Math.max(0, tokenExpiresAt * 1000 - Date.now());
      const timer = setTimeout(() => {
        client.emit(RealtimeEvent.AUTH_EXPIRED, {
          at: new Date().toISOString(),
        });
        client.disconnect(true);
      }, remainingMs);
      timer.unref();
      this.expiryTimers.set(client.id, timer);
    }
  }

  handleDisconnect(client: Socket) {
    const timer = this.expiryTimers.get(client.id);
    if (timer) {
      clearTimeout(timer);
      this.expiryTimers.delete(client.id);
    }
    this.commandWindows.delete(client.id);
  }

  @SubscribeMessage(RealtimeCommand.PLAYLIST_JOIN)
  async joinPlaylist(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: unknown,
  ): Promise<RealtimeAck<{ playlistId: string; version: number }>> {
    const rejected = this.guardCommand(client);
    if (rejected) return rejected;

    const playlistId = this.readId(body, 'playlistId');
    if (!playlistId) return this.invalidId('playlistId');

    const room = playlistRoom(playlistId);
    if (!client.rooms.has(room) && this.resourceRoomCount(client) >= MAX_RESOURCE_ROOMS) {
      return this.fail(
        ErrorCode.RATE_LIMIT_EXCEEDED,
        `A connection can follow at most ${MAX_RESOURCE_ROOMS} rooms.`,
      );
    }

    try {
      const { version } = await this.playlists.getRealtimeAccess(
        playlistId,
        this.userId(client),
      );
      await client.join(room);
      return { ok: true, data: { playlistId, version } };
    } catch (error) {
      return this.failFrom(error);
    }
  }

  @SubscribeMessage(RealtimeCommand.PLAYLIST_LEAVE)
  async leavePlaylist(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: unknown,
  ): Promise<RealtimeAck<{ playlistId: string }>> {
    const rejected = this.guardCommand(client);
    if (rejected) return rejected;

    const playlistId = this.readId(body, 'playlistId');
    if (!playlistId) return this.invalidId('playlistId');

    await client.leave(playlistRoom(playlistId));
    return { ok: true, data: { playlistId } };
  }

  @SubscribeMessage(RealtimeCommand.EVENT_JOIN)
  async joinEvent(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: unknown,
  ): Promise<
    RealtimeAck<{ eventId: string; playbackVersion: number; status: string }>
  > {
    const rejected = this.guardCommand(client);
    if (rejected) return rejected;

    const eventId = this.readId(body, 'eventId');
    if (!eventId) return this.invalidId('eventId');

    const room = eventRoom(eventId);
    if (!client.rooms.has(room) && this.resourceRoomCount(client) >= MAX_RESOURCE_ROOMS) {
      return this.fail(
        ErrorCode.RATE_LIMIT_EXCEEDED,
        `A connection can follow at most ${MAX_RESOURCE_ROOMS} rooms.`,
      );
    }

    try {
      const { playbackVersion, status } =
        await this.musicEvents.getRealtimeAccess(eventId, this.userId(client));
      await client.join(room);
      return { ok: true, data: { eventId, playbackVersion, status } };
    } catch (error) {
      return this.failFrom(error);
    }
  }

  @SubscribeMessage(RealtimeCommand.EVENT_LEAVE)
  async leaveEvent(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: unknown,
  ): Promise<RealtimeAck<{ eventId: string }>> {
    const rejected = this.guardCommand(client);
    if (rejected) return rejected;

    const eventId = this.readId(body, 'eventId');
    if (!eventId) return this.invalidId('eventId');

    await client.leave(eventRoom(eventId));
    return { ok: true, data: { eventId } };
  }

  private extractToken(socket: Socket): string | null {
    const auth = socket.handshake.auth as { token?: unknown } | undefined;
    if (typeof auth?.token === 'string' && auth.token) {
      return auth.token.replace(/^Bearer\s+/i, '');
    }
    const header = socket.handshake.headers.authorization;
    if (typeof header === 'string') {
      const [type, token] = header.split(' ');
      if (type === 'Bearer' && token) return token;
    }
    return null;
  }

  private connectError(message: string): ConnectError {
    const error: ConnectError = new Error(message);
    error.data = { code: ErrorCode.INVALID_ACCESS_TOKEN };
    return error;
  }

  private guardCommand(client: Socket) {
    const now = Date.now();
    const window = this.commandWindows.get(client.id);
    if (!window || now - window.startedAt >= COMMAND_WINDOW_MS) {
      this.commandWindows.set(client.id, { startedAt: now, count: 1 });
      return null;
    }
    window.count += 1;
    if (window.count > COMMAND_LIMIT) {
      return this.fail(
        ErrorCode.RATE_LIMIT_EXCEEDED,
        'Too many realtime commands. Slow down.',
      );
    }
    return null;
  }

  private readId(body: unknown, key: 'playlistId' | 'eventId') {
    if (typeof body !== 'object' || body === null) return null;
    const value = (body as Record<string, unknown>)[key];
    return typeof value === 'string' && UUID_V4.test(value) ? value : null;
  }

  private invalidId(key: string) {
    return this.fail(ErrorCode.VALIDATION_ERROR, `${key} must be a UUID v4.`);
  }

  private resourceRoomCount(client: Socket) {
    let count = 0;
    for (const room of client.rooms) {
      if (room.startsWith('playlist:') || room.startsWith('event:')) count += 1;
    }
    return count;
  }

  private userId(client: Socket) {
    return (client.data as SocketData).userId;
  }

  private fail(code: string, message: string): { ok: false; error: { code: string; message: string } } {
    return { ok: false, error: { code, message } };
  }

  private failFrom(error: unknown) {
    if (error instanceof HttpException) {
      const response = error.getResponse() as {
        error?: { code?: string; message?: string };
      };
      if (response.error?.code) {
        return this.fail(
          response.error.code,
          response.error.message ?? error.message,
        );
      }
    }
    this.logger.error(`Realtime command failed: ${String(error)}`);
    return this.fail(
      ErrorCode.INTERNAL_SERVER_ERROR,
      'Realtime command failed.',
    );
  }
}
