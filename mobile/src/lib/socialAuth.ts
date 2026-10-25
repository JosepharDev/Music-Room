import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { API_URL } from '@/api/config';
import {
  AuthResponse,
  exchangeGoogleOAuthCode,
  loginWithFacebook,
} from '@/api/auth';
import {
  generatePKCE,
  getFacebookAppId,
  parseOAuthRedirectUrl,
} from './oauth';

WebBrowser.maybeCompleteAuthSession();

/**
 * Sign in or sign up with Facebook.
 * - On Native (Android / iOS): Uses official react-native-fbsdk-next native SDK.
 * - On Web: Uses standard Web OAuth flow.
 */
export async function signInWithFacebook(
  screenPath: 'sign-in' | 'sign-up' = 'sign-in',
): Promise<AuthResponse> {
  if (Platform.OS === 'web') {
    const appId = getFacebookAppId();
    const redirectUri =
      typeof window !== 'undefined'
        ? `${window.location.origin}/${screenPath}`
        : 'http://localhost:8081/';

    const { state } = await generatePKCE();
    const authUrl = `https://www.facebook.com/v19.0/dialog/oauth?client_id=${appId}&redirect_uri=${encodeURIComponent(
      redirectUri,
    )}&response_type=token&scope=email,public_profile&state=${encodeURIComponent(state)}`;

    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri, {
      showInRecents: false,
      useProxyActivity: false,
    });

    if (result.type === 'success' && result.url) {
      const { accessToken, error, errorDescription } = parseOAuthRedirectUrl(result.url);

      if (error) {
        if (error === 'access_denied') {
          throw new Error('Facebook login was cancelled.');
        }
        throw new Error(errorDescription || `Facebook login failed: ${error}`);
      }

      if (!accessToken) {
        throw new Error('Authentication finished but no access token was received from Facebook.');
      }

      return await loginWithFacebook(accessToken);
    }

    throw new Error('Facebook login was cancelled or dismissed.');
  }

  const { LoginManager, AccessToken } = require('react-native-fbsdk-next');

  LoginManager.logOut();

  const result = await LoginManager.logInWithPermissions(['public_profile', 'email']);
  if (result.isCancelled) {
    throw new Error('Facebook login was cancelled.');
  }

  const tokenData = await AccessToken.getCurrentAccessToken();
  if (!tokenData?.accessToken) {
    throw new Error('Authentication finished but no access token was received from Facebook.');
  }

  return await loginWithFacebook(tokenData.accessToken);
}

export async function signInWithGoogle(
  screenPath: 'sign-in' | 'sign-up' = 'sign-in',
): Promise<AuthResponse> {
  const { verifier, challenge, state } = await generatePKCE();

  if (typeof window !== 'undefined' && window.sessionStorage) {
    window.sessionStorage.setItem('oauth_verifier', verifier);
    window.sessionStorage.setItem('oauth_state', state);
  }

  const redirectUrl = Linking.createURL(screenPath);
  const authUrl = `${API_URL}/api/v1/auth/google?code_challenge=${challenge}&mobile_state=${state}&redirect_uri=${encodeURIComponent(
    redirectUrl,
  )}`;

  const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl, {
    showInRecents: false,
    useProxyActivity: false,
  });

  if (result.type === 'success' && result.url) {
    const { code, state: returnedState, error: oauthError } = parseOAuthRedirectUrl(result.url);

    if (oauthError) {
      if (oauthError === 'OAUTH_ACCOUNT_LINK_REQUIRED') {
        throw new Error(
          'An account already uses this email. Please sign in with your email & password first.',
        );
      }
      throw new Error(`Authentication error from server: ${oauthError}`);
    }

    if (!code) {
      throw new Error('Authentication finished but no code was received from provider.');
    }

    if (returnedState && returnedState !== state) {
      throw new Error('OAuth state mismatch. Please try again.');
    }

    return await exchangeGoogleOAuthCode(code, verifier);
  }

  throw new Error('Google login was cancelled or dismissed.');
}

export async function checkWebOAuthRedirect(): Promise<AuthResponse | null> {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.location) {
    return null;
  }

  // 1. Facebook hash fragment: #access_token=...
  const hash = window.location.hash;
  if (hash && hash.includes('access_token=')) {
    const { accessToken, error, errorDescription } = parseOAuthRedirectUrl(window.location.href);
    window.history?.replaceState({}, '', window.location.pathname);

    if (error) {
      throw new Error(errorDescription || `Facebook login failed: ${error}`);
    }
    if (accessToken) {
      return await loginWithFacebook(accessToken);
    }
  }

  // 2. Google query code: ?code=...&state=...
  const search = window.location.search;
  if (search) {
    const params = new URLSearchParams(search);
    const code = params.get('code');
    const returnedState = params.get('state');

    if (code) {
      const verifier = window.sessionStorage?.getItem('oauth_verifier');
      const savedState = window.sessionStorage?.getItem('oauth_state');

      if (verifier && (!savedState || savedState === returnedState)) {
        window.sessionStorage?.removeItem('oauth_verifier');
        window.sessionStorage?.removeItem('oauth_state');
        window.history?.replaceState({}, '', window.location.pathname);
        return await exchangeGoogleOAuthCode(code, verifier);
      }
    }
  }

  return null;
}
