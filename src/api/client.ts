import { useAuth } from '@/store/auth';
import { API_URL, REQUEST_TIMEOUT_MS, USE_MOCK } from './config';
import { ApiError } from './errors';
import { mockRequest } from './mock';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

type Options = {
  method?: Method;
  body?: unknown;
  auth?: boolean; // send the token? (false for login/register)
};

function defaultMessage(status: number) {
  if (status === 400) return 'Invalid request';
  if (status === 401) return 'Please sign in again';
  if (status === 403) return "You don't have permission to do that";
  if (status === 404) return 'Not found';
  if (status === 409) return 'This already exists';
  if (status === 429) return 'Too many attempts. Try again in a moment.';
  if (status >= 500) return 'Server error. Please try again later.';
  return 'Something went wrong';
}

// fetch + timeout + network-failure handling
async function send(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection.');
  } finally {
    clearTimeout(timer);
  }
}

export async function request<T>(
  path: string,
  { method = 'GET', body, auth = true }: Options = {},
): Promise<T> {
  // The mock and the real server are interchangeable from here down
  if (USE_MOCK) return mockRequest<T>(method, path, body);

  const token = useAuth.getState().token;

  const response = await send(`${API_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  // Some responses have no body (204), so read text first, then parse
  const text = await response.text();
  let data: any = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    // Token expired or revoked: clear the session, the auth gate sends the user to welcome
    if (response.status === 401 && auth) {
      await useAuth.getState().signOut();
    }
    throw new ApiError(response.status, data?.message ?? defaultMessage(response.status));
  }

  return data as T;
}