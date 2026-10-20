import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Field, Screen } from '@/components';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import { useSafeBack } from '@/hooks/useSafeBack';
import { requestPasswordReset, resetPassword } from '@/api/auth';
import { isValidEmail, MIN_PASSWORD } from '@/utils/validation';

const RESEND_SECONDS = 30;

export default function ResetPassword() {
  const router = useRouter();
  const goBack = useSafeBack('/(auth)/forgot-password');
  const params = useLocalSearchParams<{ email?: string; otp?: string }>();

  const [email, setEmail] = useState(params.email ?? '');
  const [otp, setOtp] = useState(params.otp ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [errors, setErrors] = useState<{
    email?: string;
    otp?: string;
    password?: string;
    confirmPassword?: string;
  }>({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [success, setSuccess] = useState(false);



  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [secondsLeft]);

  function validate() {
    const errs: typeof errors = {};
    const cleanEmail = email.trim();
    const cleanOtp = otp.trim();

    if (!cleanEmail) {
      errs.email = 'Email is required';
    } else if (!isValidEmail(cleanEmail)) {
      errs.email = 'Enter a valid email address';
    }

    if (!cleanOtp) {
      errs.otp = '6-digit code is required';
    } else if (!/^\d{6}$/.test(cleanOtp)) {
      errs.otp = 'Code must be exactly 6 digits';
    }

    if (password.length < MIN_PASSWORD) {
      errs.password = `Password must be at least ${MIN_PASSWORD} characters`;
    }

    if (password !== confirmPassword) {
      errs.confirmPassword = 'Passwords do not match';
    }

    return errs;
  }

  async function onSubmit() {
    const errs = validate();
    setErrors(errs);
    setSubmitError('');
    if (Object.keys(errs).length > 0) return;

    setLoading(true);
    try {
      await resetPassword(email.trim(), otp.trim(), password);
      setSuccess(true);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Password reset failed');
    } finally {
      setLoading(false);
    }
  }

  async function onResendCode() {
    const cleanEmail = email.trim();
    if (!isValidEmail(cleanEmail)) {
      setErrors((prev) => ({ ...prev, email: 'Enter a valid email to resend code' }));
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

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Pressable onPress={goBack} hitSlop={12} style={styles.back}>
            <Ionicons name="chevron-back" size={26} color={colors.text} />
          </Pressable>

          {success ? (
            <View style={styles.center}>
              <View style={styles.iconCircle}>
                <Ionicons name="checkmark-circle-outline" size={44} color={colors.success} />
              </View>
              <Text style={styles.title}>Password Updated</Text>
              <Text style={styles.body}>
                Your password has been reset successfully. You can now sign in with your new credentials.
              </Text>
              <View style={styles.actions}>
                <Button label="Sign in" onPress={() => router.replace('/(auth)/sign-in')} />
              </View>
            </View>
          ) : (
            <View style={styles.form}>
              <View style={styles.header}>
                <Text style={styles.title}>Reset password</Text>
                <Text style={styles.subtitle}>
                  Enter the 6-digit code sent to your email and create a new password.
                </Text>
              </View>

              {submitError ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{submitError}</Text>
                </View>
              ) : null}

              {resendMessage ? (
                <View style={styles.successBox}>
                  <Text style={styles.successText}>{resendMessage}</Text>
                </View>
              ) : null}

              <Field
                label="Email"
                placeholder="you@example.com"
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  setErrors((prev) => ({ ...prev, email: undefined }));
                }}
                keyboardType="email-address"
                autoComplete="email"
                error={errors.email}
              />

              <Field
                label="6-Digit Reset Code"
                placeholder="123456"
                value={otp}
                onChangeText={(text) => {
                  setOtp(text);
                  setErrors((prev) => ({ ...prev, otp: undefined }));
                }}
                keyboardType="number-pad"
                maxLength={6}
                error={errors.otp}
              />

              <Field
                label="New Password"
                placeholder={`At least ${MIN_PASSWORD} characters`}
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  setErrors((prev) => ({ ...prev, password: undefined }));
                }}
                secureTextEntry={!showPassword}
                error={errors.password}
                right={
                  <Pressable
                    onPress={() => setShowPassword((v) => !v)}
                    hitSlop={8}
                    style={styles.eyeBtn}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                      color={colors.muted}
                    />
                  </Pressable>
                }
              />

              <Field
                label="Confirm New Password"
                placeholder="Re-enter password"
                value={confirmPassword}
                onChangeText={(text) => {
                  setConfirmPassword(text);
                  setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }}
                secureTextEntry={!showConfirmPassword}
                error={errors.confirmPassword}
                right={
                  <Pressable
                    onPress={() => setShowConfirmPassword((v) => !v)}
                    hitSlop={8}
                    style={styles.eyeBtn}
                  >
                    <Ionicons
                      name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                      color={colors.muted}
                    />
                  </Pressable>
                }
              />

              <Button label="Reset password" onPress={onSubmit} loading={loading} />

              <View style={styles.resendRow}>
                <Text style={styles.resendText}>Didn&apos;t get the code? </Text>
                <Pressable
                  onPress={onResendCode}
                  disabled={secondsLeft > 0 || resending}
                  hitSlop={8}
                >
                  <Text
                    style={[
                      styles.resendLink,
                      (secondsLeft > 0 || resending) && styles.disabledLink,
                    ]}
                  >
                    {secondsLeft > 0 ? `Resend in ${secondsLeft}s` : 'Resend code'}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: spacing.xxl,
  },
  back: {
    alignSelf: 'flex-start',
    paddingTop: spacing.sm,
  },
  form: {
    gap: spacing.lg,
    paddingTop: spacing.xl,
  },
  header: {
    gap: spacing.xs,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
  },
  subtitle: {
    color: colors.muted,
    fontSize: fontSize.md,
  },
  errorBox: {
    padding: spacing.md,
    backgroundColor: '#3b1818',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  errorText: {
    color: colors.danger,
    fontSize: fontSize.sm,
  },
  successBox: {
    padding: spacing.md,
    backgroundColor: '#153320',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: {
    color: colors.success,
    fontSize: fontSize.sm,
  },
  eyeBtn: {
    padding: spacing.xs,
  },
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: spacing.sm,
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
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingTop: spacing.xxl * 2,
    paddingBottom: spacing.xxl,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: radius.lg,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    color: colors.muted,
    fontSize: fontSize.md,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  actions: {
    alignSelf: 'stretch',
    paddingTop: spacing.lg,
  },
});
