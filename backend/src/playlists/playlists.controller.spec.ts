import { Test, TestingModule } from '@nestjs/testing';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { TokenService } from '../auth/services/token.service.js';
import { PlaylistsController } from './playlists.controller.js';
import { PlaylistsService } from './playlists.service.js';

describe('PlaylistsController', () => {
  let controller: PlaylistsController;
  const playlistsService = {
    createPlaylist: vi.fn(),
    listPlaylists: vi.fn(),
    getPlaylist: vi.fn(),
    updatePlaylist: vi.fn(),
    deletePlaylist: vi.fn(),
    inviteUser: vi.fn(),
    revokeInvitation: vi.fn(),
    listTracks: vi.fn(),
    addTrack: vi.fn(),
    moveTrack: vi.fn(),
    removeTrack: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PlaylistsController],
      providers: [
        { provide: PlaylistsService, useValue: playlistsService },
        { provide: TokenService, useValue: {} },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(PlaylistsController);
  });

  it('delegates playlist CRUD and invitation routes', async () => {
    playlistsService.createPlaylist.mockResolvedValue('created');
    playlistsService.listPlaylists.mockResolvedValue('listed');
    playlistsService.getPlaylist.mockResolvedValue('fetched');
    playlistsService.updatePlaylist.mockResolvedValue('updated');
    playlistsService.deletePlaylist.mockResolvedValue('deleted');
    playlistsService.inviteUser.mockResolvedValue('invited');
    playlistsService.revokeInvitation.mockResolvedValue('revoked');

    await expect(
      controller.createPlaylist({ id: 'u1' }, { title: 'My Mix' }),
    ).resolves.toBe('created');
    await expect(
      controller.listPlaylists({ id: 'u1' }, { limit: 20 }),
    ).resolves.toBe('listed');
    await expect(controller.getPlaylist('p1', { id: 'u1' })).resolves.toBe(
      'fetched',
    );
    await expect(
      controller.updatePlaylist('p1', { id: 'u1' }, { title: 'New Mix' }),
    ).resolves.toBe('updated');
    await expect(controller.deletePlaylist('p1', { id: 'u1' })).resolves.toBe(
      'deleted',
    );
    await expect(
      controller.inviteUser('p1', { id: 'u1' }, { inviteeId: 'u2' }),
    ).resolves.toBe('invited');
    await expect(
      controller.revokeInvitation('p1', 'u2', { id: 'u1' }),
    ).resolves.toBe('revoked');

    expect(playlistsService.createPlaylist).toHaveBeenCalledWith('u1', {
      title: 'My Mix',
    });
    expect(playlistsService.listPlaylists).toHaveBeenCalledWith('u1', 20);
    expect(playlistsService.getPlaylist).toHaveBeenCalledWith('p1', 'u1');
    expect(playlistsService.updatePlaylist).toHaveBeenCalledWith('p1', 'u1', {
      title: 'New Mix',
    });
    expect(playlistsService.deletePlaylist).toHaveBeenCalledWith('p1', 'u1');
    expect(playlistsService.inviteUser).toHaveBeenCalledWith('p1', 'u1', {
      inviteeId: 'u2',
    });
    expect(playlistsService.revokeInvitation).toHaveBeenCalledWith(
      'p1',
      'u2',
      'u1',
    );
  });

  it('delegates track listing, addition, movement, and removal routes', async () => {
    playlistsService.listTracks.mockResolvedValue('tracks');
    playlistsService.addTrack.mockResolvedValue('track-added');
    playlistsService.moveTrack.mockResolvedValue('track-moved');
    playlistsService.removeTrack.mockResolvedValue('track-removed');

    await expect(controller.listTracks('p1', { id: 'u1' })).resolves.toBe(
      'tracks',
    );
    await expect(
      controller.addTrack('p1', { id: 'u1' }, { title: 'Song' }),
    ).resolves.toBe('track-added');
    await expect(
      controller.moveTrack(
        'p1',
        't1',
        { id: 'u1' },
        { targetPosition: 0, expectedVersion: 1 },
      ),
    ).resolves.toBe('track-moved');
    await expect(
      controller.removeTrack('p1', 't1', { id: 'u1' }, { expectedVersion: 2 }),
    ).resolves.toBe('track-removed');

    expect(playlistsService.listTracks).toHaveBeenCalledWith('p1', 'u1');
    expect(playlistsService.addTrack).toHaveBeenCalledWith('p1', 'u1', {
      title: 'Song',
    });
    expect(playlistsService.moveTrack).toHaveBeenCalledWith('p1', 't1', 'u1', {
      targetPosition: 0,
      expectedVersion: 1,
    });
    expect(playlistsService.removeTrack).toHaveBeenCalledWith(
      'p1',
      't1',
      'u1',
      { expectedVersion: 2 },
    );
  });
});
