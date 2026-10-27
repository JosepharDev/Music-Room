import { request } from './client';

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

export async function getRooms(limit = 50): Promise<MusicEvent[]> {
  const res = await request<{ data: { events: MusicEvent[] } }>(
    `/api/v1/music-events?limit=${limit}`,
    { method: 'GET' },
  );
  return res.data.events;
}

export async function getRoom(eventId: string): Promise<MusicEvent> {
  const res = await request<{ data: { event: MusicEvent } }>(
    `/api/v1/music-events/${eventId}`,
    { method: 'GET' },
  );
  return res.data.event;
}

export async function createRoom(input: CreateRoomInput): Promise<MusicEvent> {
  const res = await request<{ data: { event: MusicEvent } }>('/api/v1/music-events', {
    method: 'POST',
    body: input,
  });
  return res.data.event;
}

export async function getRoomState(eventId: string): Promise<RoomStateResponse> {
  const res = await request<{ data: RoomStateResponse }>(
    `/api/v1/music-events/${eventId}/state`,
    { method: 'GET' },
  );
  return res.data;
}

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

export async function withdrawVote(
  eventId: string,
  trackId: string,
): Promise<void> {
  await request(`/api/v1/music-events/${eventId}/tracks/${trackId}/votes`, {
    method: 'DELETE',
  });
}

export async function removeTrack(
  eventId: string,
  trackId: string,
): Promise<void> {
  await request(`/api/v1/music-events/${eventId}/tracks/${trackId}`, {
    method: 'DELETE',
  });
}

export async function advancePlayback(
  eventId: string,
  expectedPlaybackVersion: number,
): Promise<void> {
  await request(`/api/v1/music-events/${eventId}/playback/advance`, {
    method: 'POST',
    body: { expectedPlaybackVersion },
  });
}

export async function inviteUser(
  eventId: string,
  inviteeId: string,
): Promise<void> {
  await request(`/api/v1/music-events/${eventId}/invitations`, {
    method: 'POST',
    body: { inviteeId },
  });
}

export async function updateRoom(
  eventId: string,
  data: Partial<CreateRoomInput> & { status?: RoomStatus },
): Promise<MusicEvent> {
  const res = await request<{ data: { event: MusicEvent } }>(
    `/api/v1/music-events/${eventId}`,
    {
      method: 'PATCH',
      body: data,
    },
  );
  return res.data.event;
}

export async function deleteRoom(eventId: string): Promise<void> {
  await request(`/api/v1/music-events/${eventId}`, {
    method: 'DELETE',
  });
}
