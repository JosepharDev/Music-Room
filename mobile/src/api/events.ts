import { request } from './client';

// ==========================================
// 1. DATA TYPES (TypeScript Interfaces)
// ==========================================

export type RoomVisibility = 'PUBLIC' | 'PRIVATE';
export type VotingLicense = 'OPEN' | 'INVITED_ONLY' | 'GEO_TEMPORAL';
export type RoomStatus = 'OPEN' | 'CLOSED';
export type TrackStatus = 'WAITING' | 'PLAYING' | 'PLAYED' | 'REMOVED';

export interface MusicEvent {
  id: string;
  title: string;
  description?: string | null;
  ownerId?: string;
  visibility: RoomVisibility;
  votingLicense: VotingLicense;
  status: RoomStatus;
  playbackVersion: number;
  latitude?: number | null;
  longitude?: number | null;
  radiusKm?: number | null;
  votingStartsAt?: string | null;
  votingEndsAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TrackSuggestion {
  id: string;
  eventId: string;
  suggestedById: string;
  title: string;
  artist?: string | null;
  sourceUrl?: string | null;
  durationSeconds?: number | null;
  status: TrackStatus;
  voteCount: number;
  hasVoted?: boolean;
  createdAt: string;
}

export interface RoomStateResponse {
  event: MusicEvent;
  currentTrack: TrackSuggestion | null;
  tracks: TrackSuggestion[];
  refreshIntervalMs: number;
}

export interface CreateRoomInput {
  title: string;
  description?: string;
  visibility?: RoomVisibility;
  votingLicense?: VotingLicense;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  votingStartsAt?: string;
  votingEndsAt?: string;
}

export interface SuggestTrackInput {
  title: string;
  artist?: string;
  sourceUrl?: string;
  durationSeconds?: number;
}

// ==========================================
// 2. API FUNCTIONS
// ==========================================

/**
 * 1. List all accessible rooms (public rooms + rooms user is invited to/owns)
 */
export async function getRooms(limit = 50): Promise<MusicEvent[]> {
  const res = await request<{ data: { events: MusicEvent[] } }>(
    `/api/v1/music-events?limit=${limit}`,
    { method: 'GET' },
  );
  return res.data.events;
}

/**
 * 2. Get a single room by ID
 */
export async function getRoom(eventId: string): Promise<MusicEvent> {
  const res = await request<{ data: { event: MusicEvent } }>(
    `/api/v1/music-events/${eventId}`,
    { method: 'GET' },
  );
  return res.data.event;
}

/**
 * 3. Create a new room
 */
export async function createRoom(input: CreateRoomInput): Promise<MusicEvent> {
  const res = await request<{ data: { event: MusicEvent } }>('/api/v1/music-events', {
    method: 'POST',
    body: input,
  });
  return res.data.event;
}

/**
 * 4. Get the complete snapshot/state of a room
 * (Includes current playing track, the ranked queue, and your vote status)
 */
export async function getRoomState(eventId: string): Promise<RoomStateResponse> {
  const res = await request<{ data: RoomStateResponse }>(
    `/api/v1/music-events/${eventId}/state`,
    { method: 'GET' },
  );
  return res.data;
}

/**
 * 5. Suggest a track for the room queue
 */
export async function suggestTrack(
  eventId: string,
  input: SuggestTrackInput,
): Promise<TrackSuggestion> {
  const res = await request<{ data: { track: TrackSuggestion } }>(
    `/api/v1/music-events/${eventId}/tracks`,
    {
      method: 'POST',
      body: input,
    },
  );
  return res.data.track;
}

/**
 * 6. Vote for a track
 */
export async function voteTrack(
  eventId: string,
  trackId: string,
  latitude?: number,
  longitude?: number,
): Promise<void> {
  const body =
    latitude !== undefined && longitude !== undefined
      ? { latitude, longitude }
      : {};

  await request(`/api/v1/music-events/${eventId}/tracks/${trackId}/votes`, {
    method: 'POST',
    body,
  });
}

/**
 * 7. Withdraw a vote
 */
export async function withdrawVote(
  eventId: string,
  trackId: string,
): Promise<void> {
  await request(`/api/v1/music-events/${eventId}/tracks/${trackId}/votes`, {
    method: 'DELETE',
  });
}

/**
 * 8. Remove a queued track (Owner only)
 */
export async function removeTrack(
  eventId: string,
  trackId: string,
): Promise<void> {
  await request(`/api/v1/music-events/${eventId}/tracks/${trackId}`, {
    method: 'DELETE',
  });
}

/**
 * 9. Advance playback to next track (Room Owner only)
 */
export async function advancePlayback(
  eventId: string,
  expectedPlaybackVersion: number,
): Promise<void> {
  await request(`/api/v1/music-events/${eventId}/playback/advance`, {
    method: 'POST',
    body: { expectedPlaybackVersion },
  });
}
