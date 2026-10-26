import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { io, type Socket as ClientSocket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { GlobalExceptionFilter } from '../src/common/errors/global-exception.filter.js';
import { MusicEventsController } from '../src/music-events/music-events.controller.js';
import { MusicEventsService } from '../src/music-events/music-events.service.js';
import { PlaylistsController } from '../src/playlists/playlists.controller.js';
import { PlaylistsService } from '../src/playlists/playlists.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  REALTIME_NAMESPACE,
  type RealtimeAck,
  RealtimeCommand,
  RealtimeEvent,
} from '../src/realtime/realtime.events.js';
import { RealtimeGateway } from '../src/realtime/realtime.gateway.js';
import { RealtimeService } from '../src/realtime/realtime.service.js';

const databaseUrl = process.env.REALTIME_TEST_DATABASE_URL;
const run = databaseUrl ? describe : describe.skip;

function waitForEvent<T>(socket: ClientSocket, event: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for socket event "${event}"`));
    }, 5_000);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

run('Realtime Socket.IO Gateway (Playlists & Music Events)', () => {
  let app: INestApplication;
  let baseUrl: string;
  let prisma: PrismaService;
  let tokens: TokenService;
  let owner: string;
  let invitee: string;
  let outsider: string;
  const users: string[] = [];
  const sockets: ClientSocket[] = [];

  const authHeader = (userId: string) => ({
    Authorization: `Bearer ${tokens.generateAccessToken(userId)}`,
  });

  async function createUser() {
    const id = randomUUID();
    await prisma.user.create({
      data: {
        id,
        username: `realtime-test-${id}`,
        email: `${id}@realtime-test.invalid`,
      },
    });
    users.push(id);
    return id;
  }

  function connectClient(userId?: string): Promise<ClientSocket> {
    return new Promise((resolve, reject) => {
      const socket = io(`${baseUrl}${REALTIME_NAMESPACE}`, {
        transports: ['websocket'],
        forceNew: true,
        reconnection: false,
        auth: userId
          ? { token: tokens.generateAccessToken(userId) }
          : undefined,
      });
      sockets.push(socket);
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', (err) => reject(err));
    });
  }

  beforeAll(async () => {
    if (!databaseUrl) {
      throw new Error('REALTIME_TEST_DATABASE_URL is required.');
    }
    process.env.DATABASE_URL = databaseUrl;
    process.env.JWT_SECRET = 'realtime-integration-test-only-secret-32-bytes';

    prisma = new PrismaService();
    await prisma.$connect();
    tokens = new TokenService();
    const realtime = new RealtimeService();
    const playlists = new PlaylistsService(prisma, realtime);
    const musicEvents = new MusicEventsService(prisma, realtime);

    const moduleRef = await Test.createTestingModule({
      controllers: [PlaylistsController, MusicEventsController],
      providers: [
        { provide: PrismaService, useValue: prisma },
        { provide: TokenService, useValue: tokens },
        { provide: RealtimeService, useValue: realtime },
        { provide: PlaylistsService, useValue: playlists },
        { provide: MusicEventsService, useValue: musicEvents },
        JwtAuthGuard,
        RealtimeGateway,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.listen(0, '127.0.0.1');

    const address = app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;

    owner = await createUser();
    invitee = await createUser();
    outsider = await createUser();
  }, 30_000);

  afterAll(async () => {
    for (const socket of sockets) {
      socket.disconnect();
    }
    if (prisma && users.length) {
      await prisma.user.deleteMany({ where: { id: { in: users } } });
    }
    if (app) await app.close();
    if (prisma) await prisma.$disconnect();
  });

  it('rejects unauthenticated socket handshakes', async () => {
    await expect(connectClient()).rejects.toThrow('Missing access token.');
  });

  it('broadcasts playlist updates, invitations, and revocations in real time', async () => {
    const ownerSocket = await connectClient(owner);
    const inviteeSocket = await connectClient(invitee);
    const outsiderSocket = await connectClient(outsider);

    const created = await request(app.getHttpServer())
      .post('/api/v1/playlists')
      .set(authHeader(owner))
      .send({
        title: 'Realtime Private Playlist',
        visibility: 'PRIVATE',
        editLicense: 'INVITED_ONLY',
      })
      .expect(201);

    const playlistId = created.body.data.playlist.id as string;

    // Outsider cannot join a private playlist room
    const outsiderJoin = (await outsiderSocket.emitWithAck(
      RealtimeCommand.PLAYLIST_JOIN,
      { playlistId },
    )) as RealtimeAck<{ playlistId: string; version: number }>;
    expect(outsiderJoin.ok).toBe(false);

    // Owner invites invitee -> invitee receives playlist:invited on their personal room
    const invitedNoticePromise = waitForEvent<{ id: string }>(
      inviteeSocket,
      RealtimeEvent.PLAYLIST_INVITED,
    );
    await request(app.getHttpServer())
      .post(`/api/v1/playlists/${playlistId}/invitations`)
      .set(authHeader(owner))
      .send({ inviteeId: invitee })
      .expect(201);
    const invitedNotice = await invitedNoticePromise;
    expect(invitedNotice.id).toBe(playlistId);

    // Both owner and invitee join the playlist room
    const ownerJoin = (await ownerSocket.emitWithAck(
      RealtimeCommand.PLAYLIST_JOIN,
      { playlistId },
    )) as RealtimeAck<{ playlistId: string; version: number }>;
    const inviteeJoin = (await inviteeSocket.emitWithAck(
      RealtimeCommand.PLAYLIST_JOIN,
      { playlistId },
    )) as RealtimeAck<{ playlistId: string; version: number }>;
    expect(ownerJoin).toEqual({
      ok: true,
      data: { playlistId, version: 0 },
    });
    expect(inviteeJoin).toEqual({
      ok: true,
      data: { playlistId, version: 0 },
    });

    // Invitee adds a track -> owner receives playlist:updated with version: 1
    const updatedPromise = waitForEvent<{
      playlistId: string;
      version: number;
      reason: string;
    }>(ownerSocket, RealtimeEvent.PLAYLIST_UPDATED);
    await request(app.getHttpServer())
      .post(`/api/v1/playlists/${playlistId}/tracks`)
      .set(authHeader(invitee))
      .send({ title: 'Realtime Track 1' })
      .expect(201);
    const updated = await updatedPromise;
    expect(updated).toEqual(
      expect.objectContaining({
        playlistId,
        version: 1,
        reason: 'track.added',
      }),
    );

    // Owner revokes invitee -> invitee receives access:revoked and is evicted from the room
    const revokedPromise = waitForEvent<{ resource: string; id: string }>(
      inviteeSocket,
      RealtimeEvent.ACCESS_REVOKED,
    );
    await request(app.getHttpServer())
      .delete(`/api/v1/playlists/${playlistId}/invitations/${invitee}`)
      .set(authHeader(owner))
      .expect(200);
    const revoked = await revokedPromise;
    expect(revoked).toEqual(
      expect.objectContaining({
        resource: 'playlist',
        id: playlistId,
      }),
    );
  });

  it('broadcasts music-event track suggestions, votes, and playback advances in real time', async () => {
    const ownerSocket = await connectClient(owner);
    const voterSocket = await connectClient(invitee);

    const created = await request(app.getHttpServer())
      .post('/api/v1/music-events')
      .set(authHeader(owner))
      .send({
        title: 'Realtime Voting Room',
        visibility: 'PUBLIC',
        votingLicense: 'OPEN',
      })
      .expect(201);

    const eventId = created.body.data.event.id as string;

    const joinRes = (await ownerSocket.emitWithAck(RealtimeCommand.EVENT_JOIN, {
      eventId,
    })) as RealtimeAck<{
      eventId: string;
      playbackVersion: number;
      status: string;
    }>;
    expect(joinRes).toEqual({
      ok: true,
      data: { eventId, playbackVersion: 0, status: 'OPEN' },
    });
    await voterSocket.emitWithAck(RealtimeCommand.EVENT_JOIN, { eventId });

    const suggestedPromise = waitForEvent<{
      eventId: string;
      reason: string;
      trackId?: string;
    }>(ownerSocket, RealtimeEvent.EVENT_UPDATED);
    const trackRes = await request(app.getHttpServer())
      .post(`/api/v1/music-events/${eventId}/tracks`)
      .set(authHeader(invitee))
      .send({ title: 'Voted Song' })
      .expect(201);
    const trackId = trackRes.body.data.track.id as string;
    const suggested = await suggestedPromise;
    expect(suggested).toEqual(
      expect.objectContaining({
        eventId,
        reason: 'track.suggested',
        trackId,
      }),
    );

    const votedPromise = waitForEvent<{
      eventId: string;
      reason: string;
      trackId?: string;
    }>(ownerSocket, RealtimeEvent.EVENT_UPDATED);
    await request(app.getHttpServer())
      .post(`/api/v1/music-events/${eventId}/tracks/${trackId}/votes`)
      .set(authHeader(invitee))
      .send({})
      .expect(201);
    const voted = await votedPromise;
    expect(voted).toEqual(
      expect.objectContaining({
        eventId,
        reason: 'vote.added',
        trackId,
      }),
    );

    const advancedPromise = waitForEvent<{
      eventId: string;
      reason: string;
      playbackVersion?: number;
    }>(voterSocket, RealtimeEvent.EVENT_UPDATED);
    await request(app.getHttpServer())
      .post(`/api/v1/music-events/${eventId}/playback/advance`)
      .set(authHeader(owner))
      .send({ expectedPlaybackVersion: 0 })
      .expect(201);
    const advanced = await advancedPromise;
    expect(advanced).toEqual(
      expect.objectContaining({
        eventId,
        reason: 'playback.advanced',
        playbackVersion: 1,
      }),
    );
  });
});
