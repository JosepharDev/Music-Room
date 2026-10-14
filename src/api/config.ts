
// Mock is ON unless you explicitly set EXPO_PUBLIC_USE_MOCK=false
export const USE_MOCK = process.env.EXPO_PUBLIC_USE_MOCK !== 'false';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

export const REQUEST_TIMEOUT_MS = 15000;