import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { MusicEventsController } from '../src/music-events/music-events.controller.js';
import { MusicEventsService } from '../src/music-events/music-events.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { GlobalExceptionFilter } from '../src/common/errors/global-exception.filter.js';

const databaseUrl = process.env.VOTING_TEST_DATABASE_URL;
const run = databaseUrl ? describe : describe.skip;

run('Music events HTTP and PostgreSQL concurrency', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let service: MusicEventsService;
  let tokens: TokenService;
  let owner: string;
  let invitee: string;
  let outsider: string;
  const users: string[] = [];
  const base = '/api/v1/music-events';
  const auth = (id: string) => ({
    Authorization: `Bearer ${tokens.generateAccessToken(id)}`,
  });

  async function createUser() {
    const id = randomUUID();
    await prisma.user.create({
      data: {
        id,
        username: `voting-test-${id}`,
        email: `${id}@voting-test.invalid`,
      },
    });
    users.push(id);
    return id;
  }

  async function room(
    visibility: 'PUBLIC' | 'PRIVATE' = 'PUBLIC',
    votingLicense: 'OPEN' | 'INVITED_ONLY' | 'GEO_TEMPORAL' = 'OPEN',
  ) {
    return (
      await service.createEvent(owner, {
        title: 'Integration room',
        visibility,
        votingLicense,
        ...(votingLicense === 'GEO_TEMPORAL' && {
          latitude: 33.57,
          longitude: -7.59,
          radiusKm: 1,
          votingStartsAt: new Date(Date.now() - 60_000).toISOString(),
          votingEndsAt: new Date(Date.now() + 60_000).toISOString(),
        }),
      })
    ).data.event.id;
  }

  async function track(eventId: string, title = 'Track') {
    return (
      await service.suggestTrack(eventId, owner, {
        title,
        sourceUrl: 'https://example.com/audio.mp3',
      })
    ).data.track.id;
  }

  beforeAll(async () => {
    if (
      !databaseUrl ||
      !/^\/[^/]*voting_test[^/]*$/.test(new URL(databaseUrl).pathname)
    ) {
      throw new Error('Use a dedicated database with voting_test in its name.');
    }
    process.env.DATABASE_URL = databaseUrl;
    process.env.JWT_SECRET = 'voting-integration-test-only-secret-32-bytes';
    prisma = new PrismaService();
    await prisma.$connect();
    service = new MusicEventsService(prisma);
    tokens = new TokenService();
    const module = await Test.createTestingModule({
      controllers: [MusicEventsController],
      providers: [
        { provide: MusicEventsService, useValue: service },
        { provide: TokenService, useValue: tokens },
        JwtAuthGuard,
      ],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
    owner = await createUser();
    invitee = await createUser();
    outsider = await createUser();
  }, 30_000);

  afterAll(async () => {
    if (prisma && users.length)
      await prisma.user.deleteMany({ where: { id: { in: users } } });
    if (app) await app.close();
    if (prisma) await prisma.$disconnect();
  });

  it('requires authentication, rejects invalid UUIDs and unknown/null settings', async () => {
    await request(app.getHttpServer()).get(base).expect(401);
    await request(app.getHttpServer())
      .get(`${base}/invalid`)
      .set(auth(owner))
      .expect(400);
    await request(app.getHttpServer())
      .post(base)
      .set(auth(owner))
      .send({ title: 'Room', visibility: null })
      .expect(400);
    await request(app.getHttpServer())
      .post(base)
      .set(auth(owner))
      .send({ title: 'Room', unknown: true })
      .expect(400);
    await request(app.getHttpServer())
      .post(base)
      .set(auth(owner))
      .send({ title: 'Room', votingLicense: 'GEO_TEMPORAL' })
      .expect(400);
  });

  it('supports owner CRUD, private discovery, invitations and queued-track removal over HTTP', async () => {
    const created = await request(app.getHttpServer())
      .post(base)
      .set(auth(owner))
      .send({ title: 'Private HTTP room', visibility: 'PRIVATE' })
      .expect(201);
    const eventId = created.body.data.event.id as string;
    await request(app.getHttpServer())
      .get(`${base}/${eventId}`)
      .set(auth(owner))
      .expect(200);
    await request(app.getHttpServer())
      .get(`${base}/${eventId}`)
      .set(auth(outsider))
      .expect(404);
    const visible = await request(app.getHttpServer())
      .get(base)
      .set(auth(outsider))
      .expect(200);
    expect(
      visible.body.data.events.some(
        (event: { id: string }) => event.id === eventId,
      ),
    ).toBe(false);
    await request(app.getHttpServer())
      .post(`${base}/${eventId}/invitations`)
      .set(auth(owner))
      .send({ inviteeId: invitee })
      .expect(201);
    await request(app.getHttpServer())
      .post(`${base}/${eventId}/invitations`)
      .set(auth(owner))
      .send({ inviteeId: invitee })
      .expect(409);
    const suggestion = await request(app.getHttpServer())
      .post(`${base}/${eventId}/tracks`)
      .set(auth(invitee))
      .send({ title: 'A suggestion' })
      .expect(201);
    const trackId = suggestion.body.data.track.id as string;
    const queue = await request(app.getHttpServer())
      .get(`${base}/${eventId}/tracks`)
      .set(auth(invitee))
      .expect(200);
    expect(queue.body.data.tracks[0]).toMatchObject({
      id: trackId,
      voteCount: 0,
      hasVoted: false,
    });
    await request(app.getHttpServer())
      .delete(`${base}/${eventId}/tracks/${trackId}`)
      .set(auth(invitee))
      .expect(404);
    await request(app.getHttpServer())
      .delete(`${base}/${eventId}/tracks/${trackId}`)
      .set(auth(owner))
      .expect(200);
    expect(
      (await service.listQueuedTracks(eventId, owner)).data.tracks,
    ).toHaveLength(0);
    await request(app.getHttpServer())
      .delete(`${base}/${eventId}`)
      .set(auth(owner))
      .expect(200);
    await request(app.getHttpServer())
      .get(`${base}/${eventId}`)
      .set(auth(owner))
      .expect(404);
    expect(await prisma.eventInvitation.count({ where: { eventId } })).toBe(0);
    expect(await prisma.trackSuggestion.count({ where: { eventId } })).toBe(0);
  });

  it.each(['PUBLIC', 'PRIVATE'] as const)(
    'enforces all licenses independently of %s visibility',
    async (visibility) => {
      for (const license of ['OPEN', 'INVITED_ONLY', 'GEO_TEMPORAL'] as const) {
        const eventId = await room(visibility, license);
        const trackId = await track(eventId);
        await request(app.getHttpServer())
          .post(`${base}/${eventId}/invitations`)
          .set(auth(owner))
          .send({ inviteeId: invitee })
          .expect(201);
        for (const id of [owner, invitee, outsider]) {
          const expected =
            visibility === 'PRIVATE' && id === outsider
              ? 404
              : license === 'INVITED_ONLY' && id === outsider
                ? 403
                : 201;
          await request(app.getHttpServer())
            .post(`${base}/${eventId}/tracks/${trackId}/votes`)
            .set(auth(id))
            .send({ latitude: 33.57, longitude: -7.59 })
            .expect(expected);
        }
        if (license === 'GEO_TEMPORAL') {
          await request(app.getHttpServer())
            .delete(`${base}/${eventId}/tracks/${trackId}/votes`)
            .set(auth(invitee))
            .expect(200);
          await request(app.getHttpServer())
            .post(`${base}/${eventId}/tracks/${trackId}/votes`)
            .set(auth(invitee))
            .send({ latitude: 0, longitude: 0 })
            .expect(403);
        }
      }
    },
  );

  it('merges partial settings, blocks invalid windows, and rejects non-owner changes', async () => {
    const eventId = await room('PUBLIC', 'GEO_TEMPORAL');
    await request(app.getHttpServer())
      .patch(`${base}/${eventId}`)
      .set(auth(owner))
      .send({ radiusKm: 2 })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`${base}/${eventId}`)
      .set(auth(owner))
      .send({ votingEndsAt: '2000-01-01T00:00:00Z' })
      .expect(400);
    await request(app.getHttpServer())
      .patch(`${base}/${eventId}`)
      .set(auth(owner))
      .send({ latitude: null })
      .expect(400);
    await request(app.getHttpServer())
      .patch(`${base}/${eventId}`)
      .set(auth(owner))
      .send({})
      .expect(400);
    await request(app.getHttpServer())
      .patch(`${base}/${eventId}`)
      .set(auth(outsider))
      .send({ title: 'Stolen' })
      .expect(404);
    await request(app.getHttpServer())
      .delete(`${base}/${eventId}`)
      .set(auth(outsider))
      .expect(404);
  });

  it('serializes duplicate votes and competing withdrawals without 500s', async () => {
    const eventId = await room();
    const trackId = await track(eventId);
    const url = `${base}/${eventId}/tracks/${trackId}/votes`;
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        request(app.getHttpServer()).post(url).set(auth(invitee)).send({}),
      ),
    );
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409, 409, 409, 409, 409, 409, 409,
    ]);
    expect(await prisma.trackVote.count({ where: { trackId } })).toBe(1);
    const deletes = await Promise.all(
      Array.from({ length: 4 }, () =>
        request(app.getHttpServer()).delete(url).set(auth(invitee)),
      ),
    );
    expect(deletes.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 404, 404, 404,
    ]);
    expect(await prisma.trackVote.count({ where: { trackId } })).toBe(0);
  });

  it('counts many concurrent voters on same and different tracks and reports hasVoted', async () => {
    const eventId = await room();
    const a = await track(eventId, 'A');
    const b = await track(eventId, 'B');
    const voters = await Promise.all(
      Array.from({ length: 10 }, () => createUser()),
    );
    const results = await Promise.all(
      voters.flatMap((id) =>
        [a, b].map((trackId) => service.voteForTrack(eventId, trackId, id)),
      ),
    );
    expect(results).toHaveLength(20);
    const state = await service.getState(eventId, voters[0]);
    expect(state.data.tracks.map((t) => [t.voteCount, t.hasVoted])).toEqual([
      [10, true],
      [10, true],
    ]);
    await prisma.user.delete({ where: { id: voters[0] } });
    const after = await service.getState(eventId, owner);
    expect(after.data.tracks.map((t) => [t.voteCount, t.hasVoted])).toEqual([
      [9, false],
      [9, false],
    ]);
  }, 30_000);

  it('ranks ties deterministically and advances only once for competing callbacks', async () => {
    const eventId = await room();
    const a = await track(eventId, 'A');
    const b = await track(eventId, 'B');
    await service.voteForTrack(eventId, b, invitee);
    const results = await Promise.all(
      [0, 0].map((expectedPlaybackVersion) =>
        request(app.getHttpServer())
          .post(`${base}/${eventId}/playback/advance`)
          .set(auth(owner))
          .send({ expectedPlaybackVersion }),
      ),
    );
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409,
    ]);
    const state = await service.getState(eventId, owner);
    expect(state.data.currentTrack?.id).toBe(b);
    expect(state.data.tracks.map((t) => t.id)).toEqual([a]);
    expect(state.data.event.playbackVersion).toBe(1);
    expect(
      await prisma.trackSuggestion.count({
        where: { eventId, status: 'PLAYING' },
      }),
    ).toBe(1);
    await expect(
      prisma.trackSuggestion.update({
        where: { id: a },
        data: { status: 'PLAYING' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await request(app.getHttpServer())
      .post(`${base}/${eventId}/tracks/${b}/votes`)
      .set(auth(owner))
      .send({})
      .expect(404);
    await request(app.getHttpServer())
      .post(`${base}/${eventId}/playback/advance`)
      .set(auth(invitee))
      .send({ expectedPlaybackVersion: 1 })
      .expect(404);
  });

  it('uses id to break exact vote/time ties', async () => {
    const eventId = await room();
    const a = await track(eventId);
    const b = await track(eventId);
    await prisma.trackSuggestion.updateMany({
      where: { eventId },
      data: { createdAt: new Date('2026-01-01T00:00:00Z') },
    });
    expect(
      (await service.listQueuedTracks(eventId, owner)).data.tracks.map(
        (t) => t.id,
      ),
    ).toEqual([a, b].sort());
  });

  it('rechecks revoked private access for polling and withdrawal', async () => {
    const eventId = await room('PRIVATE');
    const trackId = await track(eventId);
    await service.inviteUser(eventId, owner, { inviteeId: invitee });
    await service.voteForTrack(eventId, trackId, invitee);
    await request(app.getHttpServer())
      .get(`${base}/${eventId}/state`)
      .set(auth(invitee))
      .expect(200);
    await request(app.getHttpServer())
      .delete(`${base}/${eventId}/invitations/${invitee}`)
      .set(auth(owner))
      .expect(200);
    await request(app.getHttpServer())
      .get(`${base}/${eventId}/state`)
      .set(auth(invitee))
      .expect(404);
    await request(app.getHttpServer())
      .delete(`${base}/${eventId}/tracks/${trackId}/votes`)
      .set(auth(invitee))
      .expect(404);
  });

  it('serializes votes against removal and advance without orphaned votes', async () => {
    for (const action of ['remove', 'advance']) {
      const eventId = await room();
      const trackId = await track(eventId);
      const results = await Promise.allSettled([
        service.voteForTrack(eventId, trackId, invitee),
        action === 'remove'
          ? service.removeTrack(eventId, trackId, owner)
          : service.advancePlayback(eventId, owner, 0),
      ]);
      expect(results[1].status).toBe('fulfilled');
      if (results[0].status === 'rejected')
        expect(results[0].reason.getStatus()).toBe(404);
      expect(await prisma.trackVote.count({ where: { trackId } })).toBe(
        results[0].status === 'fulfilled' ? 1 : 0,
      );
      await expect(
        service.voteForTrack(eventId, trackId, outsider),
      ).rejects.toMatchObject({ status: 404 });
    }
  });

  it('closes playback, prevents further actions, reopens and handles an empty queue', async () => {
    const eventId = await room();
    const trackId = await track(eventId);
    await service.advancePlayback(eventId, owner, 0);
    await service.updateEvent(eventId, owner, { status: 'CLOSED' });
    expect(
      (await service.getState(eventId, owner)).data.currentTrack,
    ).toBeNull();
    await request(app.getHttpServer())
      .post(`${base}/${eventId}/tracks`)
      .set(auth(owner))
      .send({ title: 'No' })
      .expect(403);
    await request(app.getHttpServer())
      .delete(`${base}/${eventId}/tracks/${trackId}/votes`)
      .set(auth(owner))
      .expect(403);
    await service.updateEvent(eventId, owner, { status: 'OPEN' });
    await request(app.getHttpServer())
      .post(`${base}/${eventId}/playback/advance`)
      .set(auth(owner))
      .send({ expectedPlaybackVersion: 1 })
      .expect(409);
    const advanced = await service.advancePlayback(eventId, owner, 2);
    expect(advanced.data.currentTrack).toBeNull();
    expect(advanced.data.playbackVersion).toBe(3);
  });
});
