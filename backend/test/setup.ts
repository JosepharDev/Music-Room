import 'dotenv/config';
import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), '.env.test'), override: true });

const required = [
  'JWT_SECRET',
  'OTP_HASH_SECRET',
  'OAUTH_SESSION_SECRET',
  'DATABASE_URL',
];

for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`[test/setup.ts] ${key} is missing from .env.test`);
  }
}

if (Buffer.byteLength(process.env.JWT_SECRET!, 'utf8') < 32) {
  throw new Error('[test/setup.ts] JWT_SECRET must be at least 32 bytes');
}
if (Buffer.byteLength(process.env.OTP_HASH_SECRET!, 'utf8') < 32) {
  throw new Error('[test/setup.ts] OTP_HASH_SECRET must be at least 32 bytes');
}
