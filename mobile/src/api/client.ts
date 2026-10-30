import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { useAuth } from '@/store/auth';
import { API_URL, REQUEST_TIMEOUT_MS } from './config';
import { ApiError } from './errors';
import { refreshSession } from './refreshSession';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

type Options = {
  method?: Method;
  body?: unknown;
  auth?: boolean;
};

const APP_VERSION = Constants.expoConfig?.version || '1.0.0';
const PLATFORM_NAME = 'Android';
const DEVICE_NAME = Device.modelName || Device.deviceName || 'Android Device';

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
  const token = useAuth.getState().token;
  const userId = useAuth.getState().user?.id;
  let requestToken = token;

  const makeRequest = (accessToken: string | null) => send(`${API_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'x-platform': PLATFORM_NAME,
      'x-device': DEVICE_NAME,
      'x-app-version': APP_VERSION,
      ...(auth && accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let response = await makeRequest(token);
  if (response.status === 401 && auth && token) {
    const refreshed = await refreshSession(token);
    if (refreshed && useAuth.getState().token && useAuth.getState().user?.id === userId) {
      requestToken = useAuth.getState().token;
      response = await makeRequest(requestToken);
    }
  }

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
    if (response.status === 401 && auth && requestToken && useAuth.getState().user?.id === userId && useAuth.getState().token === requestToken) {
      await useAuth.getState().signOut();
    }
    const errorCode = data?.error?.code ?? data?.code;
    const errorMessage = data?.error?.message ?? data?.message ?? defaultMessage(response.status);
    throw new ApiError(response.status, errorMessage, errorCode, data?.error?.details);
  }

  return data as T;
}
