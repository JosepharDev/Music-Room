import fs from 'node:fs/promises';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { config } from 'dotenv';
import { isIP } from 'node:net';
import net from 'node:net';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), '.env'), override: false });
const ordinaryDatabaseUrl = process.env.DATABASE_URL;
config({ path: resolve(process.cwd(), '.env.test'), override: true });

const otpHashSecret = process.env.OTP_HASH_SECRET;
if (
  !otpHashSecret ||
  Buffer.byteLength(otpHashSecret, 'utf8') < 32
) {
  throw new Error(
    'Refusing to run auth integration tests. OTP_HASH_SECRET must be configured with at least 32 bytes.',
  );
}

const testDatabaseUrl = process.env.AUTH_TEST_DATABASE_URL;
const testRunAuthorized = process.env.AUTH_TEST_RUN === 'true';

if (!testRunAuthorized) {
  throw new Error(
    'Refusing to run auth integration tests. Set AUTH_TEST_RUN=true explicitly.',
  );
}

if (!testDatabaseUrl) {
  throw new Error(
    'Refusing to run auth integration tests. Set AUTH_TEST_DATABASE_URL to a dedicated test database.',
  );
}

let parsedDatabaseUrl: URL;
try {
  parsedDatabaseUrl = new URL(testDatabaseUrl);
} catch {
  throw new Error('Refusing to run auth integration tests. AUTH_TEST_DATABASE_URL is invalid.');
}

if (!['postgres:', 'postgresql:'].includes(parsedDatabaseUrl.protocol)) {
  throw new Error(
    'Refusing to run auth integration tests. AUTH_TEST_DATABASE_URL must use PostgreSQL.',
  );
}

function databaseIdentity(databaseUrl: string): string {
  const parsed = new URL(databaseUrl);
  const host = parsed.hostname.toLowerCase();
  const port = parsed.port || (parsed.protocol === 'postgres:' ? '5432' : '5432');
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
  return `${host}:${port}/${database}`;
}

const testDatabaseIdentity = databaseIdentity(testDatabaseUrl);

if (ordinaryDatabaseUrl) {
  let ordinaryDatabaseIdentity: string;
  try {
    ordinaryDatabaseIdentity = databaseIdentity(ordinaryDatabaseUrl);
  } catch {
    throw new Error(
      'Refusing to run auth integration tests. The ordinary DATABASE_URL is invalid.',
    );
  }

  if (ordinaryDatabaseIdentity === testDatabaseIdentity) {
    throw new Error(
      'Refusing to run auth integration tests. The dedicated test database matches DATABASE_URL.',
    );
  }
}

const databaseName = decodeURIComponent(parsedDatabaseUrl.pathname.slice(1));
if (!/[_-]test$/i.test(databaseName)) {
  throw new Error(
    'Refusing to run auth integration tests. The database name must end with _test or -test.',
  );
}

const configuredApiUrl = process.env.API_URL || 'http://localhost:3000/api/v1/auth';
let parsedApiUrl: URL;
try {
  parsedApiUrl = new URL(configuredApiUrl);
} catch {
  throw new Error(
    'Refusing to run auth integration tests. API_URL is invalid.',
  );
}

const apiHostname = parsedApiUrl.hostname.replace(/^\[|\]$/g, '').toLowerCase();
const isLoopback =
  apiHostname === 'localhost' ||
  apiHostname === '::1' ||
  (isIP(apiHostname) === 4 && apiHostname.startsWith('127.'));
if (
  parsedApiUrl.protocol !== 'http:' ||
  parsedApiUrl.username ||
  parsedApiUrl.password ||
  !isLoopback
) {
  throw new Error(
    'Refusing to run auth integration tests. API_URL must be an unauthenticated local HTTP URL.',
  );
}

const testPort = Number(process.env.AUTH_TEST_PORT || parsedApiUrl.port || 3000);
if (!Number.isInteger(testPort) || testPort < 1024 || testPort > 65535) {
  throw new Error(
    'Refusing to run auth integration tests. AUTH_TEST_PORT must be a valid unprivileged TCP port.',
  );
}

process.env.DATABASE_URL = testDatabaseUrl;

const { PrismaService } = await import('../src/prisma/prisma.service.js');
const prisma = new PrismaService();
const BASE_URL = `http://127.0.0.1:${testPort}/api/v1/auth`;
const results: unknown[] = [];

function redactSensitiveData(value: unknown, key?: string): unknown {
  if (key && /password|token|otp|secret|authorization|code|verifier|challenge/i.test(key)) {
    return '[REDACTED]';
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([entryKey, entryValue]) => [
        entryKey,
        redactSensitiveData(entryValue, entryKey),
      ]),
    );
  }
  return value;
}

function redactLocationHeader(location: string | null): string | undefined {
  if (!location) return undefined;
  try {
    const url = new URL(location);
    for (const key of [...url.searchParams.keys()]) {
      if (/code|token|state|error/i.test(key)) {
        url.searchParams.set(key, '[REDACTED]');
      }
    }
    return url.toString();
  } catch {
    return '[REDACTED]';
  }
}

function redactRequestPath(path: string): string {
  try {
    const url = new URL(path, 'http://localhost');
    for (const key of [...url.searchParams.keys()]) {
      if (/code|token|state|secret|verifier|challenge/i.test(key)) {
        url.searchParams.set(key, '[REDACTED]');
      }
    }
    return `${url.pathname}${url.search}`;
  } catch {
    return '[REDACTED]';
  }
}

async function startApiServer(): Promise<ChildProcess> {
  const portIsAvailable = await new Promise<boolean>((resolvePort) => {
    const probe = net.createServer();
    probe.once('error', () => resolvePort(false));
    probe.listen(testPort, '127.0.0.1', () => {
      probe.close(() => resolvePort(true));
    });
  });

  if (!portIsAvailable) {
    throw new Error(
      `Refusing to run auth integration tests. Port ${testPort} is already in use.`,
    );
  }

  const child = spawn(process.execPath, ['dist/main.js'], {
    cwd: resolve(process.cwd()),
    env: {
      ...process.env,
      DATABASE_URL: testDatabaseUrl,
      NODE_ENV: 'test',
      PORT: String(testPort),
    },
    stdio: ['ignore', 'ignore', 'ignore'],
    windowsHide: true,
  });

  let spawnError: Error | undefined;
  child.once('error', (error) => {
    spawnError = error;
  });

  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (spawnError) {
      throw new Error(
        `Refusing to run auth integration tests. API server failed to spawn: ${spawnError.message}`,
      );
    }
    if (child.exitCode !== null) {
      throw new Error('Refusing to run auth integration tests. The isolated API server exited during startup.');
    }
    try {
      const response = await fetch(`http://127.0.0.1:${testPort}/`);
      const body = await response.text();
      if (response.status === 200 && body.trim() === 'Hello World!') {
        return child;
      }
    } catch {
      // The server is still starting.
    }
    await new Promise((resolveReady) => setTimeout(resolveReady, 500));
  }

  await terminateApiServer(child);
  throw new Error('Refusing to run auth integration tests. The isolated API server did not become ready.');
}

async function terminateApiServer(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;

  await new Promise<void>((resolveExit) => {
    const timeout = setTimeout(() => {
      child.kill('SIGKILL');
      resolveExit();
    }, 5_000);
    child.once('exit', () => {
      clearTimeout(timeout);
      resolveExit();
    });
    child.kill('SIGTERM');
  });
}

function hashOtpCode(userId: string, code: string): string {
  const secret = process.env.OTP_HASH_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('OTP_HASH_SECRET must be configured with at least 32 bytes.');
  }

  return createHmac('sha256', secret)
    .update(`${userId}:${code}`)
    .digest('hex');
}

function hashSha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

async function callApi(
  scenario: string,
  method: string,
  path: string,
  options: { body?: unknown; token?: string; redirect?: RequestRedirect } = {},
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    redirect: options.redirect ?? 'manual',
  });

  let responseBody: unknown;
  const text = await response.text();
  try {
    responseBody = text ? JSON.parse(text) : null;
  } catch {
    responseBody = { raw: '[REDACTED]' };
  }

  const expectedStatusMatch = scenario.match(/\((\d{3})\)$/);
  if (!expectedStatusMatch) {
    throw new Error(`Scenario "${scenario}" has no expected HTTP status.`);
  }
  const expectedStatus = Number(expectedStatusMatch[1]);

  const entry = {
    scenario,
    request: {
      method,
      url: redactRequestPath(`/api/v1/auth${path}`),
      authenticated: Boolean(options.token),
      body: redactSensitiveData(options.body ?? null),
    },
    response: {
      status: response.status,
      statusText: response.statusText,
      locationHeader: redactLocationHeader(response.headers.get('location')),
      body: redactSensitiveData(responseBody),
    },
  };

  results.push(entry);
  if (response.status !== expectedStatus) {
    throw new Error(
      `${scenario}: expected HTTP ${expectedStatus}, received HTTP ${response.status}.`,
    );
  }
  console.log(
    `[${response.status}] ${method} ${redactRequestPath(path)} -> ${scenario}`,
  );
  return { status: response.status, body: responseBody as any };
}

let apiServer: ChildProcess | undefined;

async function run() {
  await prisma.$connect();
  apiServer = await startApiServer();

  const timestamp = Date.now();
  const email = `user_${timestamp}@example.com`;
  const password = 'Password123!';
  const newPassword = 'NewPassword456!';

  // =========================================================================
  // 1. REGISTER FLOW (201, 409, 400)
  // =========================================================================
  const regRes = await callApi('1. Register - Success (201)', 'POST', '/register', {
    body: {
      email,
      password,
      confirmPassword: password,
      username: 'NabilUser',
    },
  });

  const userId: string = regRes.body?.data?.user?.id;

  await callApi('2. Register - Email Already Exists (409)', 'POST', '/register', {
    body: {
      email,
      password,
      confirmPassword: password,
      username: 'NabilUser',
    },
  });

  await callApi('3. Register - Validation Error / Mismatch Passwords (400)', 'POST', '/register', {
    body: {
      email: 'invalid-email',
      password: '123',
      confirmPassword: '999',
      username: '',
    },
  });

  // =========================================================================
  // 2. LOGIN BEFORE VERIFICATION & WRONG CREDENTIALS (403, 401)
  // =========================================================================
  await callApi('4. Login - Before Email Verification (403)', 'POST', '/login', {
    body: { email, password },
  });

  await callApi('5. Login - Wrong Password (401)', 'POST', '/login', {
    body: { email, password: 'WrongPassword000!' },
  });

  await callApi('6. Login - Non-Existent Email (401)', 'POST', '/login', {
    body: { email: `nobody_${timestamp}@example.com`, password },
  });

  // =========================================================================
  // 3. EMAIL VERIFICATION & RESEND (400, 200, Already Verified)
  // =========================================================================
  await callApi('7. Verify Email - Wrong OTP Code (400)', 'POST', '/verify-email', {
    body: { email, code: '000000' },
  });

  await callApi('8. Resend Verification Email (200)', 'POST', '/resend-verification', {
    body: { email },
  });

  // N-7etto code ma3rouf (123456) f-Database bach n-validiw l-email b-sa7
  const knownOtp = '123456';
  await prisma.emailVerificationToken.upsert({
    where: { userId },
    update: {
      tokenHash: hashOtpCode(userId, knownOtp),
      attempts: 0,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    },
    create: {
      userId,
      tokenHash: hashOtpCode(userId, knownOtp),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    },
  });

  await callApi('9. Verify Email - Valid OTP Code (200)', 'POST', '/verify-email', {
    body: { email, code: knownOtp },
  });

  await callApi('10. Verify Email - Already Verified (200)', 'POST', '/verify-email', {
    body: { email, code: knownOtp },
  });

  // =========================================================================
  // 4. LOGIN SUCCESS & /me & /me/email (200, 401, 409)
  // =========================================================================
  const loginRes = await callApi('11. Login - Success After Verification (200)', 'POST', '/login', {
    body: { email, password },
  });

  const accessToken: string = loginRes.body?.data?.accessToken;
  const refreshToken: string = loginRes.body?.data?.refreshToken;

  await callApi('12. Get Current User (/me) - Success (200)', 'GET', '/me', {
    token: accessToken,
  });

  await callApi('13. Get Current User (/me) - Missing Token (401)', 'GET', '/me');

  await callApi('14. Add Email (/me/email) - Already Verified Conflict (409)', 'POST', '/me/email', {
    token: accessToken,
    body: { email: `new_${timestamp}@example.com` },
  });

  // N-kriyew user bla email (b7al Facebook user) bach n-testiw /me/email (200 OK)
  const fbUser = await prisma.user.create({
    data: {
      email: null,
      passwordHash: null,
      username: 'FbNoEmailUser',
      emailVerified: false,
      profile: { create: {} },
    },
  });
  // N-jibo token l-had fbUser عبر PKCE exchange
  const fbVerifier = randomBytes(32).toString('base64url');
  const fbChallenge = createHash('sha256').update(fbVerifier).digest('base64url');
  const fbCode = randomBytes(32).toString('base64url');
  await prisma.oAuthLoginCode.create({
    data: {
      userId: fbUser.id,
      codeHash: hashSha256(fbCode),
      codeChallenge: fbChallenge,
      expiresAt: new Date(Date.now() + 120_000),
    },
  });

  const pkceExchangeRes = await callApi(
    '15. Google PKCE Exchange - Success (200)',
    'POST',
    '/google/exchange',
    {
      body: { code: fbCode, codeVerifier: fbVerifier },
    },
  );

  await callApi(
    '16. Google PKCE Exchange - Replay Attack / Already Consumed (401)',
    'POST',
    '/google/exchange',
    {
      body: { code: fbCode, codeVerifier: fbVerifier },
    },
  );

  const fbAccessToken: string = pkceExchangeRes.body?.data?.accessToken;

  await callApi(
    '17. Add Email (/me/email) - Email Taken By Another User (409)',
    'POST',
    '/me/email',
    {
      token: fbAccessToken,
      body: { email },
    },
  );

  await callApi(
    '18. Add Email (/me/email) - Success For User Without Email (200)',
    'POST',
    '/me/email',
    {
      token: fbAccessToken,
      body: { email: `fb_added_${timestamp}@example.com` },
    },
  );

  // =========================================================================
  // 5. REFRESH TOKEN ROTATION (200, 401)
  // =========================================================================
  const refreshRes = await callApi('19. Refresh Session - Success (200)', 'POST', '/refresh', {
    body: { refreshToken },
  });

  const rotatedRefreshToken: string = refreshRes.body?.data?.refreshToken;

  await callApi('20. Refresh Session - Reusing Old Rotated Token (401)', 'POST', '/refresh', {
    body: { refreshToken },
  });

  // =========================================================================
  // 6. FORGOT & RESET PASSWORD + SESSION REVOCATION (200, 401)
  // =========================================================================
  await callApi('21. Forgot Password - Request Reset OTP (200)', 'POST', '/forgot-password', {
    body: { email },
  });

  await callApi('22. Reset Password - Invalid OTP (401)', 'POST', '/reset-password', {
    body: { email, otp: '000000', password: newPassword },
  });

  // N-7etto OTP ma3rouf f-Database bach n-testiw Reset Password S7i7
  const knownResetOtp = '123456';
  await prisma.passwordResetToken.upsert({
    where: { userId },
    update: {
      tokenHash: hashOtpCode(userId, knownResetOtp),
      attempts: 0,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    },
    create: {
      userId,
      tokenHash: hashOtpCode(userId, knownResetOtp),
      attempts: 0,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    },
  });

  await callApi('23. Reset Password - Success & Revokes All Sessions (200)', 'POST', '/reset-password', {
    body: { email, otp: knownResetOtp, password: newPassword },
  });

  await callApi(
    '24. Refresh Session - Blocked Because Password Reset Revoked Session (401)',
    'POST',
    '/refresh',
    {
      body: { refreshToken: rotatedRefreshToken },
    },
  );

  // =========================================================================
  // 7. LOGOUT FLOW (200, 200 Already Revoked)
  // =========================================================================
  const reLoginRes = await callApi('25. Login With New Password - Success (200)', 'POST', '/login', {
    body: { email, password: newPassword },
  });

  const newSessionRefreshToken: string = reLoginRes.body?.data?.refreshToken;

  await callApi('26. Logout - Success (200)', 'POST', '/logout', {
    body: { refreshToken: newSessionRefreshToken },
  });

  await callApi('27. Logout - Session Already Revoked (200)', 'POST', '/logout', {
    body: { refreshToken: newSessionRefreshToken },
  });

  // =========================================================================
  // 8. GOOGLE OAUTH START & RATE LIMIT (400, 302, 429)
  // =========================================================================
  await callApi('28. Google OAuth Start - Missing PKCE Params (400)', 'GET', '/google');

  const validChallenge = 'A'.repeat(43);
  const validState = 'B'.repeat(43);
  await callApi(
    '29. Google OAuth Start - Redirects To Google (302)',
    'GET',
    `/google?code_challenge=${validChallenge}&mobile_state=${validState}`,
  );

  // 6th call to /login within 60s triggers @Throttle (429 Too Many Requests)
  await callApi('30. Login - Rate Limit / Throttler Triggered (429)', 'POST', '/login', {
    body: { email, password: newPassword },
  });

  await fs.writeFile(
    'auth-full-responses.json',
    JSON.stringify(results, null, 2),
    'utf-8',
  );

  console.log('\n✅ Koulchi daz! 30 JSON responses t-sajlo f auth-full-responses.json');
}

run().catch(async (err) => {
  console.error(err);
  process.exitCode = 1;
}).finally(async () => {
  if (apiServer) await terminateApiServer(apiServer);
  await prisma.$disconnect();
});