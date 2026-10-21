import { request } from './client';

export type ProfileVisibility = 'PUBLIC' | 'FRIENDS' | 'PRIVATE';

export type VisibilitySettings = {
  username: ProfileVisibility;
  email: ProfileVisibility;
  city: ProfileVisibility;
  country: ProfileVisibility;
  age: ProfileVisibility;
  musicalPreferences: ProfileVisibility;
};

export type UserProfile = {
  username: string;
  email: string | null;
  city: string | null;
  country: string | null;
  age: number | null;
  musicalPreferences: string[];
  visibility: VisibilitySettings;
};

export type PublicUserProfile = {
  username?: string;
  email?: string | null;
  city?: string | null;
  country?: string | null;
  age?: number | null;
  musicalPreferences?: string[];
};

export type UpdateProfileDto = {
  username?: string;
  city?: string | null;
  country?: string | null;
  age?: number | null;
  musicalPreferences?: string[];
  visibility?: Partial<VisibilitySettings>;
};

export async function getMyProfile(): Promise<UserProfile> {
  const res = await request<{ data: { profile: UserProfile } }>('/api/v1/profiles', {
    method: 'GET',
    auth: true,
  });
  return res.data.profile;
}

export async function getUserProfile(userId: string): Promise<PublicUserProfile> {
  const res = await request<{ data: { profile: PublicUserProfile } }>(
    `/api/v1/profiles/${userId}`,
    {
      method: 'GET',
      auth: true,
    },
  );
  return res.data.profile;
}

export async function updateMyProfile(payload: UpdateProfileDto): Promise<UserProfile> {
  const res = await request<{ data: { profile: UserProfile } }>('/api/v1/profiles', {
    method: 'PATCH',
    body: payload,
    auth: true,
  });
  return res.data.profile;
}
