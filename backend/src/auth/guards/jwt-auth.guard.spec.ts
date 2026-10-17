import { ExecutionContext } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard.js';

function context(authorization?: string): ExecutionContext {
  const request = { headers: { authorization }, user: undefined };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  const tokenService = { verifyAccessToken: vi.fn() };
  let guard: JwtAuthGuard;

  beforeEach(() => {
    vi.clearAllMocks();
    guard = new JwtAuthGuard(tokenService as never);
  });

  it.each([undefined, 'Basic token', 'Bearer'])(
    'rejects malformed authorization header: %s',
    (authorization) => {
      expect(() => guard.canActivate(context(authorization))).toThrow();
    },
  );

  it('rejects an invalid token', () => {
    tokenService.verifyAccessToken.mockImplementation(() => {
      throw new Error('invalid');
    });
    expect(() => guard.canActivate(context('Bearer token'))).toThrow(
      'Invalid or expired access token.',
    );
  });

  it('sets the authenticated user for a valid token', () => {
    tokenService.verifyAccessToken.mockReturnValue({ sub: 'user-1' });
    const ctx = context('Bearer token');

    expect(guard.canActivate(ctx)).toBe(true);
    expect(ctx.switchToHttp().getRequest().user).toEqual({ id: 'user-1' });
  });
});
