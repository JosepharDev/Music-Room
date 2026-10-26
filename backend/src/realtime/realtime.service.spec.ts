import type { Namespace } from 'socket.io';
import { describe, expect, it, vi } from 'vitest';

import {
  RealtimeEvent,
  eventRoom,
  playlistRoom,
  userRoom,
} from './realtime.events.js';
import { RealtimeService } from './realtime.service.js';

function createNamespaceMock() {
  const emit = vi.fn();
  const socketsLeave = vi.fn();
  const fetchSockets = vi.fn<() => Promise<unknown[]>>().mockResolvedValue([]);
  const to = vi.fn(() => ({ emit }));
  const inRoom = vi.fn(() => ({ socketsLeave, fetchSockets }));

  return {
    namespace: {
      to,
      in: inRoom,
    } as unknown as Namespace,
    to,
    emit,
    inRoom,
    socketsLeave,
    fetchSockets,
  };
}

describe('RealtimeService', () => {
  it('safely no-ops when no Socket.IO server is bound yet', () => {
    const service = new RealtimeService();
    expect(() =>
      service.playlistUpdated({
        playlistId: 'playlist-1',
        version: 1,
        reason: 'track.added',
        actorId: 'user-1',
      }),
    ).not.toThrow();
  });

  it('emits playlist lifecycle and invitation events to the expected rooms', () => {
    const service = new RealtimeService();
    const mock = createNamespaceMock();
    service.bindServer(mock.namespace);

    service.playlistUpdated({
      playlistId: 'playlist-1',
      version: 4,
      reason: 'track.moved',
      actorId: 'user-1',
      trackId: 'track-9',
    });

    expect(mock.to).toHaveBeenCalledWith(playlistRoom('playlist-1'));
    expect(mock.emit).toHaveBeenCalledWith(
      RealtimeEvent.PLAYLIST_UPDATED,
      expect.objectContaining({
        playlistId: 'playlist-1',
        version: 4,
        reason: 'track.moved',
        actorId: 'user-1',
        trackId: 'track-9',
        at: expect.any(String),
      }),
    );

    service.playlistInvited('playlist-1', 'invitee-1', 'owner-1');
    expect(mock.to).toHaveBeenCalledWith(userRoom('invitee-1'));
    expect(mock.emit).toHaveBeenCalledWith(
      RealtimeEvent.PLAYLIST_INVITED,
      expect.objectContaining({
        id: 'playlist-1',
        invitedById: 'owner-1',
      }),
    );

    service.playlistDeleted('playlist-1', 'owner-1');
    expect(mock.emit).toHaveBeenCalledWith(
      RealtimeEvent.PLAYLIST_DELETED,
      expect.objectContaining({
        id: 'playlist-1',
        actorId: 'owner-1',
      }),
    );
    expect(mock.inRoom).toHaveBeenCalledWith(playlistRoom('playlist-1'));
    expect(mock.socketsLeave).toHaveBeenCalledWith(playlistRoom('playlist-1'));
  });

  it('emits music-event lifecycle, voting, playback, and invitation events', () => {
    const service = new RealtimeService();
    const mock = createNamespaceMock();
    service.bindServer(mock.namespace);

    service.eventUpdated({
      eventId: 'event-1',
      reason: 'playback.advanced',
      actorId: 'owner-1',
      trackId: 'track-2',
      playbackVersion: 3,
    });

    expect(mock.to).toHaveBeenCalledWith(eventRoom('event-1'));
    expect(mock.emit).toHaveBeenCalledWith(
      RealtimeEvent.EVENT_UPDATED,
      expect.objectContaining({
        eventId: 'event-1',
        reason: 'playback.advanced',
        actorId: 'owner-1',
        trackId: 'track-2',
        playbackVersion: 3,
      }),
    );

    service.eventInvited('event-1', 'invitee-2', 'owner-1');
    expect(mock.to).toHaveBeenCalledWith(userRoom('invitee-2'));
    expect(mock.emit).toHaveBeenCalledWith(
      RealtimeEvent.EVENT_INVITED,
      expect.objectContaining({
        id: 'event-1',
        invitedById: 'owner-1',
      }),
    );

    service.eventDeleted('event-1', 'owner-1');
    expect(mock.socketsLeave).toHaveBeenCalledWith(eventRoom('event-1'));
  });

  it('evicts unauthorized sockets from a restricted room while keeping allowed users', async () => {
    const service = new RealtimeService();
    const mock = createNamespaceMock();
    service.bindServer(mock.namespace);

    const ownerSocket = {
      data: { userId: 'owner-1' },
      emit: vi.fn(),
      leave: vi.fn(),
    };
    const revokedSocket = {
      data: { userId: 'revoked-user' },
      emit: vi.fn(),
      leave: vi.fn(),
    };
    mock.fetchSockets.mockResolvedValue([ownerSocket, revokedSocket]);

    await service.restrictRoom(
      'playlist',
      'playlist-1',
      new Set(['owner-1', 'still-invited']),
    );

    expect(ownerSocket.emit).not.toHaveBeenCalled();
    expect(ownerSocket.leave).not.toHaveBeenCalled();

    expect(revokedSocket.emit).toHaveBeenCalledWith(
      RealtimeEvent.ACCESS_REVOKED,
      expect.objectContaining({
        resource: 'playlist',
        id: 'playlist-1',
      }),
    );
    expect(revokedSocket.leave).toHaveBeenCalledWith(playlistRoom('playlist-1'));
  });
});
