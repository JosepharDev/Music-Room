import { HttpStatus } from '@nestjs/common';
import type { Namespace, Socket } from 'socket.io';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TokenService } from '../auth/services/token.service.js';
import { AppException } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-code.js';
import { MusicEventsService } from '../music-events/music-events.service.js';
import { PlaylistsService } from '../playlists/playlists.service.js';
import {
  RealtimeEvent,
  eventRoom,
  playlistRoom,
  userRoom,
} from './realtime.events.js';
import {
  COMMAND_LIMIT,
  MAX_RESOURCE_ROOMS,
  RealtimeGateway,
} from './realtime.gateway.js';
import { RealtimeService } from './realtime.service.js';

const PLAYLIST_ID = '11111111-1111-4111-8111-111111111111';
const EVENT_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';

function createSocketMock(
  overrides: Partial<{
    id: string;
    auth: Record<string, unknown>;
    headers: Record<string, string>;
    data: Record<string, unknown>;
    rooms: Set<string>;
  }> = {},
) {
  const rooms = overrides.rooms ?? new Set<string>();
  const join = vi.fn(async (room: string) => {
    rooms.add(room);
  });
  const leave = vi.fn(async (room: string) => {
    rooms.delete(room);
  });
  const emit = vi.fn();
  const disconnect = vi.fn();

  return {
    socket: {
      id: overrides.id ?? 'socket-1',
      handshake: {
        auth: overrides.auth ?? {},
        headers: overrides.headers ?? {},
      },
      data: overrides.data ?? { userId: USER_ID },
      rooms,
      join,
      leave,
      emit,
      disconnect,
    } as unknown as Socket,
    rooms,
    join,
    leave,
    emit,
    disconnect,
  };
}

describe('RealtimeGateway', () => {
  let gateway: RealtimeGateway;
  let middleware: (socket: Socket, next: (err?: Error) => void) => void;

  const tokenService = {
    verifyAccessToken: vi.fn(),
  };
  const realtimeService = {
    bindServer: vi.fn(),
  };
  const playlistsService = {
    getRealtimeAccess: vi.fn(),
  };
  const musicEventsService = {
    getRealtimeAccess: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    gateway = new RealtimeGateway(
      tokenService as unknown as TokenService,
      realtimeService as unknown as RealtimeService,
      playlistsService as unknown as PlaylistsService,
      musicEventsService as unknown as MusicEventsService,
    );

    const namespaceMock = {
      use: vi.fn((fn: typeof middleware) => {
        middleware = fn;
      }),
    } as unknown as Namespace;

    gateway.afterInit(namespaceMock);
  });

  it('authenticates handshake tokens from auth.token or Authorization header and rejects invalid tokens', () => {
    expect(realtimeService.bindServer).toHaveBeenCalledTimes(1);

    const missing = createSocketMock();
    const nextMissing = vi.fn();
    middleware(missing.socket, nextMissing);
    expect(nextMissing).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Missing access token.',
        data: { code: ErrorCode.INVALID_ACCESS_TOKEN },
      }),
    );

    tokenService.verifyAccessToken.mockReturnValueOnce({
      sub: USER_ID,
      exp: 1_900_000_000,
    });
    const validAuth = createSocketMock({
      auth: { token: 'Bearer valid-jwt-token' },
    });
    const nextValid = vi.fn();
    middleware(validAuth.socket, nextValid);
    expect(tokenService.verifyAccessToken).toHaveBeenCalledWith(
      'valid-jwt-token',
    );
    expect(validAuth.socket.data).toEqual({
      userId: USER_ID,
      tokenExpiresAt: 1_900_000_000,
    });
    expect(nextValid).toHaveBeenCalledWith();

    tokenService.verifyAccessToken.mockImplementationOnce(() => {
      throw new Error('jwt expired');
    });
    const expired = createSocketMock({
      headers: { authorization: 'Bearer expired-jwt' },
    });
    const nextExpired = vi.fn();
    middleware(expired.socket, nextExpired);
    expect(nextExpired).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Invalid or expired access token.',
        data: { code: ErrorCode.INVALID_ACCESS_TOKEN },
      }),
    );
  });

  it('joins the user room on connect and disconnects when the JWT expires', async () => {
    vi.useFakeTimers();
    try {
      const nowSeconds = Math.floor(Date.now() / 1000);
      const client = createSocketMock({
        data: { userId: USER_ID, tokenExpiresAt: nowSeconds + 5 },
      });

      await gateway.handleConnection(client.socket);
      expect(client.join).toHaveBeenCalledWith(userRoom(USER_ID));

      vi.advanceTimersByTime(5_000);
      expect(client.emit).toHaveBeenCalledWith(
        RealtimeEvent.AUTH_EXPIRED,
        expect.objectContaining({ at: expect.any(String) }),
      );
      expect(client.disconnect).toHaveBeenCalledWith(true);

      gateway.handleDisconnect(client.socket);
    } finally {
      vi.useRealTimers();
    }
  });

  it('validates playlistId, checks access, and joins/leaves playlist rooms', async () => {
    const client = createSocketMock();

    const invalid = await gateway.joinPlaylist(client.socket, {
      playlistId: 'not-a-uuid',
    });
    expect(invalid).toEqual({
      ok: false,
      error: {
        code: ErrorCode.VALIDATION_ERROR,
        message: 'playlistId must be a UUID v4.',
      },
    });

    playlistsService.getRealtimeAccess.mockRejectedValueOnce(
      new AppException(
        ErrorCode.NOT_FOUND,
        'Playlist not found.',
        HttpStatus.NOT_FOUND,
      ),
    );
    const denied = await gateway.joinPlaylist(client.socket, {
      playlistId: PLAYLIST_ID,
    });
    expect(denied).toEqual({
      ok: false,
      error: {
        code: ErrorCode.NOT_FOUND,
        message: 'Playlist not found.',
      },
    });
    expect(client.join).not.toHaveBeenCalled();

    playlistsService.getRealtimeAccess.mockResolvedValueOnce({ version: 7 });
    const joined = await gateway.joinPlaylist(client.socket, {
      playlistId: PLAYLIST_ID,
    });
    expect(joined).toEqual({
      ok: true,
      data: { playlistId: PLAYLIST_ID, version: 7 },
    });
    expect(client.rooms.has(playlistRoom(PLAYLIST_ID))).toBe(true);

    const left = await gateway.leavePlaylist(client.socket, {
      playlistId: PLAYLIST_ID,
    });
    expect(left).toEqual({
      ok: true,
      data: { playlistId: PLAYLIST_ID },
    });
    expect(client.rooms.has(playlistRoom(PLAYLIST_ID))).toBe(false);
  });

  it('validates eventId, checks access, and joins/leaves music-event rooms', async () => {
    const client = createSocketMock();

    musicEventsService.getRealtimeAccess.mockResolvedValueOnce({
      playbackVersion: 2,
      status: 'OPEN',
    });
    const joined = await gateway.joinEvent(client.socket, {
      eventId: EVENT_ID,
    });
    expect(joined).toEqual({
      ok: true,
      data: { eventId: EVENT_ID, playbackVersion: 2, status: 'OPEN' },
    });
    expect(client.rooms.has(eventRoom(EVENT_ID))).toBe(true);

    const left = await gateway.leaveEvent(client.socket, {
      eventId: EVENT_ID,
    });
    expect(left).toEqual({
      ok: true,
      data: { eventId: EVENT_ID },
    });
    expect(client.rooms.has(eventRoom(EVENT_ID))).toBe(false);
  });

  it('enforces room caps and per-socket command rate limits', async () => {
    const prefilledRooms = new Set<string>();
    for (let i = 0; i < MAX_RESOURCE_ROOMS; i += 1) {
      prefilledRooms.add(`playlist:${i}`);
    }
    const cappedClient = createSocketMock({
      id: 'capped-socket',
      rooms: prefilledRooms,
    });

    const capped = await gateway.joinPlaylist(cappedClient.socket, {
      playlistId: PLAYLIST_ID,
    });
    expect(capped).toEqual({
      ok: false,
      error: {
        code: ErrorCode.RATE_LIMIT_EXCEEDED,
        message: `A connection can follow at most ${MAX_RESOURCE_ROOMS} rooms.`,
      },
    });

    const spamClient = createSocketMock({ id: 'spam-socket' });
    for (let i = 0; i < COMMAND_LIMIT; i += 1) {
      await gateway.leavePlaylist(spamClient.socket, {
        playlistId: PLAYLIST_ID,
      });
    }
    const throttled = await gateway.leavePlaylist(spamClient.socket, {
      playlistId: PLAYLIST_ID,
    });
    expect(throttled).toEqual({
      ok: false,
      error: {
        code: ErrorCode.RATE_LIMIT_EXCEEDED,
        message: 'Too many realtime commands. Slow down.',
      },
    });
  });
});
