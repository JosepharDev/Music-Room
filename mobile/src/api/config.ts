const protocol = process.env.EXPO_PUBLIC_API_PROTOCOL || 'http';
const host = process.env.EXPO_PUBLIC_API_HOST;
const port = process.env.EXPO_PUBLIC_API_PORT;

function resolveApiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  }
  if (host) {
    const portPart = port ? `:${port}` : '';
    return `${protocol}://${host}${portPart}`.replace(/\/$/, '');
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