import { request } from './client';

export interface FriendItem {
  id: string;
  username: string | null;
  since: string;
}

export interface FriendRequestItem {
  id: string;
  user: {
    id: string;
    username: string | null;
  };
  createdAt: string;
}

export interface FriendsListResponse {
  friends: FriendItem[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: FriendRequestItem[];
}

export interface SearchUserItem {
  id: string;
  username: string;
}

export async function getFriends(): Promise<FriendsListResponse> {
  const res = await request<{ data: FriendsListResponse }>('/api/v1/friends', {
    method: 'GET',
  });
  return res.data;
}

export async function searchPeople(
  query: string,
  limit = 20,
): Promise<SearchUserItem[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const res = await request<{ data: { users: SearchUserItem[] } }>(
    `/api/v1/friends/users?query=${encodeURIComponent(trimmed)}&limit=${limit}`,
    { method: 'GET' },
  );
  return res.data.users;
}

export async function sendFriendRequest(
  userId: string,
): Promise<FriendRequestItem> {
  const res = await request<{ data: { request: FriendRequestItem } }>(
    '/api/v1/friends/requests',
    {
      method: 'POST',
      body: { userId },
    },
  );
  return res.data.request;
}

export async function acceptFriendRequest(
  requesterId: string,
): Promise<FriendItem> {
  const res = await request<{ data: { friend: FriendItem } }>(
    `/api/v1/friends/requests/${requesterId}/accept`,
    {
      method: 'POST',
    },
  );
  return res.data.friend;
}

export async function declineOrCancelRequest(
  otherUserId: string,
): Promise<void> {
  await request(`/api/v1/friends/requests/${otherUserId}`, {
    method: 'DELETE',
  });
}

export async function removeFriend(friendId: string): Promise<void> {
  await request(`/api/v1/friends/${friendId}`, {
    method: 'DELETE',
  });
}
