import type { User } from '@/store/auth';
import { request } from './client';

export type AuthResponse = { token: string; user: User };

// ⚠ THE CONTRACT: paths, request bodies and responses must match the backend.
// This is the only file to edit when the real API differs.

export function login(email: string, password: string) {
  return request<AuthResponse>('/auth/login', {
    method: 'POST',
    body: { email, password },
    auth: false,
  });
}

export function register(input: { displayName: string; email: string; password: string }) {
  return request<AuthResponse>('/auth/register', {
    method: 'POST',
    body: input,
    auth: false,
  });
}

export function requestPasswordReset(email: string) {
  return request<void>('/auth/forgot-password', {
    method: 'POST',
    body: { email },
    auth: false,
  });
}