import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Button, Field } from '@/components';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import { useSafeBack } from '@/hooks/useSafeBack';
import { resendVerificationCode, verifyEmail } from '@/api/auth';
import { isValidEmail } from '@/utils/validation';

const RESEND_COOLDOWN = 30;

export default function VerifyEmail() {
  const router = useRouter();
  const goBack = useSafeBack('/(auth)/sign-in');
  const params = useLocalSearchParams<{ email?: string }>();

  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [isEditingEmail, setIsEditingEmail] = useState(!params.email);

  const [prevParamEmail, setPrevParamEmail] = useState(params.email);
  if (params.email && params.email !== prevParamEmail) {
    setPrevParamEmail(params.email);
    setEmail(params.email);
    setIsEditingEmail(false);
  }

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [secondsLeft]);

  async function onResendCode() {
    const cleanEmail = email.trim();
    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      setError('Please provide a valid email address');
      return;
    }

    setResending(true);
    setResendMessage('');
    setError('');

    try {
      await resendVerificationCode(cleanEmail);
      setSecondsLeft(RESEND_COOLDOWN);
      setResendMessage(`A new 6-digit code has been sent to ${cleanEmail}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not resend verification code');
    } finally {
      setResending(false);
    }
  }

  async function onVerify() {
    const cleanEmail = email.trim();
    const cleanCode = code.trim();

    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      setError('Please enter a valid email address');
      return;
    }

    if (cleanCode.length !== 6 || !/^\d{6}$/.test(cleanCode)) {
      setError('Enter the 6-digit verification code');
      return;
    }

    setLoading(true);
    setError('');
    setResendMessage('');

    try {
      await verifyEmail(cleanEmail, cleanCode);
      router.replace('/(auth)/email-verified');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid or expired verification code');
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
            <View style={styles.iconCircle}>
              <Ionicons name="mail-outline" size={40} color={colors.accent} />
            </View>

            <Text style={styles.title}>Check your inbox</Text>
            <Text style={styles.body}>
              Enter the 6-digit code to activate your account.
            </Text>

            {email && !isEditingEmail ? (
              <View style={styles.emailBadgeRow}>
                <Text style={styles.emailBadgeText} numberOfLines={1}>
                  {email}
                </Text>
                <Pressable
                  onPress={() => setIsEditingEmail(true)}
                  hitSlop={8}
                  style={styles.changeEmailButton}
                >
                  <Text style={styles.changeEmailText}>Change</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          <View style={styles.form}>
            {isEditingEmail ? (
              <Field
                label="Email address"
                placeholder="you@example.com"
                value={email}
                onChangeText={(t) => {
                  setEmail(t);
                  setError('');
                }}
                keyboardType="email-address"
                autoComplete="email"
                autoCapitalize="none"
              />
            ) : null}

            <Field
              label="Verification Code"
              placeholder="123456"
              value={code}
              onChangeText={(t) => {
                setCode(t);
                setError('');
              }}
              keyboardType="number-pad"
              maxLength={6}
              error={error}
              returnKeyType="go"
              onSubmitEditing={onVerify}
            />

            {resendMessage ? (
              <View style={styles.successBox}>
                <Ionicons name="checkmark-circle-outline" size={16} color={colors.success} />
                <Text style={styles.successText}>{resendMessage}</Text>
              </View>
            ) : null}

            <Button label="Verify Email" onPress={onVerify} loading={loading} />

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

          <View style={styles.footer}>
            <Pressable
              style={styles.outline}
              onPress={() => router.replace('/(auth)/sign-in')}
            >
              <Text style={styles.outlineText}>Back to Sign In</Text>
            </Pressable>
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
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.lg,
  },
  back: {
    alignSelf: 'flex-start',
    paddingTop: spacing.sm,
  },
  header: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
    textAlign: 'center',
  },
  body: {
    color: colors.muted,
    fontSize: fontSize.sm,
    textAlign: 'center',
    lineHeight: 20,
  },
  emailBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface2,
    borderRadius: radius.pill,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    marginTop: spacing.xs,
    gap: spacing.sm,
  },
  emailBadgeText: {
    color: colors.text,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
  },
  changeEmailButton: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  changeEmailText: {
    color: colors.accent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },
  form: {
    gap: spacing.lg,
    marginTop: spacing.sm,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: 'rgba(74, 222, 128, 0.1)',
    borderRadius: radius.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.3)',
  },
  successText: {
    color: colors.success,
    fontSize: fontSize.xs,
    textAlign: 'center',
  },
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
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
    opacity: 0.5,
  },
  footer: {
    marginTop: 'auto',
    paddingTop: spacing.lg,
  },
  outline: {
    height: 52,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
  },
  outlineText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
  },
});