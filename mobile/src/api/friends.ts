import { request } from './client';

export interface FriendItem {
  id: string; // friend user id
  username: string | null;
  since: string;
}

export interface FriendRequestItem {
  id: string; // friendship id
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

/**
 * 1. Get all friends and pending requests (incoming + outgoing)
 */
export async function getFriends(): Promise<FriendsListResponse> {
  const res = await request<{ data: FriendsListResponse }>('/api/v1/friends', {
    method: 'GET',
  });
  return res.data;
}

/**
 * 2. Search for users by username (minimum 2 chars)
 */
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

/**
 * 3. Send a friend request to another user
 */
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

/**
 * 4. Accept an incoming friend request from requesterId
 */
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

/**
 * 5. Cancel an outgoing request or decline an incoming request
 */
export async function declineOrCancelRequest(
  otherUserId: string,
): Promise<void> {
  await request(`/api/v1/friends/requests/${otherUserId}`, {
    method: 'DELETE',
  });
}

/**
 * 6. Remove an accepted friend
 */
export async function removeFriend(friendId: string): Promise<void> {
  await request(`/api/v1/friends/${friendId}`, {
    method: 'DELETE',
  });
}
