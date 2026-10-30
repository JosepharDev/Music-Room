import { useAuth } from '@/store/auth';
import { API_URL, REQUEST_TIMEOUT_MS } from './config';
import { ApiError } from './errors';

let pendingRefresh: Promise<boolean> | null = null;

export async function refreshSession(expiredToken: string): Promise<boolean> {
  const session = useAuth.getState();
  if (session.token && session.token !== expiredToken) return true;
  if (!session.refreshToken) return false;
  if (pendingRefresh) return pendingRefresh;

  const refreshToken = session.refreshToken;
  pendingRefresh = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(`${API_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refreshToken }),
        signal: controller.signal,
      });
      if (response.status === 401 || response.status === 403) return false;
      if (!response.ok) throw new ApiError(response.status, 'Unable to refresh your session. Please try again.');
      const result = await response.json() as { data?: { accessToken?: string; refreshToken?: string } };
      if (!result.data?.accessToken || !result.data.refreshToken) throw new ApiError(0, 'Invalid session response.');
      if (useAuth.getState().refreshToken !== refreshToken) {
        void fetch(`${API_URL}/api/v1/auth/logout`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: result.data.refreshToken }),
        }).catch(() => undefined);
        return false;
      }
      return await useAuth.getState().setTokens(result.data.accessToken, result.data.refreshToken, refreshToken);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(0, 'Cannot reach the server. Check your connection.');
    } finally {
      clearTimeout(timeout);
    }
  })();
  try { return await pendingRefresh; }
  finally { pendingRefresh = null; }
}
