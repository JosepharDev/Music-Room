import { useEffect, useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { Link } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';

import { API_URL } from '@/api/config';
import { exchangeFortyTwoOAuthCode, exchangeGoogleOAuthCode, login, loginWithFacebook, resendVerificationCode } from '@/api/auth';
import { ApiError } from '@/api/errors';
import { SocialButton } from '@/components/SocialButton';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import { getFacebookAppId, generatePKCE, parseOAuthRedirectUrl } from '@/lib/oauth';
import { useAuth } from '@/store/auth';
import { isValidEmail } from '@/utils/validation';

WebBrowser.maybeCompleteAuthSession();

type Errors = { email?: string; password?: string };

function validate(email: string, password: string): Errors {
  const errors: Errors = {};
  if (!isValidEmail(email)) errors.email = 'Enter a valid email address';
  if (password.length < 6) errors.password = 'Password must be at least 6 characters';
  return errors;
}

export default function SignInWeb() {
  const { width } = useWindowDimensions();
  const compact = width < 900;
  const narrow = width < 560;
  const signIn = useAuth((state) => state.signIn);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resendNotice, setResendNotice] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined' || !window.location) return;

    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const returnedState = params.get('state');
    if (!code) return;

    const verifier = window.sessionStorage?.getItem('oauth_verifier');
    const savedState = window.sessionStorage?.getItem('oauth_state');
    const provider = window.sessionStorage?.getItem('oauth_provider');
    if (!verifier || !savedState || savedState !== returnedState) return;

    const authorizationCode = code;
    const codeVerifier = verifier;
    window.sessionStorage?.removeItem('oauth_verifier');
    window.sessionStorage?.removeItem('oauth_state');
    window.sessionStorage?.removeItem('oauth_provider');
    window.history?.replaceState({}, '', window.location.pathname);

    async function exchangeCode() {
      setLoading(true);
      try {
        const authData = provider === 'fortytwo'
          ? await exchangeFortyTwoOAuthCode(authorizationCode, codeVerifier)
          : await exchangeGoogleOAuthCode(authorizationCode, codeVerifier);
        await signIn(authData);
      } catch (error) {
        setSubmitError(error instanceof Error ? error.message : 'Login failed');
      } finally {
        setLoading(false);
      }
    }

    void exchangeCode();
  }, [signIn]);

  function updateEmail(value: string) {
    setEmail(value);
    setErrors((previous) => ({ ...previous, email: undefined }));
    setSubmitError('');
    setUnverifiedEmail(null);
    setResendNotice('');
  }

  function updatePassword(value: string) {
    setPassword(value);
    setErrors((previous) => ({ ...previous, password: undefined }));
    setSubmitError('');
  }

  async function handleSocialSignIn(provider: 'google' | 'facebook' | 'fortytwo') {
    setLoading(true);
    setSubmitError('');

    try {
      let redirectUrl = Linking.createURL('/');
      redirectUrl = redirectUrl.replace(/\b172\.\d+\.\d+\.\d+\b/, 'localhost');

      if (provider === 'facebook') {
        const { state } = await generatePKCE();
        const authUrl = `https://www.facebook.com/v19.0/dialog/oauth?client_id=${encodeURIComponent(getFacebookAppId())}&redirect_uri=${encodeURIComponent(redirectUrl)}&response_type=token&scope=email,public_profile&state=${state}`;
        const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);

        if (result.type === 'success' && result.url) {
          const { accessToken, state: returnedState, error, errorDescription } =
            parseOAuthRedirectUrl(result.url);

          if (error) {
            if (error === 'access_denied') throw new Error('Facebook sign in was cancelled.');
            throw new Error(errorDescription || `Facebook sign in failed: ${error}`);
          }
          if (!accessToken) throw new Error('Facebook did not return an access token. Please try again.');
          if (returnedState && returnedState !== state) {
            throw new Error('OAuth state mismatch. Please try again.');
          }

          const authData = await loginWithFacebook(accessToken);
          await signIn(authData);
        }
        return;
      }

      const { verifier, challenge, state } = await generatePKCE();
      window.sessionStorage?.setItem('oauth_verifier', verifier);
      window.sessionStorage?.setItem('oauth_state', state);
      window.sessionStorage?.setItem('oauth_provider', provider);

      const providerPath = provider === 'fortytwo' ? '42' : 'google';
      const providerName = provider === 'fortytwo' ? '42 Intra' : 'Google';
      const authUrl = `${API_URL}/api/v1/auth/${providerPath}?code_challenge=${challenge}&mobile_state=${state}&redirect_uri=${encodeURIComponent(redirectUrl)}`;
      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);

      if (result.type === 'success' && result.url) {
        const { code, state: returnedState, error } = parseOAuthRedirectUrl(result.url);
        if (error) {
          if (error === 'OAUTH_ACCOUNT_LINK_REQUIRED') {
            throw new Error('An account already uses this email. Sign in with that account first.');
          }
          throw new Error(`${providerName} sign in failed: ${error}`);
        }
        if (!code) throw new Error(`${providerName} did not return an authorization code. Please try again.`);
        if (returnedState !== state) {
          throw new Error('OAuth state mismatch. Please try again.');
        }

        window.sessionStorage?.removeItem('oauth_verifier');
        window.sessionStorage?.removeItem('oauth_state');
        window.sessionStorage?.removeItem('oauth_provider');
        const authData = provider === 'fortytwo'
          ? await exchangeFortyTwoOAuthCode(code, verifier)
          : await exchangeGoogleOAuthCode(code, verifier);
        await signIn(authData);
      }
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Social sign in failed');
    } finally {
      setLoading(false);
    }
  }

  async function onSubmit() {
    const cleanEmail = email.trim();
    const found = validate(cleanEmail, password);
    setErrors(found);
    setSubmitError('');
    setUnverifiedEmail(null);
    setResendNotice('');
    if (Object.keys(found).length > 0) return;

    setLoading(true);
    try {
      const authData = await login(cleanEmail, password);
      await signIn(authData);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Something went wrong');
      if ((error instanceof ApiError && error.code === 'EMAIL_NOT_VERIFIED') ||
          (error instanceof Error && /verify your email|email is not verified/i.test(error.message))) {
        setUnverifiedEmail(cleanEmail);
      }
    } finally {
      setLoading(false);
    }
  }

  async function resendCode() {
    if (!unverifiedEmail || loading) return;
    setLoading(true);
    setResendNotice('');
    try {
      await resendVerificationCode(unverifiedEmail);
      setResendNotice(`A new verification code was sent to ${unverifiedEmail}.`);
    } catch (error) {
      setResendNotice(error instanceof Error ? error.message : 'Could not resend the code.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.pageContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.container, narrow && styles.containerNarrow]}>
        <View style={styles.topBar}>
          <Link href="/(auth)/welcome" asChild>
            <Pressable accessibilityRole="link" style={styles.backLink}>
              <Ionicons name="arrow-back" size={17} color={colors.muted} />
              <Text style={styles.backText}>Back to welcome</Text>
            </Pressable>
          </Link>
          <View style={styles.brand}>
            <View style={styles.brandMark}>
              <Ionicons name="musical-notes" size={18} color={colors.onAccent} />
            </View>
            <Text style={styles.brandName}>Music Room</Text>
          </View>
        </View>

        <View style={[styles.main, compact && styles.mainCompact]}>
          <View style={[styles.intro, compact && styles.introCompact]}>
            <View style={styles.eyebrow}>
              <View style={styles.eyebrowDot} />
              <Text style={styles.eyebrowText}>GOOD MUSIC IS BETTER SHARED</Text>
            </View>
            <Text style={[styles.title, narrow && styles.titleNarrow]}>
              Your room is{ '\n' }
              waiting.
            </Text>
            <Text style={styles.introText}>
              Sign in and get back to the music you share with your friends.
            </Text>
            <View style={styles.promiseList}>
              <View style={styles.promise}>
                <Ionicons name="headset-outline" size={18} color={colors.accent} />
                <Text style={styles.promiseText}>Pick up where your room left off</Text>
              </View>
              <View style={styles.promise}>
                <Ionicons name="thumbs-up-outline" size={18} color={colors.accent} />
                <Text style={styles.promiseText}>Have a say in what plays next</Text>
              </View>
              <View style={styles.promise}>
                <Ionicons name="people-outline" size={18} color={colors.accent} />
                <Text style={styles.promiseText}>Listen together</Text>
              </View>
            </View>
          </View>

          <View style={[styles.card, compact && styles.cardCompact]}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Welcome back</Text>
              <Text style={styles.cardSubtitle}>Sign in to join your rooms.</Text>
            </View>

            <View style={styles.form}>
              <View style={styles.field}>
                <Text style={styles.label}>Email</Text>
                <View style={[styles.inputShell, errors.email && styles.inputShellError]}>
                  <TextInput
                    accessibilityLabel="Email"
                    value={email}
                    onChangeText={updateEmail}
                    placeholder="you@example.com"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    keyboardType="email-address"
                    returnKeyType="next"
                    editable={!loading}
                    style={styles.input}
                  />
                </View>
                {errors.email ? <Text style={styles.fieldError}>{errors.email}</Text> : null}
              </View>

              <View style={styles.field}>
                <View style={styles.passwordLabelRow}>
                  <Text style={styles.label}>Password</Text>
                  <Link href="/(auth)/forgot-password" asChild>
                    <Pressable accessibilityRole="link">
                      <Text style={styles.forgotLink}>Forgot password?</Text>
                    </Pressable>
                  </Link>
                </View>
                <View style={[styles.inputShell, errors.password && styles.inputShellError]}>
                  <TextInput
                    accessibilityLabel="Password"
                    value={password}
                    onChangeText={updatePassword}
                    placeholder="Enter your password"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="current-password"
                    secureTextEntry={!showPassword}
                    returnKeyType="go"
                    onSubmitEditing={onSubmit}
                    editable={!loading}
                    style={styles.input}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    onPress={() => setShowPassword((previous) => !previous)}
                    disabled={loading}
                    hitSlop={10}
                    style={styles.visibilityButton}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={19}
                      color={colors.muted}
                    />
                  </Pressable>
                </View>
                {errors.password ? <Text style={styles.fieldError}>{errors.password}</Text> : null}
              </View>

              {submitError ? (
                <Text accessibilityRole="alert" style={styles.submitError}>
                  {submitError}
                </Text>
              ) : null}

              {unverifiedEmail ? <View style={{ gap: 12, alignItems: 'center' }}>
                <Link href={{ pathname: '/(auth)/verify-email', params: { email: unverifiedEmail } }} asChild>
                  <Pressable accessibilityRole="link"><Text style={styles.forgotLink}>Enter verification code</Text></Pressable>
                </Link>
                <Pressable accessibilityRole="button" disabled={loading} onPress={() => void resendCode()}><Text style={styles.forgotLink}>Resend code</Text></Pressable>
                {resendNotice ? <Text accessibilityRole="alert" style={styles.cardSubtitle}>{resendNotice}</Text> : null}
              </View> : null}

              <Pressable
                accessibilityRole="button"
                onPress={onSubmit}
                disabled={loading}
                style={({ pressed }) => [
                  styles.submitButton,
                  pressed && !loading && styles.pressed,
                  loading && styles.disabled,
                ]}
              >
                {loading ? (
                  <ActivityIndicator color={colors.onAccent} />
                ) : (
                  <>
                    <Text style={styles.submitButtonText}>Sign in</Text>
                    <Ionicons name="arrow-forward" size={17} color={colors.onAccent} />
                  </>
                )}
              </Pressable>
            </View>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>OR</Text>
              <View style={styles.dividerLine} />
            </View>

            <View style={styles.socialGroup}>
              <SocialButton
                provider="fortytwo"
                loading={loading}
                onPress={() => void handleSocialSignIn('fortytwo')}
              />
              <SocialButton
                provider="google"
                loading={loading}
                onPress={() => void handleSocialSignIn('google')}
              />
              <SocialButton
                provider="facebook"
                loading={loading}
                onPress={() => void handleSocialSignIn('facebook')}
              />
            </View>

            <View style={styles.footer}>
              <Text style={styles.footerText}>Don&apos;t have an account? </Text>
              <Link href="/(auth)/sign-up" replace asChild>
                <Pressable accessibilityRole="link">
                  <Text style={styles.footerLink}>Create one</Text>
                </Pressable>
              </Link>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  pageContent: {
    flexGrow: 1,
  },
  container: {
    width: '100%',
    maxWidth: 1260,
    alignSelf: 'center',
    paddingHorizontal: 64,
    paddingBottom: spacing.md,
  },
  containerNarrow: {
    paddingHorizontal: 20,
  },
  topBar: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#292722',
  },
  backLink: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backText: {
    color: colors.muted,
    fontSize: fontSize.sm,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  brandMark: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: fontWeight.bold,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 56,
    paddingVertical: 24,
  },
  mainCompact: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 30,
    paddingVertical: 28,
  },
  intro: {
    flex: 1,
    maxWidth: 510,
  },
  introCompact: {
    maxWidth: 650,
    alignSelf: 'center',
    width: '100%',
  },
  eyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 19,
  },
  eyebrowDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  eyebrowText: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: fontWeight.bold,
    letterSpacing: 1.6,
  },
  title: {
    color: colors.text,
    fontSize: 58,
    lineHeight: 66,
    fontWeight: fontWeight.bold,
    letterSpacing: -2.3,
  },
  titleNarrow: {
    fontSize: 43,
    lineHeight: 50,
    letterSpacing: -1.5,
  },
  introText: {
    maxWidth: 440,
    color: colors.muted,
    fontSize: fontSize.md,
    lineHeight: 26,
    marginTop: 17,
  },
  promiseList: {
    gap: 14,
    marginTop: 28,
  },
  promise: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  promiseText: {
    color: '#D7D3C9',
    fontSize: fontSize.sm,
  },
  card: {
    width: 500,
    padding: 24,
    borderWidth: 1,
    borderColor: '#302E28',
    borderRadius: 24,
    backgroundColor: '#171613',
    shadowColor: '#000000',
    shadowOpacity: 0.24,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 16 },
    elevation: 7,
  },
  cardCompact: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    padding: 22,
  },
  cardHeader: {
    gap: 4,
    marginBottom: 20,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: fontWeight.bold,
    letterSpacing: -0.5,
  },
  cardSubtitle: {
    color: colors.muted,
    fontSize: fontSize.sm,
  },
  form: {
    gap: 15,
  },
  field: {
    gap: 7,
  },
  passwordLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    color: '#D3CEC2',
    fontSize: 12,
    fontWeight: fontWeight.semibold,
  },
  inputShell: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#37342D',
    borderRadius: radius.md,
    backgroundColor: '#201E19',
  },
  inputShellError: {
    borderColor: colors.danger,
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: 44,
    paddingHorizontal: 14,
    color: colors.text,
    fontSize: fontSize.sm,
  },
  visibilityButton: {
    minWidth: 42,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldError: {
    color: colors.danger,
    fontSize: fontSize.xs,
  },
  forgotLink: {
    color: colors.accent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },
  submitError: {
    color: colors.danger,
    fontSize: fontSize.sm,
    textAlign: 'center',
  },
  submitButton: {
    minHeight: 48,
    marginTop: 3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 11,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  submitButtonText: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
  },
  pressed: {
    opacity: 0.82,
  },
  disabled: {
    opacity: 0.55,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    marginVertical: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#343129',
  },
  dividerText: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: fontWeight.semibold,
    letterSpacing: 1,
  },
  socialGroup: {
    gap: 10,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 2,
    marginTop: 17,
  },
  footerText: {
    color: colors.muted,
    fontSize: fontSize.sm,
  },
  footerLink: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
  },
});
