import { Test, TestingModule } from '@nestjs/testing';
import {
  PlaylistEditLicense,
  PlaylistVisibility,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PlaylistsService } from './playlists.service.js';

const basePlaylist = (overrides: Record<string, unknown> = {}) => ({
  id: 'playlist-1',
  title: 'Synthwave Radio',
  description: 'Retro synth tracks',
  visibility: PlaylistVisibility.PUBLIC,
  editLicense: PlaylistEditLicense.OPEN,
  version: 0,
  ownerId: 'owner-1',
  createdAt: new Date('2026-10-24T12:00:00.000Z'),
  updatedAt: new Date('2026-10-24T12:00:00.000Z'),
  ...overrides,
});

const baseTrack = (
  id: string,
  position: number,
  title = `Track ${position}`,
) => ({
  id,
  playlistId: 'playlist-1',
  addedById: 'owner-1',
  position,
  title,
  artist: 'Artist',
  durationSeconds: 180,
  sourceUrl: 'https://cdn.example.com/track.mp3',
  createdAt: new Date('2026-10-24T12:00:00.000Z'),
  updatedAt: new Date('2026-10-24T12:00:00.000Z'),
});

describe('PlaylistsService', () => {
  let service: PlaylistsService;
  const prisma = {
    user: {
      findUnique: vi.fn(),
    },
    playlist: {
      create: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    playlistInvitation: {
      create: vi.fn(),
      deleteMany: vi.fn(),
      findUnique: vi.fn(),
    },
    playlistTrack: {
      count: vi.fn(),
      create: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
    },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(async (callback) => callback(prisma)),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlaylistsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(PlaylistsService);
  });

  it('creates a public open playlist by default', async () => {
    const publicData = basePlaylist();
    prisma.playlist.create.mockResolvedValue(publicData);

    const result = await service.createPlaylist('owner-1', {
      title: '  Synthwave Radio  ',
      description: '  Retro synth tracks  ',
    });

    expect(result).toEqual({ data: { playlist: publicData } });
    expect(prisma.playlist.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          title: 'Synthwave Radio',
          description: 'Retro synth tracks',
          visibility: PlaylistVisibility.PUBLIC,
          editLicense: PlaylistEditLicense.OPEN,
          ownerId: 'owner-1',
        },
      }),
    );
  });

  it('enforces owner-only updates, deletes, and invitations', async () => {
    await expect(
      service.updatePlaylist('playlist-1', 'owner-1', {}),
    ).rejects.toMatchObject({ status: 400 });

    prisma.playlist.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.deletePlaylist('playlist-1', 'stranger'),
    ).rejects.toMatchObject({ status: 404 });

    prisma.playlist.findFirst.mockResolvedValueOnce(basePlaylist());
    await expect(
      service.inviteUser('playlist-1', 'owner-1', { inviteeId: 'owner-1' }),
    ).rejects.toMatchObject({ status: 403 });

    prisma.playlist.findFirst.mockResolvedValueOnce(basePlaylist());
    prisma.user.findUnique.mockResolvedValueOnce({ id: 'user-2' });
    prisma.playlistInvitation.create.mockRejectedValueOnce({ code: 'P2002' });
    await expect(
      service.inviteUser('playlist-1', 'owner-1', { inviteeId: 'user-2' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('enforces INVITED_ONLY edit license while allowing owner and invited users', async () => {
    const restrictedPlaylist = basePlaylist({
      editLicense: PlaylistEditLicense.INVITED_ONLY,
    });

    prisma.playlist.findFirst.mockResolvedValueOnce(restrictedPlaylist);
    prisma.playlistInvitation.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.addTrack('playlist-1', 'stranger', { title: 'Song' }),
    ).rejects.toMatchObject({ status: 403 });

    prisma.playlist.findFirst.mockResolvedValueOnce(restrictedPlaylist);
    prisma.playlistInvitation.findUnique.mockResolvedValueOnce({ id: 'inv-1' });
    prisma.playlistTrack.count.mockResolvedValueOnce(2);
    const createdTrack = baseTrack('track-3', 2, 'Song');
    prisma.playlistTrack.create.mockResolvedValueOnce(createdTrack);
    prisma.playlist.update.mockResolvedValueOnce({ version: 1 });

    const added = await service.addTrack('playlist-1', 'invited-user', {
      title: 'Song',
      expectedVersion: 0,
    });

    expect(added).toEqual({
      data: {
        track: createdTrack,
        version: 1,
      },
    });
  });

  it('reports editing permission for an invited collaborator on a restricted playlist', async () => {
    prisma.playlist.findFirst.mockResolvedValueOnce(basePlaylist({ editLicense: PlaylistEditLicense.INVITED_ONLY }));
    prisma.playlistInvitation.findUnique.mockResolvedValueOnce({ id: 'inv-1' });
    prisma.playlistTrack.findMany.mockResolvedValueOnce([]);

    const result = await service.getPlaylist('playlist-1', 'invited-user');

    expect(result.data.playlist.canEdit).toBe(true);
  });

  it('reports read-only access for an uninvited user on a public restricted playlist', async () => {
    prisma.playlist.findFirst.mockResolvedValueOnce(basePlaylist({ editLicense: PlaylistEditLicense.INVITED_ONLY }));
    prisma.playlistInvitation.findUnique.mockResolvedValueOnce(null);
    prisma.playlistTrack.findMany.mockResolvedValueOnce([]);

    const result = await service.getPlaylist('playlist-1', 'stranger');

    expect(result.data.playlist.canEdit).toBe(false);
  });

  it('moves tracks up and down atomically and rejects stale expectedVersion (competition problem)', async () => {
    prisma.playlist.findFirst.mockResolvedValueOnce(
      basePlaylist({ version: 3 }),
    );

    await expect(
      service.moveTrack('playlist-1', 'track-3', 'owner-1', {
        targetPosition: 0,
        expectedVersion: 2,
      }),
    ).rejects.toMatchObject({
      status: 409,
      response: { error: { code: 'RESOURCE_ALREADY_EXISTS' } },
    });

    prisma.playlist.findFirst.mockResolvedValueOnce(
      basePlaylist({ version: 3 }),
    );
    prisma.playlistTrack.findFirst.mockResolvedValueOnce(
      baseTrack('track-3', 2),
    );
    prisma.playlistTrack.count.mockResolvedValueOnce(3);
    prisma.playlistTrack.update.mockResolvedValueOnce(baseTrack('track-3', 0));
    prisma.playlist.update.mockResolvedValueOnce({ version: 4 });
    const reordered = [
      baseTrack('track-3', 0),
      baseTrack('track-1', 1),
      baseTrack('track-2', 2),
    ];
    prisma.playlistTrack.findMany.mockResolvedValueOnce(reordered);

    const moveUpResult = await service.moveTrack(
      'playlist-1',
      'track-3',
      'owner-1',
      {
        targetPosition: 0,
        expectedVersion: 3,
      },
    );

    expect(prisma.playlistTrack.updateMany).toHaveBeenCalledWith({
      where: {
        playlistId: 'playlist-1',
        position: { gte: 0, lt: 2 },
      },
      data: { position: { increment: 1 } },
    });
    expect(moveUpResult.data.version).toBe(4);
    expect(moveUpResult.data.tracks).toEqual(reordered);

    prisma.playlist.findFirst.mockResolvedValueOnce(
      basePlaylist({ version: 4 }),
    );
    prisma.playlistTrack.findFirst.mockResolvedValueOnce(
      baseTrack('track-3', 0),
    );
    prisma.playlistTrack.count.mockResolvedValueOnce(3);

    await expect(
      service.moveTrack('playlist-1', 'track-3', 'owner-1', {
        targetPosition: 3,
        expectedVersion: 4,
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('removes a track, compacts following track positions, and increments version', async () => {
    prisma.playlist.findFirst.mockResolvedValueOnce(
      basePlaylist({ version: 4 }),
    );
    prisma.playlistTrack.findFirst.mockResolvedValueOnce({
      id: 'track-2',
      position: 1,
    });
    prisma.playlistTrack.delete.mockResolvedValueOnce({ id: 'track-2' });
    prisma.playlist.update.mockResolvedValueOnce({ version: 5 });

    const result = await service.removeTrack(
      'playlist-1',
      'track-2',
      'owner-1',
      { expectedVersion: 4 },
    );

    expect(prisma.playlistTrack.updateMany).toHaveBeenCalledWith({
      where: {
        playlistId: 'playlist-1',
        position: { gt: 1 },
      },
      data: { position: { decrement: 1 } },
    });
    expect(result).toEqual({ data: { deleted: true, version: 5 } });
  });

  it('moves a track down and shifts intermediate tracks by -1', async () => {
    prisma.playlist.findFirst.mockResolvedValueOnce(
      basePlaylist({ version: 1 }),
    );
    prisma.playlistTrack.findFirst.mockResolvedValueOnce(
      baseTrack('track-1', 0),
    );
    prisma.playlistTrack.count.mockResolvedValueOnce(3);
    prisma.playlistTrack.update.mockResolvedValueOnce(baseTrack('track-1', 2));
    prisma.playlist.update.mockResolvedValueOnce({ version: 2 });
    const reordered = [
      baseTrack('track-2', 0),
      baseTrack('track-3', 1),
      baseTrack('track-1', 2),
    ];
    prisma.playlistTrack.findMany.mockResolvedValueOnce(reordered);

    const result = await service.moveTrack(
      'playlist-1',
      'track-1',
      'owner-1',
      {
        targetPosition: 2,
        expectedVersion: 1,
      },
    );

    expect(prisma.playlistTrack.updateMany).toHaveBeenCalledWith({
      where: {
        playlistId: 'playlist-1',
        position: { gt: 0, lte: 2 },
      },
      data: { position: { decrement: 1 } },
    });
    expect(result.data.version).toBe(2);
    expect(result.data.tracks).toEqual(reordered);
  });

  it('hides private playlists from non-invited users and revokes invitations', async () => {
    prisma.playlist.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.getPlaylist('playlist-1', 'stranger'),
    ).rejects.toMatchObject({ status: 404 });

    prisma.playlist.findFirst.mockResolvedValueOnce(basePlaylist());
    prisma.playlistInvitation.deleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      service.revokeInvitation('playlist-1', 'user-2', 'owner-1'),
    ).rejects.toMatchObject({ status: 404 });

    prisma.playlist.findFirst.mockResolvedValueOnce(basePlaylist());
    prisma.playlistInvitation.deleteMany.mockResolvedValueOnce({ count: 1 });
    await expect(
      service.revokeInvitation('playlist-1', 'user-2', 'owner-1'),
    ).resolves.toEqual({ data: { deleted: true } });
  });
});
