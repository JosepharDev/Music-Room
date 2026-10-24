import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { GlobalExceptionFilter } from '../src/common/errors/global-exception.filter.js';
import { PlaylistsController } from '../src/playlists/playlists.controller.js';
import { PlaylistsService } from '../src/playlists/playlists.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const databaseUrl = process.env.PLAYLIST_TEST_DATABASE_URL;
const run = databaseUrl ? describe : describe.skip;

run('Playlists HTTP and PostgreSQL concurrency', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let service: PlaylistsService;
  let tokens: TokenService;
  let owner: string;
  let invitee: string;
  let outsider: string;
  const users: string[] = [];
  const base = '/api/v1/playlists';
  const auth = (id: string) => ({
    Authorization: `Bearer ${tokens.generateAccessToken(id)}`,
  });

  async function createUser() {
    const id = randomUUID();
    await prisma.user.create({
      data: {
        id,
        username: `playlist-test-${id}`,
        email: `${id}@playlist-test.invalid`,
      },
    });
    users.push(id);
    return id;
  }

  beforeAll(async () => {
    if (!databaseUrl) {
      throw new Error('PLAYLIST_TEST_DATABASE_URL is required.');
    }
    process.env.DATABASE_URL = databaseUrl;
    process.env.JWT_SECRET = 'playlist-integration-test-only-secret-32-bytes';
    prisma = new PrismaService();
    await prisma.$connect();
    service = new PlaylistsService(prisma);
    tokens = new TokenService();
    const module = await Test.createTestingModule({
      controllers: [PlaylistsController],
      providers: [
        { provide: PlaylistsService, useValue: service },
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
    if (prisma && users.length) {
      await prisma.user.deleteMany({ where: { id: { in: users } } });
    }
    if (app) await app.close();
    if (prisma) await prisma.$disconnect();
  });

  it('enforces PUBLIC/PRIVATE visibility and OPEN/INVITED_ONLY edit licenses', async () => {
    const created = await request(app.getHttpServer())
      .post(base)
      .set(auth(owner))
      .send({
        title: 'Private Studio Playlist',
        visibility: 'PRIVATE',
        editLicense: 'INVITED_ONLY',
      })
      .expect(201);

    const playlistId = created.body.data.playlist.id as string;

    // Outsider cannot see private playlist
    await request(app.getHttpServer())
      .get(`${base}/${playlistId}`)
      .set(auth(outsider))
      .expect(404);

    // Owner invites invitee
    await request(app.getHttpServer())
      .post(`${base}/${playlistId}/invitations`)
      .set(auth(owner))
      .send({ inviteeId: invitee })
      .expect(201);

    // Invitee can now view and add tracks
    await request(app.getHttpServer())
      .get(`${base}/${playlistId}`)
      .set(auth(invitee))
      .expect(200);

    await request(app.getHttpServer())
      .post(`${base}/${playlistId}/tracks`)
      .set(auth(invitee))
      .send({ title: 'Track 1' })
      .expect(201);
  });

  it('serializes concurrent track moves and rejects stale versions with 409', async () => {
    const playlist = (
      await service.createPlaylist(owner, { title: 'Concurrent Radio' })
    ).data.playlist;

    const t1 = (
      await service.addTrack(playlist.id, owner, { title: 'Track A' })
    ).data.track;
    const t2 = (
      await service.addTrack(playlist.id, owner, { title: 'Track B' })
    ).data.track;
    const t3 = (
      await service.addTrack(playlist.id, owner, { title: 'Track C' })
    ).data.track;

    // Playlist version is now 3. Both owner and invitee attempt to move tracks using expectedVersion: 3
    const results = await Promise.all([
      request(app.getHttpServer())
        .patch(`${base}/${playlist.id}/tracks/${t3.id}/position`)
        .set(auth(owner))
        .send({ targetPosition: 0, expectedVersion: 3 }),
      request(app.getHttpServer())
        .patch(`${base}/${playlist.id}/tracks/${t1.id}/position`)
        .set(auth(invitee))
        .send({ targetPosition: 2, expectedVersion: 3 }),
    ]);

    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 409,
    ]);

    const finalState = await service.getPlaylist(playlist.id, owner);
    expect(finalState.data.playlist.version).toBe(4);
    expect(finalState.data.tracks.map((t) => t.position)).toEqual([0, 1, 2]);
    expect(new Set(finalState.data.tracks.map((t) => t.id))).toEqual(
      new Set([t1.id, t2.id, t3.id]),
    );
  });
});
