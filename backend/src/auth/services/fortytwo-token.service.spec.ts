import {
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { FortyTwoTokenService } from './fortytwo-token.service.js';

describe('FortyTwoTokenService', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env = {
      ...originalEnv,
      FORTYTWO_CLIENT_ID: '42-client-id',
      FORTYTWO_CLIENT_SECRET: '42-client-secret',
      FORTYTWO_CALLBACK_URL: 'http://localhost:3000/api/v1/auth/42/callback',
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('builds a valid 42 Intra OAuth authorization URL', () => {
    const service = new FortyTwoTokenService();
    const url = new URL(service.buildAuthorizationUrl('state-123'));

    expect(url.origin + url.pathname).toBe(
      'https://api.intra.42.fr/oauth/authorize',
    );
    expect(url.searchParams.get('client_id')).toBe('42-client-id');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'http://localhost:3000/api/v1/auth/42/callback',
    );
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('scope')).toBe('public');
    expect(url.searchParams.get('state')).toBe('state-123');
  });

  it('verifies a 42 access token against /v2/me', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: 4242,
          email: 'Student@Student.1337.ma',
          login: 'ael-mous',
          usual_full_name: 'Student 42',
        }),
        { status: 200 },
      ),
    );

    const service = new FortyTwoTokenService();
    await expect(service.verifyAccessToken('42-token')).resolves.toEqual({
      providerAccountId: '4242',
      email: 'student@student.1337.ma',
      login: 'ael-mous',
      displayName: 'Student 42',
    });
  });

  it('exchanges an authorization code for a 42 profile', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: '42-access-token' }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 99,
            email: 'cadet@student.42.fr',
            login: 'cadet',
            displayname: 'Cadet User',
          }),
          { status: 200 },
        ),
      );

    const service = new FortyTwoTokenService();
    const profile = await service.exchangeCodeForProfile('auth-code');

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(profile).toEqual({
      providerAccountId: '99',
      email: 'cadet@student.42.fr',
      login: 'cadet',
      displayName: 'Cadet User',
    });
  });

  it('rejects invalid tokens or unconfigured environment', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('Unauthorized', { status: 401 }),
    );
    const service = new FortyTwoTokenService();
    await expect(service.verifyAccessToken('bad-token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    delete process.env.FORTYTWO_CLIENT_ID;
    const unconfigured = new FortyTwoTokenService();
    expect(() => unconfigured.buildAuthorizationUrl('state')).toThrow(
      InternalServerErrorException,
    );
  });
});
