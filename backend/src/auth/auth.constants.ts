export const USER_PUBLIC_SELECT = {
  id: true,
  email: true,
  username: true,
  emailVerified: true,
} as const;

export interface PublicUser {
  id: string;
  email: string | null;
  username: string;
  emailVerified: boolean;
}

export const BCRYPT_ROUNDS = 12;
export const OTP_EXPIRY_MS = 15 * 60 * 1000; // 15 minutes
export const MAX_OTP_ATTEMPTS = 5;
export const OAUTH_CODE_EXPIRY_MS = 2 * 60 * 1000; // 2 minutes
export const SESSION_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const ACCESS_TOKEN_EXPIRES_IN_SECONDS = 900; // 15 minutes

export const DUMMY_BCRYPT_HASH =
  '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4oL2.5xK6m';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}


export interface GoogleUserProfile {
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  username: string;
  picture?: string;
}


export const PKCE_CHALLENGE_REGEX = /^[A-Za-z0-9_-]{43}$/;
export const PKCE_VERIFIER_REGEX = /^[A-Za-z0-9._~-]{43,128}$/;