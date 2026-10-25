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
});
