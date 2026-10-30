import type { User } from '@/store/auth';
import { request } from './client';

export type AuthResponse = { token: string; refreshToken: string; user: User };

type BackendLoginResponse = {
  data: {
    accessToken: string;
    refreshToken: string;
    user: User;
  };
};

export async function login(email: string, password: string): Promise<AuthResponse> {
  const res =  await request<BackendLoginResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
    auth: false,
  });

  return {
    token: res.data.accessToken,
    refreshToken: res.data.refreshToken,
    user: res.data.user,
  };
}

export function register(input: { username: string; email: string; password: string, confirmPassword: string }) {
  return request<AuthResponse>('/api/v1/auth/register', {
    method: 'POST',
    body: input,
    auth: false,
  });
}

export function requestPasswordReset(email: string) {
  return request<void>('/api/v1/auth/forgot-password', {
    method: 'POST',
    body: { email },
    auth: false,
  });
}

export function verifyEmail(email:string, code: string){
  return request<{data: {message: string}}>('/api/v1/auth/verify-email',{
    method: 'POST',
    body: {email, code},
    auth: false,
  });
}

export function resendVerificationCode(email: string){
  return request<{data: {message:string}}>('/api/v1/auth/resend-verification', {
    method: 'POST',
    body: {email},
    auth: false,
  });
}

export function resetPassword(email: string, otp: string, password: string) {
  return request<{ data: { message: string } }>('/api/v1/auth/reset-password', {
    method: 'POST',
    body: { email, otp, password },
    auth: false,
  });
}

export async function exchangeGoogleOAuthCode(code: string, codeVerifier: string): Promise<AuthResponse> {
  const res = await request<BackendLoginResponse>('/api/v1/auth/google/exchange', {
    method: 'POST',
    body: { code, codeVerifier },
    auth: false,
  });

  return {
    token: res.data.accessToken,
    refreshToken: res.data.refreshToken,
    user: res.data.user,
  };
}

export async function loginWithFacebook(accessToken: string): Promise<AuthResponse> {
  const res = await request<BackendLoginResponse>('/api/v1/auth/facebook', {
    method: 'POST',
    body: { accessToken },
    auth: false,
  });

  return {
    token: res.data.accessToken,
    refreshToken: res.data.refreshToken,
    user: res.data.user,
  };
}

export async function loginWithGoogleIdToken(idToken: string): Promise<AuthResponse> {
  const res = await request<BackendLoginResponse>('/api/v1/auth/social/google', {
    method: 'POST',
    body: { idToken },
    auth: false,
  });

  return {
    token: res.data.accessToken,
    refreshToken: res.data.refreshToken,
    user: res.data.user,
  };
}

export async function exchangeFortyTwoOAuthCode(
  code: string,
  codeVerifier: string,
): Promise<AuthResponse> {
  const res = await request<BackendLoginResponse>('/api/v1/auth/42/exchange', {
    method: 'POST',
    body: { code, codeVerifier },
    auth: false,
  });

  return {
    token: res.data.accessToken,
    refreshToken: res.data.refreshToken,
    user: res.data.user,
  };
}

export async function loginWithFortyTwo(dto: {
  accessToken?: string;
  code?: string;
  redirectUri?: string;
}): Promise<AuthResponse> {
  const res = await request<BackendLoginResponse>('/api/v1/auth/social/42', {
    method: 'POST',
    body: dto,
    auth: false,
  });

  return {
    token: res.data.accessToken,
    refreshToken: res.data.refreshToken,
    user: res.data.user,
  };
}

export async function linkFortyTwoAccount(dto: {
  accessToken?: string;
  code?: string;
  redirectUri?: string;
}): Promise<{ provider: string; linked: boolean }> {
  const res = await request<{ data: { provider: string; linked: boolean } }>(
    '/api/v1/auth/social/42/link',
    {
      method: 'POST',
      body: dto,
      auth: true,
    },
  );

  return res.data;
}
