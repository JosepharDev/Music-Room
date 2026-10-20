import { useState, useEffect } from 'react';
import * as WebBrowser from 'expo-web-browser';
import { API_URL } from '@/api/config';
import * as Linking from 'expo-linking';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Link } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { useAuth } from '@/store/auth';
import { colors, fontSize, fontWeight, spacing } from '@/constants/theme';
import { isValidEmail } from '@/utils/validation';
import { useSafeBack } from '@/hooks/useSafeBack';
import { login, exchangeGoogleOAuthCode, loginWithFacebook } from '@/api/auth';
import { generatePKCE, parseOAuthRedirectUrl, buildFacebookAuthUrl, extractOAuthBaseState } from '@/lib/oauth';
import { SocialButton } from '@/components/SocialButton';

WebBrowser.maybeCompleteAuthSession();
type Errors = { email?: string; password?: string };

function validate(email: string, password: string): Errors {
  const errors: Errors = {};
  if (!isValidEmail(email)) errors.email = 'Enter a valid email address';
  if (password.length < 6) errors.password = 'Password must be at least 6 characters';
  return errors;
}


// ---------- screen ----------

export default function SignIn() {
  const goBack = useSafeBack();
  const signIn = useAuth((s) => s.signIn);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.location) return;
    const hash = window.location.hash;
    if (hash && hash.includes('access_token=')) {
      const { accessToken, error, errorDescription } = parseOAuthRedirectUrl(window.location.href);
      const handleFacebook = async () => {
        window.history?.replaceState({}, '', window.location.pathname);
        if (error) {
          setSubmitError(errorDescription || `Facebook login failed: ${error}`);
          return;
        }
        if (accessToken) {
          setLoading(true);
          try {
            const authData = await loginWithFacebook(accessToken);
            await signIn(authData);
          } catch (err) {
            setSubmitError(err instanceof Error ? err.message : 'Facebook login failed');
          } finally {
            setLoading(false);
          }
        }
      };
      handleFacebook();
      return;
    }
    const search = window.location.search;
    if (!search) return;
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
        const handleExchange = async () => {
          setLoading(true);
          try {
            const authData = await exchangeGoogleOAuthCode(code, verifier);
            await signIn(authData);
          } catch (err) {
            setSubmitError(err instanceof Error ? err.message : 'Login failed');
          } finally {
            setLoading(false);
          }
        };
        handleExchange();
      }
    }
  }, [signIn]);

  async function handleSocialLogin(provider: 'google' | 'facebook') {
    setLoading(true);
    setSubmitError('');

    try {
      let redirectUrl = Linking.createURL('sign-in');
      redirectUrl = redirectUrl.replace(/\b172\.\d+\.\d+\.\d+\b/, 'localhost');

      if (provider === 'facebook') {
        const { state } = await generatePKCE();
        const authUrl = buildFacebookAuthUrl(redirectUrl, state);

        const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl, {
          showInRecents: false,
          useProxyActivity: false,
        });

        if (result.type === 'success' && result.url) {
          const { accessToken, state: returnedState, error, errorDescription } = parseOAuthRedirectUrl(result.url);

          if (error) {
            if (error === 'access_denied') {
              throw new Error('Facebook login was cancelled.');
            }
            throw new Error(errorDescription || `Facebook login failed: ${error}`);
          }

          if (!accessToken) {
            throw new Error('Authentication finished but no access token was received from Facebook.');
          }

          const baseState = extractOAuthBaseState(returnedState);
          if (baseState && baseState !== state) {
            throw new Error('OAuth state mismatch. Please try again.');
          }

          const authData = await loginWithFacebook(accessToken);
          await signIn(authData);
        }
        return;
      }

      const { verifier, challenge, state } = await generatePKCE();

      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem('oauth_verifier', verifier);
        window.sessionStorage.setItem('oauth_state', state);
      }

      const authUrl = `${API_URL}/api/v1/auth/google?code_challenge=${challenge}&mobile_state=${state}&redirect_uri=${encodeURIComponent(redirectUrl)}`;

      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl, {
        showInRecents: false,
        useProxyActivity: false,
      });

      if (result.type === 'success' && result.url) {
        const { code, state: returnedState, error: oauthError } = parseOAuthRedirectUrl(result.url);

        if (oauthError) {
          if (oauthError === 'OAUTH_ACCOUNT_LINK_REQUIRED') {
            throw new Error('An account already uses this email. Please sign in with your email & password first.');
          }
          throw new Error(`Authentication error from server: ${oauthError}`);
        }

        if (!code) {
          throw new Error('Authentication finished but no code was received from provider.');
        }

        if (returnedState && returnedState !== state) {
          throw new Error('OAuth state mismatch. Please try again.');
        }

        const authData = await exchangeGoogleOAuthCode(code, verifier);
        await signIn(authData);
      }
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Social login failed');
    } finally {
      setLoading(false);
    }
  }

  async function onSubmit() {
    const cleanEmail = email.trim();
    const found = validate(cleanEmail, password);
    setErrors(found);
    setSubmitError('');
    if (Object.keys(found).length > 0) return;

    setLoading(true);
    try {
      const session = await login(cleanEmail, password);
      await signIn(session); 
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Pressable onPress={goBack} hitSlop={12} style={styles.back}>
            <Ionicons name="chevron-back" size={26} color={colors.text} />
          </Pressable>

          <View style={styles.header}>
            <Text style={styles.title}>Welcome back</Text>
            <Text style={styles.subtitle}>Sign in to join your rooms</Text>
          </View>

          <View style={styles.form}>
            <Field
              label="Email"
              placeholder="you@example.com"
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                setErrors((prev) => ({ ...prev, email: undefined }));
              }}
              error={errors.email}
              keyboardType="email-address"
              autoComplete="email"
              returnKeyType="next"
            />

            <Field
              label="Password"
              placeholder="••••••••"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                setErrors((prev) => ({ ...prev, password: undefined }));
              }}
              error={errors.password}
              secureTextEntry={!showPassword}
              autoComplete="password"
              returnKeyType="go"
              onSubmitEditing={onSubmit}
              right={
                <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={12}>
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={22}
                    color={colors.muted}
                  />
                </Pressable>
              }
            />

            <Link href="/(auth)/forgot-password" asChild>
              <Pressable hitSlop={8} style={{ alignSelf: 'flex-end' }}>
                <Text style={styles.forgot}>Forgot password?</Text>
              </Pressable>
            </Link>

            {submitError ? <Text style={styles.submitError}>{submitError}</Text> : null}

            <Button label="Sign in" onPress={onSubmit} loading={loading} />
          </View>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>OR</Text>
            <View style={styles.dividerLine}/>
          </View>

          <View style={styles.socialGroup}>
            <SocialButton provider="google" onPress={() => handleSocialLogin('google')} />
            <SocialButton provider="facebook" onPress={() => handleSocialLogin('facebook')} />
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Don&apos;t have an account? </Text>
            <Link href="/(auth)/sign-up" replace style={styles.link}>
              Create one
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingBottom: spacing.xl,
    gap: spacing.xl,
  },
  back: { alignSelf: 'flex-start', paddingTop: spacing.sm },
  header: { gap: spacing.xs },
  title: { color: colors.text, fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  subtitle: { color: colors.muted, fontSize: fontSize.md },
  form: { gap: spacing.lg },
  forgot: {
    color: colors.accent,
    fontSize: fontSize.sm,
    alignSelf: 'flex-end',
  },
  submitError: { color: colors.danger, fontSize: fontSize.sm, textAlign: 'center' },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 'auto',   
  },
  footerText: { color: colors.muted, fontSize: fontSize.sm },
  link: { color: colors.accent, fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.md,
    gap: spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.surface2,
  },
  dividerText: {
    color: colors.muted,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },
  socialGroup: {
    gap: spacing.sm,
  },
});