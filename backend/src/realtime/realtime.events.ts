/**
 * Socket.IO contract shared by the gateway, the publisher service, and tests.
 *
 * Events are invalidation signals: they carry identifiers and version numbers,
 * never resource data. Clients refetch state through the REST API, which keeps
 * every access rule in one place.
 */

export const REALTIME_NAMESPACE = '/realtime';

/** Client -> server commands. Each one replies through a Socket.IO ack. */
export const RealtimeCommand = {
  PLAYLIST_JOIN: 'playlist:join',
  PLAYLIST_LEAVE: 'playlist:leave',
  EVENT_JOIN: 'event:join',
  EVENT_LEAVE: 'event:leave',
} as const;

/** Server -> client events. */
export const RealtimeEvent = {
  PLAYLIST_UPDATED: 'playlist:updated',
  PLAYLIST_DELETED: 'playlist:deleted',
  PLAYLIST_INVITED: 'playlist:invited',
  EVENT_UPDATED: 'event:updated',
  EVENT_DELETED: 'event:deleted',
  EVENT_INVITED: 'event:invited',
  ACCESS_REVOKED: 'access:revoked',
  AUTH_EXPIRED: 'auth:expired',
} as const;

export type RealtimeResource = 'playlist' | 'event';

export type PlaylistChangeReason =
  | 'playlist.updated'
  | 'track.added'
  | 'track.moved'
  | 'track.removed';

export type EventChangeReason =
  | 'event.updated'
  | 'track.suggested'
  | 'track.removed'
  | 'vote.added'
  | 'vote.removed'
  | 'playback.advanced';

export interface PlaylistUpdatedPayload {
  playlistId: string;
  version: number;
  reason: PlaylistChangeReason;
  actorId: string;
  trackId?: string;
  at: string;
}

export interface EventUpdatedPayload {
  eventId: string;
  reason: EventChangeReason;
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

export interface InvitedPayload {
  id: string;
  invitedById: string;
  at: string;
}

export interface AccessRevokedPayload {
  resource: RealtimeResource;
  id: string;
  at: string;
}

export type RealtimeAck<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

export const playlistRoom = (playlistId: string) => `playlist:${playlistId}`;
export const eventRoom = (eventId: string) => `event:${eventId}`;
export const userRoom = (userId: string) => `user:${userId}`;

export const resourceRoom = (resource: RealtimeResource, id: string) =>
  resource === 'playlist' ? playlistRoom(id) : eventRoom(id);
