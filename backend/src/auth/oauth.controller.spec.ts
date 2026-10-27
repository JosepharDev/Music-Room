import { OAuthController } from './oauth.controller.js';

describe('OAuthController', () => {
  const oauthService = {
    exchangeGoogleLoginCode: vi.fn(),
    loginWithFacebook: vi.fn(),
    loginWithGoogleIdToken: vi.fn(),
    linkGoogleAccount: vi.fn(),
    linkFacebookAccount: vi.fn(),
    loginWithFortyTwo: vi.fn(),
    linkFortyTwoAccount: vi.fn(),
    handleFortyTwoCallbackCode: vi.fn(),
    createGoogleLoginCode: vi.fn(),
    resolveMobileRedirectUrl: vi.fn(),
  };
  let controller: OAuthController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new OAuthController(oauthService as never);
  });

  it('delegates Google login-code exchange', () => {
    oauthService.exchangeGoogleLoginCode.mockReturnValue('result');
    expect(
      controller.exchangeGoogleLoginCode({
        code: 'code',
        codeVerifier: 'verifier',
      }),
    ).toBe('result');
    expect(oauthService.exchangeGoogleLoginCode).toHaveBeenCalledWith(
      'code',
      'verifier',
    );
  });

  it('delegates Facebook login', () => {
    oauthService.loginWithFacebook.mockReturnValue('result');
    expect(controller.loginWithFacebook({ accessToken: 'token' })).toBe(
      'result',
    );
    expect(oauthService.loginWithFacebook).toHaveBeenCalledWith('token');
  });

  it('delegates Google ID-token login', () => {
    oauthService.loginWithGoogleIdToken.mockReturnValue('result');
    expect(controller.loginWithGoogleIdToken({ idToken: 'token' })).toBe(
      'result',
    );
    expect(oauthService.loginWithGoogleIdToken).toHaveBeenCalledWith('token');
  });

  it('passes the current user to Google account linking', () => {
    oauthService.linkGoogleAccount.mockReturnValue('result');
    expect(
      controller.linkGoogleAccount({ id: 'user-1' }, { idToken: 'token' }),
    ).toBe('result');
    expect(oauthService.linkGoogleAccount).toHaveBeenCalledWith(
      'user-1',
      'token',
    );
  });

  it('passes the current user to Facebook account linking', () => {
    oauthService.linkFacebookAccount.mockReturnValue('result');
    expect(
      controller.linkFacebookAccount(
        { id: 'user-1' },
        { accessToken: 'token' },
      ),
    ).toBe('result');
    expect(oauthService.linkFacebookAccount).toHaveBeenCalledWith(
      'user-1',
      'token',
    );
  });

  it('delegates 42 Intra login, code exchange, and account linking', () => {
    oauthService.loginWithFortyTwo.mockReturnValue('42-login');
    oauthService.exchangeGoogleLoginCode.mockReturnValue('42-exchange');
    oauthService.linkFortyTwoAccount.mockReturnValue('42-linked');

    expect(controller.loginWithFortyTwo({ accessToken: '42-token' })).toBe(
      '42-login',
    );
    expect(
      controller.exchangeFortyTwoLoginCode({
        code: 'code',
        codeVerifier: 'verifier',
      }),
    ).toBe('42-exchange');
    expect(
      controller.linkFortyTwoAccount(
        { id: 'user-1' },
        { accessToken: '42-token' },
      ),
    ).toBe('42-linked');

    expect(oauthService.loginWithFortyTwo).toHaveBeenCalledWith({
      accessToken: '42-token',
    });
    expect(oauthService.exchangeGoogleLoginCode).toHaveBeenCalledWith(
      'code',
      'verifier',
    );
    expect(oauthService.linkFortyTwoAccount).toHaveBeenCalledWith('user-1', {
      accessToken: '42-token',
    });
  });

  describe('fortyTwoAuthCallback', () => {
    const challenge = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';
    const mobileState = '1234567890abcdefghijklmnopqrstuvwxyzABCDEFG';

    function buildRequest(
      query: Record<string, string>,
      session: Record<string, string | undefined>,
    ) {
      return {
        query,
        session: {
          ...session,
          save: (callback: (err?: unknown) => void) => callback(),
        },
      } as never;
    }

    function buildResponse() {
      const res = {
        status: vi.fn(),
        json: vi.fn(),
        redirect: vi.fn(),
      };
      res.status.mockReturnValue(res);
      return res;
    }

    it('rejects a callback without a PKCE session instead of logging in directly', async () => {
      const req = buildRequest({ code: '42-code' }, {});
      const res = buildResponse();

      await expect(
        controller.fortyTwoAuthCallback(req, res as never),
      ).rejects.toMatchObject({ status: 401 });
      expect(oauthService.loginWithFortyTwo).not.toHaveBeenCalled();
      expect(oauthService.handleFortyTwoCallbackCode).not.toHaveBeenCalled();
    });

    it('rejects a callback whose state does not match the session CSRF state', async () => {
      const req = buildRequest(
        { code: '42-code', state: 'attacker-state' },
        {
          oauthCsrfState: 'expected-state',
          oauthCodeChallenge: challenge,
          oauthMobileState: mobileState,
        },
      );
      const res = buildResponse();

      await expect(
        controller.fortyTwoAuthCallback(req, res as never),
      ).rejects.toMatchObject({ status: 401 });
      expect(oauthService.handleFortyTwoCallbackCode).not.toHaveBeenCalled();
    });

    it('issues a one-time login code when state and PKCE session are valid', async () => {
      const expiresAt = new Date('2030-01-01T00:00:00.000Z');
      oauthService.resolveMobileRedirectUrl.mockReturnValue(null);
      oauthService.handleFortyTwoCallbackCode.mockResolvedValue({ id: 'user-1' });
      oauthService.createGoogleLoginCode.mockResolvedValue({
        code: 'one-time-code',
        expiresAt,
      });
      const req = buildRequest(
        { code: '42-code', state: 'expected-state' },
        {
          oauthCsrfState: 'expected-state',
          oauthCodeChallenge: challenge,
          oauthMobileState: mobileState,
        },
      );
      const res = buildResponse();

      await controller.fortyTwoAuthCallback(req, res as never);

      expect(oauthService.handleFortyTwoCallbackCode).toHaveBeenCalledWith(
        '42-code',
      );
      expect(oauthService.createGoogleLoginCode).toHaveBeenCalledWith(
        'user-1',
        challenge,
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        data: { code: 'one-time-code', state: mobileState, expiresAt },
      });
    });
  });
});
