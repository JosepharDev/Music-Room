import { request } from './client';

export type PlaylistVisibility = 'PUBLIC' | 'PRIVATE';
export type PlaylistEditLicense = 'OPEN' | 'INVITED_ONLY';

export interface Playlist {
  id: string;
  ownerId: string;
  title: string;
  description?: string | null;
  visibility: PlaylistVisibility;
  editLicense: PlaylistEditLicense;
  canEdit?: boolean;
  version: number;
  trackCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface PlaylistTrack {
  id: string;
  playlistId: string;
  addedById: string;
  position: number;
  title: string;
  artist?: string | null;
  durationSeconds?: number | null;
  sourceUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlaylistDetailResponse {
  playlist: Playlist;
  tracks: PlaylistTrack[];
}

export interface CreatePlaylistInput {
  title: string;
  description?: string;
  visibility?: PlaylistVisibility;
  editLicense?: PlaylistEditLicense;
}

export interface UpdatePlaylistInput {
  title?: string;
  description?: string;
  visibility?: PlaylistVisibility;
  editLicense?: PlaylistEditLicense;
}

export interface AddPlaylistTrackInput {
  title: string;
  artist?: string;
  durationSeconds?: number;
  sourceUrl?: string;
  expectedVersion?: number;
}

export async function getPlaylists(limit = 50): Promise<Playlist[]> {
  const res = await request<{ data: { playlists: Playlist[] } }>(
    `/api/v1/playlists?limit=${limit}`,
    { method: 'GET' },
  );
  return res.data.playlists;
}

export async function getPlaylist(playlistId: string): Promise<PlaylistDetailResponse> {
  const res = await request<{ data: PlaylistDetailResponse }>(
    `/api/v1/playlists/${playlistId}`,
    { method: 'GET' },
  );
  return res.data;
}

export async function createPlaylist(input: CreatePlaylistInput): Promise<Playlist> {
  const res = await request<{ data: { playlist: Playlist } }>(
    '/api/v1/playlists',
    {
      method: 'POST',
      body: input,
    },
  );
  return res.data.playlist;
}

export async function updatePlaylist(
  playlistId: string,
  input: UpdatePlaylistInput,
): Promise<Playlist> {
  const res = await request<{ data: { playlist: Playlist } }>(
    `/api/v1/playlists/${playlistId}`,
    {
      method: 'PATCH',
      body: input,
    },
  );
  return res.data.playlist;
}

export async function deletePlaylist(playlistId: string): Promise<void> {
  await request(`/api/v1/playlists/${playlistId}`, {
    method: 'DELETE',
  });
}

export async function addTrackToPlaylist(
  playlistId: string,
  input: AddPlaylistTrackInput,
): Promise<{ track: PlaylistTrack; version: number }> {
  const res = await request<{ data: { track: PlaylistTrack; version: number } }>(
    `/api/v1/playlists/${playlistId}/tracks`,
    {
      method: 'POST',
      body: input,
    },
  );
  return res.data;
}

export async function moveTrackPosition(
  playlistId: string,
  trackId: string,
  targetPosition: number,
  expectedVersion: number,
): Promise<{ playlistId: string; version: number; tracks: PlaylistTrack[] }> {
  const res = await request<{
    data: { playlistId: string; version: number; tracks: PlaylistTrack[] };
  }>(`/api/v1/playlists/${playlistId}/tracks/${trackId}/position`, {
    method: 'PATCH',
    body: { targetPosition, expectedVersion },
  });
  return res.data;
}

export async function removeTrackFromPlaylist(
  playlistId: string,
  trackId: string,
  expectedVersion?: number,
): Promise<{ removed: boolean; version: number }> {
  const query = expectedVersion !== undefined ? `?expectedVersion=${expectedVersion}` : '';
  const res = await request<{ data: { removed: boolean; version: number } }>(
    `/api/v1/playlists/${playlistId}/tracks/${trackId}${query}`,
    { method: 'DELETE' },
  );
  return res.data;
}

export async function inviteToPlaylist(
  playlistId: string,
  inviteeId: string,
): Promise<void> {
  await request(`/api/v1/playlists/${playlistId}/invitations`, {
    method: 'POST',
    body: { inviteeId },
  });
}

export async function revokePlaylistInvitation(
  playlistId: string,
  inviteeId: string,
): Promise<void> {
  await request(`/api/v1/playlists/${playlistId}/invitations/${inviteeId}`, {
    method: 'DELETE',
  });
}
