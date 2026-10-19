import { ExecutionContext, HttpStatus } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AppException } from '../../common/errors/app.exception.js';
import { GoogleOAuthStartGuard } from './google-oauth-start.guard.js';

const VALID_CHALLENGE = 'A'.repeat(43);
const VALID_STATE = 'B'.repeat(43);

function contextFor(
  query: Record<string, unknown>,
  save: (callback: (error?: Error) => void) => void = (callback) =>
    callback(),
) {
  const request = { query, session: { save } };
  return {
    request,
    context: {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext,
  };
}

describe('GoogleOAuthStartGuard', () => {
  let guard: GoogleOAuthStartGuard;

  beforeEach(() => {
    guard = new GoogleOAuthStartGuard();
    vi.spyOn(AuthGuard('google').prototype, 'canActivate').mockResolvedValue(
      true,
    );
  });

  it.each([
    [{ mobile_state: VALID_STATE }],
    [{ code_challenge: 'invalid', mobile_state: VALID_STATE }],
    [{ code_challenge: VALID_CHALLENGE }],
    [{ code_challenge: VALID_CHALLENGE, mobile_state: 'invalid' }],
  ])('rejects invalid OAuth query %#', async (query) => {
    await expect(guard.canActivate(contextFor(query).context)).rejects.toThrow(
      AppException,
    );
  });

  it('stores the PKCE values and saves the session', async () => {
    const save = vi.fn((callback: (error?: Error) => void) => callback());
    const { context, request } = contextFor(
      { code_challenge: VALID_CHALLENGE, mobile_state: VALID_STATE },
      save,
    );

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.session).toMatchObject({
      oauthCodeChallenge: VALID_CHALLENGE,
      oauthMobileState: VALID_STATE,
    });
    expect(save).toHaveBeenCalledOnce();
  });

  it('maps session save errors to an internal error', async () => {
    const { context } = contextFor(
      { code_challenge: VALID_CHALLENGE, mobile_state: VALID_STATE },
      (callback) => callback(new Error('session unavailable')),
    );

    try {
      await guard.canActivate(context);
      throw new Error('Expected session save to fail.');
    } catch (error) {
      expect(error).toBeInstanceOf(AppException);
      const exception = error as AppException;
      expect(exception.getStatus()).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    }
  });
});
