import { io, Socket } from 'socket.io-client';
import { API_URL } from '@/api/config';
import { useAuth } from '@/store/auth';

let socket: Socket | null = null;
let currentToken: string | null = null;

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

  // If already initialized with the same token, reuse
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

  socket.on('connect', () => {
    console.log('[Realtime] Connected to /realtime:', socket?.id);
  });

  socket.on('connect_error', (err) => {
    console.warn('[Realtime] Connection error:', err.message);
  });

  socket.on('disconnect', (reason) => {
    console.log('[Realtime] Disconnected:', reason);
  });

  return socket;
}

/**
 * Join a room for real-time live events
 */
export async function joinEventRoom(eventId: string): Promise<boolean> {
  const s = getRealtimeSocket();
  if (!s) return false;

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

/**
 * Leave a room
 */
export function leaveEventRoom(eventId: string) {
  const s = getRealtimeSocket();
  if (s) {
    s.emit('event:leave', { eventId });
  }
}

/**
 * Listen for event updates (votes, songs added, playback advanced)
 */
export function onEventUpdated(callback: (payload: EventUpdatedPayload) => void) {
  const s = getRealtimeSocket();
  if (!s) return () => {};

  s.on('event:updated', callback);
  return () => {
    s.off('event:updated', callback);
  };
}

/**
 * Listen for event deletion
 */
export function onEventDeleted(callback: (payload: ResourceDeletedPayload) => void) {
  const s = getRealtimeSocket();
  if (!s) return () => {};

  s.on('event:deleted', callback);
  return () => {
    s.off('event:deleted', callback);
  };
}

/**
 * Listen for room invitations sent to current user
 */
export function onEventInvited(callback: (payload: EventInvitedPayload) => void) {
  const s = getRealtimeSocket();
  if (!s) return () => {};

  s.on('event:invited', callback);
  return () => {
    s.off('event:invited', callback);
  };
}
