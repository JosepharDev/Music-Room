import { useEffect, useState } from 'react';
import { Link, useLocalSearchParams } from 'expo-router';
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

import { requestPasswordReset, resetPassword } from '@/api/auth';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import { isValidEmail, MIN_PASSWORD } from '@/utils/validation';

const RESEND_SECONDS = 30;

type Errors = {
  email?: string;
  otp?: string;
  password?: string;
  confirmPassword?: string;
};

export default function ResetPasswordWeb() {
  const { width } = useWindowDimensions();
  const narrow = width < 560;
  const params = useLocalSearchParams<{ email?: string; otp?: string }>();

  const [email, setEmail] = useState(params.email ?? '');
  const [otp, setOtp] = useState(params.otp ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState('');
  const [resendMessage, setResendMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timeout = setTimeout(() => setSecondsLeft((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timeout);
  }, [secondsLeft]);

  function validate(): Errors {
    const nextErrors: Errors = {};
    const cleanEmail = email.trim();
    const cleanOtp = otp.trim();

    if (!cleanEmail) nextErrors.email = 'Email is required';
    else if (!isValidEmail(cleanEmail)) nextErrors.email = 'Enter a valid email address';

    if (!cleanOtp) nextErrors.otp = '6-digit code is required';
    else if (!/^\d{6}$/.test(cleanOtp)) nextErrors.otp = 'Code must be exactly 6 digits';

    if (password.length < MIN_PASSWORD) {
      nextErrors.password = `Password must be at least ${MIN_PASSWORD} characters`;
    }
    if (password !== confirmPassword) nextErrors.confirmPassword = 'Passwords do not match';

    return nextErrors;
  }

  async function onSubmit() {
    const nextErrors = validate();
    setErrors(nextErrors);
    setSubmitError('');
    if (Object.keys(nextErrors).length > 0) return;

    setLoading(true);
    try {
      await resetPassword(email.trim(), otp.trim(), password);
      setSuccess(true);
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : 'Password reset failed');
    } finally {
      setLoading(false);
    }
  }

  async function onResendCode() {
    const cleanEmail = email.trim();
    if (!isValidEmail(cleanEmail)) {
      setErrors((previous) => ({ ...previous, email: 'Enter a valid email to resend code' }));
      return;
    }

    setResending(true);
    setResendMessage('');
    setSubmitError('');
    try {
      await requestPasswordReset(cleanEmail);
      setSecondsLeft(RESEND_SECONDS);
      setResendMessage('A new 6-digit code has been sent to your email.');
    } catch {
      setSubmitError('Could not resend reset code. Please try again.');
    } finally {
      setResending(false);
    }
  }

  function updateEmail(value: string) {
    setEmail(value);
    setErrors((previous) => ({ ...previous, email: undefined }));
  }

  function updateOtp(value: string) {
    setOtp(value.replace(/\D/g, '').slice(0, 6));
    setErrors((previous) => ({ ...previous, otp: undefined }));
  }

  function updatePassword(value: string) {
    setPassword(value);
    setErrors((previous) => ({ ...previous, password: undefined }));
  }

  function updateConfirmPassword(value: string) {
    setConfirmPassword(value);
    setErrors((previous) => ({ ...previous, confirmPassword: undefined }));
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
          <Link href="/(auth)/forgot-password" asChild>
            <Pressable accessibilityRole="link" style={styles.backLink}>
              <Ionicons name="arrow-back" size={17} color={colors.muted} />
              <Text style={styles.backText}>Back to forgot password</Text>
            </Pressable>
          </Link>
          <View style={styles.brand}>
            <View style={styles.brandMark}>
              <Ionicons name="musical-notes" size={18} color={colors.onAccent} />
            </View>
            <Text style={styles.brandName}>Music Room</Text>
          </View>
        </View>

        <View style={styles.main}>
          {success ? (
            <View style={[styles.card, styles.successCard, narrow && styles.cardNarrow]}>
              <View style={styles.successIcon}>
                <Ionicons name="checkmark-circle-outline" size={44} color={colors.success} />
              </View>
              <Text style={styles.successTitle}>Password Updated</Text>
              <Text style={styles.successBody}>
                Your password has been reset successfully. You can now sign in with your new credentials.
              </Text>
              <Link href="/(auth)/sign-in" replace asChild>
                <Pressable
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.submitButton, pressed && styles.pressed]}
                >
                  <Text style={styles.submitButtonText}>Sign in</Text>
                  <Ionicons name="arrow-forward" size={17} color={colors.onAccent} />
                </Pressable>
              </Link>
            </View>
          ) : (
            <View style={[styles.card, narrow && styles.cardNarrow]}>
              <View style={styles.cardHeader}>
                <Text style={styles.title}>Reset password</Text>
                <Text style={styles.subtitle}>
                  Enter the 6-digit code sent to your email and create a new password.
                </Text>
              </View>

              {submitError ? (
                <View style={styles.errorBox}>
                  <Text accessibilityRole="alert" style={styles.errorText}>{submitError}</Text>
                </View>
              ) : null}

              {resendMessage ? (
                <View style={styles.successBox}>
                  <Text accessibilityLiveRegion="polite" style={styles.successText}>{resendMessage}</Text>
                </View>
              ) : null}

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
                      editable={!loading && !resending}
                      style={styles.input}
                    />
                  </View>
                  {errors.email ? <Text style={styles.fieldError}>{errors.email}</Text> : null}
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>6-Digit Reset Code</Text>
                  <View style={[styles.inputShell, errors.otp && styles.inputShellError]}>
                    <TextInput
                      accessibilityLabel="6-digit reset code"
                      value={otp}
                      onChangeText={updateOtp}
                      placeholder="123456"
                      placeholderTextColor={colors.muted}
                      keyboardType="number-pad"
                      autoComplete="one-time-code"
                      maxLength={6}
                      returnKeyType="next"
                      editable={!loading}
                      style={[styles.input, styles.codeInput]}
                    />
                  </View>
                  {errors.otp ? <Text style={styles.fieldError}>{errors.otp}</Text> : null}
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>New Password</Text>
                  <View style={[styles.inputShell, errors.password && styles.inputShellError]}>
                    <TextInput
                      accessibilityLabel="New password"
                      value={password}
                      onChangeText={updatePassword}
                      placeholder={`At least ${MIN_PASSWORD} characters`}
                      placeholderTextColor={colors.muted}
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="new-password"
                      secureTextEntry={!showPassword}
                      returnKeyType="next"
                      editable={!loading}
                      style={styles.input}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                      onPress={() => setShowPassword((visible) => !visible)}
                      disabled={loading}
                      hitSlop={8}
                      style={styles.eyeButton}
                    >
                      <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={19} color={colors.muted} />
                    </Pressable>
                  </View>
                  {errors.password ? <Text style={styles.fieldError}>{errors.password}</Text> : null}
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>Confirm New Password</Text>
                  <View style={[styles.inputShell, errors.confirmPassword && styles.inputShellError]}>
                    <TextInput
                      accessibilityLabel="Confirm new password"
                      value={confirmPassword}
                      onChangeText={updateConfirmPassword}
                      placeholder="Re-enter password"
                      placeholderTextColor={colors.muted}
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="new-password"
                      secureTextEntry={!showConfirmPassword}
                      returnKeyType="go"
                      onSubmitEditing={() => void onSubmit()}
                      editable={!loading}
                      style={styles.input}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={showConfirmPassword ? 'Hide password' : 'Show password'}
                      onPress={() => setShowConfirmPassword((visible) => !visible)}
                      disabled={loading}
                      hitSlop={8}
                      style={styles.eyeButton}
                    >
                      <Ionicons name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'} size={19} color={colors.muted} />
                    </Pressable>
                  </View>
                  {errors.confirmPassword ? <Text style={styles.fieldError}>{errors.confirmPassword}</Text> : null}
                </View>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => void onSubmit()}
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
                      <Text style={styles.submitButtonText}>Reset password</Text>
                      <Ionicons name="arrow-forward" size={17} color={colors.onAccent} />
                    </>
                  )}
                </Pressable>
              </View>

              <View style={styles.resendRow}>
                <Text style={styles.resendText}>Didn&apos;t get the code? </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void onResendCode()}
                  disabled={secondsLeft > 0 || resending || loading}
                  hitSlop={8}
                >
                  <Text style={[styles.resendLink, (secondsLeft > 0 || resending) && styles.disabledLink]}>
                    {resending ? 'Sending…' : secondsLeft > 0 ? `Resend in ${secondsLeft}s` : 'Resend code'}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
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
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
  },
  card: {
    width: '100%',
    maxWidth: 560,
    padding: 28,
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
  cardNarrow: {
    padding: 22,
  },
  cardHeader: {
    gap: spacing.xs,
    marginBottom: spacing.xl,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
  },
  subtitle: {
    color: colors.muted,
    fontSize: fontSize.md,
    lineHeight: 24,
  },
  form: {
    gap: spacing.lg,
  },
  field: {
    gap: 7,
  },
  label: {
    color: '#D3CEC2',
    fontSize: 12,
    fontWeight: fontWeight.semibold,
  },
  inputShell: {
    minHeight: 50,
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
    height: 48,
    paddingHorizontal: 14,
    color: colors.text,
    fontSize: fontSize.sm,
  },
  codeInput: {
    textAlign: 'center',
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    letterSpacing: 8,
  },
  eyeButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldError: {
    color: colors.danger,
    fontSize: fontSize.xs,
  },
  errorBox: {
    marginBottom: spacing.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.md,
    backgroundColor: '#3b1818',
  },
  errorText: {
    color: colors.danger,
    fontSize: fontSize.sm,
  },
  successBox: {
    marginBottom: spacing.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radius.md,
    backgroundColor: '#153320',
  },
  successText: {
    color: colors.success,
    fontSize: fontSize.sm,
  },
  submitButton: {
    width: '100%',
    minHeight: 50,
    marginTop: 2,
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
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 3,
    paddingTop: spacing.xl,
  },
  resendText: {
    color: colors.muted,
    fontSize: fontSize.sm,
  },
  resendLink: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
  },
  disabledLink: {
    color: colors.muted,
    opacity: 0.6,
  },
  successCard: {
    alignItems: 'center',
    paddingVertical: 42,
  },
  successIcon: {
    width: 80,
    height: 80,
    borderRadius: radius.lg,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  successTitle: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
    textAlign: 'center',
  },
  successBody: {
    maxWidth: 410,
    color: colors.muted,
    fontSize: fontSize.md,
    lineHeight: 24,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
