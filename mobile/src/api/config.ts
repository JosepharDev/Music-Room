import { Platform } from 'react-native';
import Constants from 'expo-constants';

const protocol = process.env.EXPO_PUBLIC_API_PROTOCOL || 'http';
const host = process.env.EXPO_PUBLIC_API_HOST;
const port = process.env.EXPO_PUBLIC_API_PORT || '3000';

function resolveApiUrl(): string {
  // 1. In web browser on desktop, always use localhost:3000
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return 'http://localhost:3000';
  }

  // 2. On physical phone (Expo Go): dynamically detect the host computer IP from Metro
  if (Platform.OS !== 'web') {
    const hostUri = Constants.expoConfig?.hostUri;
    if (hostUri) {
      const hostIp = hostUri.split(':')[0];
      if (hostIp && hostIp !== 'localhost' && hostIp !== '127.0.0.1') {
        return `${protocol}://${hostIp}:${port}`;
      }
    }
  }

  // 3. Fallback to configured environment variables
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  }
  if (host) {
    return `${protocol}://${host}:${port}`.replace(/\/$/, '');
  }
  return 'http://localhost:3000';
}

export const API_URL = resolveApiUrl();

// Dynamic host & port helpers
export const API_HOST = host || (API_URL.replace(/^https?:\/\//, '').split(':')[0] || 'localhost');
export const API_PORT = port || (API_URL.replace(/^https?:\/\//, '').split(':')[1] || '3000');

// WebSocket endpoint for real-time services
export const WS_URL = API_URL.replace(/^http/, 'ws');

export const REQUEST_TIMEOUT_MS = 15000;