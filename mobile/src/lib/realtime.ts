import { io, Socket } from 'socket.io-client';
import { API_URL } from '@/api/config';
import { useAuth } from '@/store/auth';

let socket: Socket | null = null;
let currentToken: string | null = null;
const eventRooms = new Set<string>();
const playlistRooms = new Set<string>();

useAuth.subscribe((state, previous) => {
  if (!socket || state.token === previous.token) return;
  if (!state.token || state.user?.id !== previous.user?.id) {
    socket.disconnect();
    socket = null;
    currentToken = null;
    eventRooms.clear();
    playlistRooms.clear();
    return;
  }
  currentToken = state.token;
  socket.auth = { token: state.token };
  socket.disconnect().connect();
});

export interface EventUpdatedPayload {
  eventId: string;
  reason:
    | 'event.updated'
    | 'track.suggested'
    | 'track.removed'
    | 'vote.added'
    | 'vote.removed'
    | 'playback.advanced';
  actorId: string;
  trackId?: string;
  playbackVersion?: number;
  at: string;
}

export interface ResourceDeletedPayload {
  id: string;
  actorId: string;
  at: string;
}

export interface EventInvitedPayload {
  id: string;
  invitedById: string;
  at: string;
}

export interface PlaylistUpdatedPayload {
  playlistId: string;
  version: number;
  reason: 'playlist.updated' | 'track.added' | 'track.moved' | 'track.removed';
  actorId: string;
  trackId?: string;
  at: string;
}

export function getRealtimeSocket(): Socket | null {
  const token = useAuth.getState().token;
  if (!token) {
    if (socket) {
      socket.disconnect();
      socket = null;
      currentToken = null;
    }
    return null;
  }

  if (socket && currentToken === token) {
    if (!socket.connected) {
      socket.connect();
    }
    return socket;
  }

  if (socket) {
    socket.disconnect();
  }

  currentToken = token;
  socket = io(`${API_URL}/realtime`, {
    auth: { token },
    transports: ['websocket'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
  });

  let connectedBefore = false;
  socket.on('connect', () => {
    console.log('[Realtime] Connected to /realtime:', socket?.id);
    if (connectedBefore && socket) {
      for (const eventId of eventRooms) socket.emit('event:join', { eventId });
      for (const playlistId of playlistRooms) socket.emit('playlist:join', { playlistId });
    }
    connectedBefore = true;
  });

  socket.on('connect_error', (err) => {
    console.warn('[Realtime] Connection error:', err.message);
  });

  socket.on('disconnect', (reason) => {
    console.log('[Realtime] Disconnected:', reason);
  });

  return socket;
}

export async function joinEventRoom(eventId: string): Promise<boolean> {
  const s = getRealtimeSocket();
  if (!s) return false;
  eventRooms.add(eventId);

  return new Promise((resolve) => {
    s.emit('event:join', { eventId }, (ack: any) => {
      if (ack && !ack.ok) {
        console.warn(`[Realtime] Failed to join event ${eventId}:`, ack.error?.message);
        resolve(false);
      } else {
        resolve(true);
      }
    });
  });
}

export function leaveEventRoom(eventId: string) {
  eventRooms.delete(eventId);
  const s = getRealtimeSocket();
  if (s) {
    s.emit('event:leave', { eventId });
  }
}

export function onEventUpdated(callback: (payload: EventUpdatedPayload) => void) {
  const s = getRealtimeSocket();
  if (!s) return () => {};

  s.on('event:updated', callback);
  return () => {
    s.off('event:updated', callback);
  };
}

export function onEventDeleted(callback: (payload: ResourceDeletedPayload) => void) {
  const s = getRealtimeSocket();
  if (!s) return () => {};

  s.on('event:deleted', callback);
  return () => {
    s.off('event:deleted', callback);
  };
}

export function onEventInvited(callback: (payload: EventInvitedPayload) => void) {
  const s = getRealtimeSocket();
  if (!s) return () => {};

  s.on('event:invited', callback);
  return () => {
    s.off('event:invited', callback);
  };
}

export async function joinPlaylistRoom(playlistId: string): Promise<boolean> {
  const s = getRealtimeSocket();
  if (!s) return false;
  playlistRooms.add(playlistId);

  return new Promise((resolve) => {
    s.emit('playlist:join', { playlistId }, (ack: any) => {
      if (ack && !ack.ok) {
        console.warn(`[Realtime] Failed to join playlist ${playlistId}:`, ack.error?.message);
        resolve(false);
      } else {
        resolve(true);
      }
    });
  });
}

export function leavePlaylistRoom(playlistId: string) {
  playlistRooms.delete(playlistId);
  const s = getRealtimeSocket();
  if (s) {
    s.emit('playlist:leave', { playlistId });
  }
}

export function onPlaylistUpdated(callback: (payload: PlaylistUpdatedPayload) => void) {
  const s = getRealtimeSocket();
  if (!s) return () => {};

  s.on('playlist:updated', callback);
  return () => {
    s.off('playlist:updated', callback);
  };
}

export function onPlaylistDeleted(callback: (payload: ResourceDeletedPayload) => void) {
  const s = getRealtimeSocket();
  if (!s) return () => {};

  s.on('playlist:deleted', callback);
  return () => {
    s.off('playlist:deleted', callback);
  };
}
