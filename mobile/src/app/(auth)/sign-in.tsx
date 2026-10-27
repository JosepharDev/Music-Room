import { useState, useEffect } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { useAuth } from '@/store/auth';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import { isValidEmail } from '@/utils/validation';
import { useSafeBack } from '@/hooks/useSafeBack';
import { login, resendVerificationCode } from '@/api/auth';
import { ApiError } from '@/api/errors';
import { SocialButton } from '@/components/SocialButton';
import {
  signInWithFacebook,
  signInWithGoogle,
  signInWith42,
  checkWebOAuthRedirect,
} from '@/lib/socialAuth';

type Errors = { email?: string; password?: string };

function validate(email: string, password: string): Errors {
  const errors: Errors = {};
  if (!isValidEmail(email)) errors.email = 'Enter a valid email address';
  if (password.length < 6) errors.password = 'Password must be at least 6 characters';
  return errors;
}

export default function SignIn() {
  const goBack = useSafeBack();
  const router = useRouter();
  const signIn = useAuth((s) => s.signIn);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resendingCode, setResendingCode] = useState(false);
  const [resendNotice, setResendNotice] = useState('');

  useEffect(() => {
    checkWebOAuthRedirect()
      .then((authData) => {
        if (authData) signIn(authData);
      })
      .catch((err) => {
        setSubmitError(err instanceof Error ? err.message : 'Social login failed');
      });
  }, [signIn]);

  async function handleSocialLogin(provider: 'google' | 'facebook' | 'fortytwo') {
    setLoading(true);
    setSubmitError('');

    try {
      let authData;
      if (provider === 'facebook') {
        authData = await signInWithFacebook('sign-in');
      } else if (provider === 'google') {
        authData = await signInWithGoogle('sign-in');
      } else {
        authData = await signInWith42('sign-in');
      }
      await signIn(authData);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Social login failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleResendCode() {
    if (!unverifiedEmail || resendingCode) return;
    setResendingCode(true);
    setResendNotice('');
    try {
      await resendVerificationCode(unverifiedEmail);
      setResendNotice(`A new 6-digit code was sent to ${unverifiedEmail}`);
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Failed to resend verification code.',
      );
    } finally {
      setResendingCode(false);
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
      const session = await login(cleanEmail, password);
      await signIn(session);
    } catch (e) {
      const isUnverified =
        (e instanceof ApiError && e.code === 'EMAIL_NOT_VERIFIED') ||
        (e instanceof Error &&
          (e.message.toLowerCase().includes('verify your email') ||
            e.message.toLowerCase().includes('email is not verified')));

      if (isUnverified) {
        setUnverifiedEmail(cleanEmail);
        setSubmitError(
          e instanceof Error
            ? e.message
            : 'Please verify your email before logging in.',
        );

        Alert.alert(
          'Email Not Verified',
          'Your account is not activated yet. Would you like to enter your 6-digit verification code now?',
          [
            { text: 'Later', style: 'cancel' },
            {
              text: 'Enter Code',
              onPress: () => {
                router.push({
                  pathname: '/(auth)/verify-email',
                  params: { email: cleanEmail },
                });
              },
            },
          ],
        );
      } else {
        setSubmitError(e instanceof Error ? e.message : 'Something went wrong');
      }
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
                if (unverifiedEmail) {
                  setUnverifiedEmail(null);
                  setSubmitError('');
                  setResendNotice('');
                }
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
                if (unverifiedEmail) {
                  setUnverifiedEmail(null);
                  setSubmitError('');
                  setResendNotice('');
                }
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

            {unverifiedEmail ? (
              <View style={styles.unverifiedCard}>
                <View style={styles.unverifiedHeader}>
                  <View style={styles.unverifiedIconCircle}>
                    <Ionicons name="mail-unread-outline" size={20} color={colors.accent} />
                  </View>
                  <View style={styles.unverifiedHeaderText}>
                    <Text style={styles.unverifiedTitle}>Email Verification Required</Text>
                    <Text style={styles.unverifiedSubtitle}>
                      {submitError || 'Please verify your email before logging in.'}
                    </Text>
                  </View>
                </View>

                <Button
                  label="Enter verification code"
                  onPress={() => {
                    router.push({
                      pathname: '/(auth)/verify-email',
                      params: { email: unverifiedEmail },
                    });
                  }}
                  variant="primary"
                />

                <View style={styles.unverifiedResendRow}>
                  <Text style={styles.unverifiedResendText}>Didn&apos;t get the code? </Text>
                  <Pressable
                    onPress={handleResendCode}
                    disabled={resendingCode}
                    hitSlop={8}
                  >
                    <Text
                      style={[
                        styles.unverifiedResendLink,
                        resendingCode && styles.disabledLink,
                      ]}
                    >
                      {resendingCode ? 'Sending...' : 'Resend code'}
                    </Text>
                  </Pressable>
                </View>

                {resendNotice ? (
                  <View style={styles.resendNoticeBox}>
                    <Ionicons name="checkmark-circle-outline" size={16} color={colors.success} />
                    <Text style={styles.resendNoticeText}>{resendNotice}</Text>
                  </View>
                ) : null}
              </View>
            ) : submitError ? (
              <Text style={styles.submitError}>{submitError}</Text>
            ) : null}

            <Button label="Sign in" onPress={onSubmit} loading={loading} />
          </View>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>OR</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.socialGroup}>
            <SocialButton
              provider="fortytwo"
              onPress={() => handleSocialLogin('fortytwo')}
              loading={loading}
            />
            <SocialButton
              provider="google"
              onPress={() => handleSocialLogin('google')}
              loading={loading}
            />
            <SocialButton
              provider="facebook"
              onPress={() => handleSocialLogin('facebook')}
              loading={loading}
            />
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
  unverifiedCard: {
    backgroundColor: colors.surface,
    borderColor: 'rgba(255, 176, 32, 0.35)',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.md,
  },
  unverifiedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  unverifiedIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 176, 32, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unverifiedHeaderText: {
    flex: 1,
    gap: 2,
  },
  unverifiedTitle: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
  },
  unverifiedSubtitle: {
    color: colors.muted,
    fontSize: fontSize.xs,
    lineHeight: 16,
  },
  unverifiedResendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  unverifiedResendText: {
    color: colors.muted,
    fontSize: fontSize.xs,
  },
  unverifiedResendLink: {
    color: colors.accent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },
  disabledLink: {
    opacity: 0.5,
  },
  resendNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: 'rgba(74, 222, 128, 0.1)',
    borderRadius: radius.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  resendNoticeText: {
    color: colors.success,
    fontSize: fontSize.xs,
    textAlign: 'center',
  },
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