import { UnauthorizedException } from '@nestjs/common';
import type { Profile } from 'passport-google-oauth20';
import { GoogleStrategy } from './google.strategy.js';

function strategyForTest() {
  return Object.create(GoogleStrategy.prototype) as GoogleStrategy;
}

describe('GoogleStrategy', () => {
  it('normalizes a verified Google profile', async () => {
    const result = await strategyForTest().validate(
      'access',
      'refresh',
      {
        id: 'google-1',
        emails: [{ value: ' User@Example.COM ' }],
        _json: { email_verified: true },
        name: { givenName: 'User' },
        displayName: 'Display',
        photos: [{ value: 'https://example.test/photo' }],
      } as Profile,
    );

    expect(result).toEqual({
      providerAccountId: 'google-1',
      email: 'user@example.com',
      emailVerified: true,
      username: 'User',
      picture: 'https://example.test/photo',
    });
  });

  it.each([
    { emails: [{ value: 'user@example.com' }], _json: { email_verified: false } },
    { emails: [], _json: { email_verified: true } },
  ])('rejects an unverified or missing email profile', async (profile) => {
    await expect(
      strategyForTest().validate('access', 'refresh', {
        id: 'google-1',
        ...profile,
      } as Profile),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
