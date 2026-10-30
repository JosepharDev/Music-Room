import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { API_URL } from '@/api/config';
import {
  AuthResponse,
  exchangeGoogleOAuthCode,
  exchangeFortyTwoOAuthCode,
  loginWithFacebook,
} from '@/api/auth';
import {
  generatePKCE,
  parseOAuthRedirectUrl,
} from './oauth';

WebBrowser.maybeCompleteAuthSession();

export async function signInWithFacebook(
  _screenPath?: 'sign-in' | 'sign-up',
): Promise<AuthResponse> {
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

export async function signInWith42(
  screenPath: 'sign-in' | 'sign-up' = 'sign-in',
): Promise<AuthResponse> {
  const { verifier, challenge, state } = await generatePKCE();

  const redirectUrl = Linking.createURL(screenPath);
  const authUrl = `${API_URL}/api/v1/auth/42?code_challenge=${challenge}&mobile_state=${state}&redirect_uri=${encodeURIComponent(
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
          'A Music Room account already uses this email. Please sign in with that account first.',
        );
      }
      throw new Error(`Authentication error from 42: ${oauthError}`);
    }

    if (!code) {
      throw new Error('Authentication finished but no code was received from 42 Intra.');
    }

    if (returnedState && returnedState !== state) {
      throw new Error('OAuth state mismatch. Please try again.');
    }

    return await exchangeFortyTwoOAuthCode(code, verifier);
  }

  throw new Error('42 Intra login was cancelled or dismissed.');
}
