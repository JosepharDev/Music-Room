import 'express-session';

declare module 'express-session' {
  interface SessionData {
    oauthCodeChallenge?: string;
    oauthMobileState?: string;
    oauthRedirectUri?: string;
    oauthCsrfState?: string;
  }
}
