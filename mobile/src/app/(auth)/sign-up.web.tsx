import { useEffect, useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { Link, useRouter } from 'expo-router';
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
import { register, exchangeFortyTwoOAuthCode, exchangeGoogleOAuthCode, loginWithFacebook } from '@/api/auth';
import { SocialButton } from '@/components/SocialButton';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import { getFacebookAppId, generatePKCE, parseOAuthRedirectUrl } from '@/lib/oauth';
import { useAuth } from '@/store/auth';
import { isValidEmail, isValidUsername, MIN_PASSWORD } from '@/utils/validation';

WebBrowser.maybeCompleteAuthSession();

type Form = {
  username: string;
  email: string;
  password: string;
  confirm: string;
};

type Errors = Partial<Record<keyof Form, string>>;

function validate(form: Form): Errors {
  const errors: Errors = {};

  if (!isValidUsername(form.username)) {
    errors.username = '3–20 characters (letters, numbers, underscores only)';
  }
  if (!isValidEmail(form.email)) {
    errors.email = 'Enter a valid email address';
  }
  if (form.password.length < MIN_PASSWORD) {
    errors.password = `Use at least ${MIN_PASSWORD} characters`;
  } else if (!/\d/.test(form.password)) {
    errors.password = 'Add at least one number';
  }
  if (form.confirm !== form.password) {
    errors.confirm = 'Passwords do not match';
  }

  return errors;
}

export default function SignUpWeb() {
  const { width } = useWindowDimensions();
  const compact = width < 900;
  const narrow = width < 560;
  const router = useRouter();
  const signIn = useAuth((state) => state.signIn);

  const [form, setForm] = useState<Form>({ username: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);

  function update(field: keyof Form, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setSubmitError('');
  }

  useEffect(() => {
    if (typeof window === 'undefined' || !window.location) return;

    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const returnedState = params.get('state');
    if (!code) return;
    const authorizationCode = code;

    const verifier = window.sessionStorage?.getItem('oauth_verifier');
    const savedState = window.sessionStorage?.getItem('oauth_state');
    const provider = window.sessionStorage?.getItem('oauth_provider');
    if (!verifier || !savedState || savedState !== returnedState) return;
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
        setSubmitError(error instanceof Error ? error.message : 'Social sign up failed');
      } finally {
        setLoading(false);
      }
    }

    void exchangeCode();
  }, [signIn]);

  async function handleSocialSignUp(provider: 'google' | 'facebook' | 'fortytwo') {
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
            if (error === 'access_denied') throw new Error('Facebook sign up was cancelled.');
            throw new Error(errorDescription || `Facebook sign up failed: ${error}`);
          }
          if (!accessToken) {
            throw new Error('Facebook did not return an access token. Please try again.');
          }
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
          throw new Error(`${providerName} sign up failed: ${error}`);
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
      setSubmitError(error instanceof Error ? error.message : 'Social sign up failed');
    } finally {
      setLoading(false);
    }
  }

  async function onSubmit() {
    const clean: Form = {
      ...form,
      username: form.username.trim(),
      email: form.email.trim(),
    };
    const found = validate(clean);
    setErrors(found);
    setSubmitError('');
    if (Object.keys(found).length > 0) return;

    setLoading(true);
    try {
      await register({
        username: clean.username,
        email: clean.email,
        password: clean.password,
        confirmPassword: clean.confirm,
      });
      router.push({ pathname: '/(auth)/verify-email', params: { email: clean.email } });
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  function renderField(
    field: keyof Form,
    label: string,
    placeholder: string,
    options: {
      secure?: boolean;
      keyboardType?: 'default' | 'email-address';
      autoComplete?: 'username' | 'email' | 'new-password';
      submit?: boolean;
    } = {},
  ) {
    const isPassword = field === 'password' || field === 'confirm';
    const visible = !isPassword || showPassword;

    return (
      <View style={[styles.field, narrow && styles.fieldNarrow]}>
        <Text style={styles.label}>{label}</Text>
        <View style={[styles.inputShell, errors[field] && styles.inputShellError]}>
          <TextInput
            accessibilityLabel={label}
            value={form[field]}
            onChangeText={(value) => update(field, value)}
            placeholder={placeholder}
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={options.autoComplete}
            keyboardType={options.keyboardType}
            secureTextEntry={isPassword && !visible}
            returnKeyType={options.submit ? 'go' : 'next'}
            onSubmitEditing={options.submit ? onSubmit : undefined}
            editable={!loading}
            style={styles.input}
          />
          {isPassword ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={showPassword ? 'Hide passwords' : 'Show passwords'}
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
          ) : null}
        </View>
        {errors[field] ? <Text style={styles.fieldError}>{errors[field]}</Text> : null}
      </View>
    );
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
              Make room for{ '\n' }
              the music.
            </Text>
            <Text style={styles.introText}>
              Create an account to start a room, invite your friends, and decide together what
              plays.
            </Text>
            <View style={styles.promiseList}>
              <View style={styles.promise}>
                <Ionicons name="thumbs-up-outline" size={18} color={colors.accent} />
                <Text style={styles.promiseText}>Vote for the next track</Text>
              </View>
              <View style={styles.promise}>
                <Ionicons name="swap-horizontal-outline" size={18} color={colors.accent} />
                <Text style={styles.promiseText}>Suggest songs together</Text>
              </View>
              <View style={styles.promise}>
                <Ionicons name="list-outline" size={18} color={colors.accent} />
                <Text style={styles.promiseText}>Build playlists together</Text>
              </View>
            </View>
          </View>

          <View style={[styles.card, compact && styles.cardCompact]}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Create your account</Text>
              <Text style={styles.cardSubtitle}>It only takes a minute.</Text>
            </View>

            <View style={styles.form}>
              <View style={[styles.fieldsGrid, narrow && styles.fieldsGridNarrow]}>
                {renderField('username', 'Username', 'e.g. youssef_81', {
                  autoComplete: 'username',
                })}
                {renderField('email', 'Email', 'you@example.com', {
                  keyboardType: 'email-address',
                  autoComplete: 'email',
                })}
                {renderField('password', 'Password', 'At least 8 characters', {
                  secure: true,
                  autoComplete: 'new-password',
                })}
                {renderField('confirm', 'Confirm password', 'Enter your password again', {
                  secure: true,
                  autoComplete: 'new-password',
                  submit: true,
                })}
              </View>
              <Text style={styles.hint}>At least {MIN_PASSWORD} characters, with a number.</Text>

              {submitError ? (
                <Text accessibilityRole="alert" style={styles.submitError}>
                  {submitError}
                </Text>
              ) : null}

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
                    <Text style={styles.submitButtonText}>Create account</Text>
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
                onPress={() => void handleSocialSignUp('fortytwo')}
              />
              <SocialButton
                provider="google"
                loading={loading}
                onPress={() => void handleSocialSignUp('google')}
              />
              <SocialButton
                provider="facebook"
                loading={loading}
                onPress={() => void handleSocialSignUp('facebook')}
              />
            </View>

            <View style={styles.footer}>
              <Text style={styles.footerText}>Already have an account? </Text>
              <Link href="/(auth)/sign-in" replace asChild>
                <Pressable accessibilityRole="link">
                  <Text style={styles.footerLink}>Sign in</Text>
                </Pressable>
              </Link>
            </View>
          </View>
        </View>

        <Text style={styles.bottomNote}>Listen together. Decide together.</Text>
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
    marginBottom: 15,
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
    gap: 12,
  },
  fieldsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  fieldsGridNarrow: {
    flexDirection: 'column',
  },
  field: {
    width: '48%',
    gap: 7,
  },
  fieldNarrow: {
    width: '100%',
  },
  label: {
    color: '#D3CEC2',
    fontSize: 12,
    fontWeight: fontWeight.semibold,
  },
  inputShell: {
    minHeight: 44,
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
    height: 43,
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
  hint: {
    marginTop: -3,
    color: colors.muted,
    fontSize: fontSize.xs,
  },
  submitError: {
    color: colors.danger,
    fontSize: fontSize.sm,
    textAlign: 'center',
  },
  submitButton: {
    minHeight: 47,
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
    marginVertical: 14,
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
    marginTop: 16,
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
  bottomNote: {
    alignSelf: 'center',
    color: '#777165',
    fontSize: fontSize.xs,
  },
});
