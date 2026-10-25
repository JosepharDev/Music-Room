import * as Crypto from 'expo-crypto';

export function getFacebookAppId(): string {
  const appId = process.env.EXPO_PUBLIC_FACEBOOK_APP_ID;
  if (!appId) {
    throw new Error('EXPO_PUBLIC_FACEBOOK_APP_ID is not configured in your environment variables.');
  }
  return appId;
}

const BASE64URL_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function bytesToBase64Url(bytes: Uint8Array): string {
  let result = '';
  const len = bytes.length;
  let i = 0;
  while (i < len) {
    const b1 = bytes[i++];
    const b2 = i < len ? bytes[i++] : NaN;
    const b3 = i < len ? bytes[i++] : NaN;
    result += BASE64URL_CHARS[b1 >> 2];
    result += BASE64URL_CHARS[((b1 & 3) << 4) | (isNaN(b2) ? 0 : b2 >> 4)];
    if (!isNaN(b2)) {
      result += BASE64URL_CHARS[((b2 & 15) << 2) | (isNaN(b3) ? 0 : b3 >> 6)];
    }
    if (!isNaN(b3)) {
      result += BASE64URL_CHARS[b3 & 63];
    }
  }
  return result;
}

export async function generatePKCE() {
  const verifierBytes = await Crypto.getRandomBytesAsync(32);
  const verifier = bytesToBase64Url(verifierBytes);

  const base64Digest = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    verifier,
    { encoding: Crypto.CryptoEncoding.BASE64 },
  );

  const challenge = base64Digest
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const stateBytes = await Crypto.getRandomBytesAsync(32);
  const state = bytesToBase64Url(stateBytes);

  return { verifier, challenge, state };
}

export function parseOAuthRedirectUrl(url: string) {
  const hashIndex = url.indexOf('#');
  const hashPart = hashIndex !== -1 ? url.slice(hashIndex + 1) : '';
  const queryIndex = url.indexOf('?');
  const queryPart = queryIndex !== -1
    ? url.slice(queryIndex + 1, hashIndex !== -1 ? hashIndex : undefined)
    : '';

  const params = new Map<string, string>();
  if (queryPart) {
    for (const [k, v] of new URLSearchParams(queryPart)) {
      params.set(k, v);
    }
  }
  if (hashPart) {
    for (const [k, v] of new URLSearchParams(hashPart)) {
      params.set(k, v);
    }
  }

  return {
    accessToken: params.get('access_token') || undefined,
    code: params.get('code') || undefined,
    state: params.get('state') || undefined,
    error: params.get('error') || undefined,
    errorDescription: params.get('error_description') || params.get('error_message') || undefined,
  };
}
