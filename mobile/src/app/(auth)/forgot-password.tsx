import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { isValidEmail } from '@/utils/validation';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import { useSafeBack } from '@/hooks/useSafeBack';
import { requestPasswordReset } from '@/api/auth';

const RESEND_SECONDS = 30;

export default function ForgotPassword() {
  const router = useRouter();
  const goBack = useSafeBack('/(auth)/sign-in');

  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [secondsLeft]);

  async function onSend() {
    const clean = email.trim();
    if (!isValidEmail(clean)) {
      setError('Enter a valid email address');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await requestPasswordReset(clean);
      setSent(true);
      setSecondsLeft(RESEND_SECONDS);
      // router.push({
      //   pathname: '/(auth)/reset-password',
      //   params: { email: clean },
      // });
    } catch {
      setError('Could not send the email. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function goToResetPassword() {
    router.push({
      pathname: '/(auth)/reset-password',
      params: { email: email.trim() },
    });
  }

  return (
    <Screen>
      <Pressable onPress={goBack} hitSlop={12} style={styles.back}>
        <Ionicons name="chevron-back" size={26} color={colors.text} />
      </Pressable>

      {sent ? (
        <View style={styles.center}>
          <View style={styles.iconCircle}>
            <Ionicons name="mail-outline" size={36} color={colors.onAccent} />
          </View>
          <Text style={styles.title}>Check your email</Text>
          <Text style={styles.body}>
            If an account exists for {email.trim()}, we sent a 6-digit code to reset your password.
          </Text>

          <View style={styles.actions}>
            <Button
              label="Enter 6-digit code"
              onPress={goToResetPassword}
            />
            <Button
              label={secondsLeft > 0 ? `Resend code in ${secondsLeft}s` : 'Resend code'}
              variant="secondary"
              onPress={onSend}
              loading={loading}
              disabled={secondsLeft > 0}
            />
            <Button label="Back to sign in" variant="ghost" onPress={goBack} />
          </View>
        </View>
      ) : (
        <View style={styles.form}>
          <View style={styles.header}>
            <Text style={styles.title}>Forgot password?</Text>
            <Text style={styles.subtitle}>
              Enter your email and we&apos;ll send you a 6-digit code to reset your password.
            </Text>
          </View>

          <Field
            label="Email"
            placeholder="you@example.com"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              setError('');
            }}
            error={error}
            keyboardType="email-address"
            autoComplete="email"
            returnKeyType="send"
            onSubmitEditing={onSend}
          />

          <Button label="Send reset code" onPress={onSend} loading={loading} />

          <Pressable onPress={goToResetPassword} style={styles.alreadyWrap}>
            <Text style={styles.alreadyText}>
              Already have a 6-digit code? <Text style={styles.alreadyLink}>Enter it here</Text>
            </Text>
          </Pressable>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', paddingTop: spacing.sm },
  form: { gap: spacing.xl, paddingTop: spacing.xl },
  header: { gap: spacing.xs },
  title: { color: colors.text, fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  subtitle: { color: colors.muted, fontSize: fontSize.md },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: radius.lg,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    color: colors.muted,
    fontSize: fontSize.md,
    textAlign: 'center',
  },
  actions: { alignSelf: 'stretch', gap: spacing.sm, paddingTop: spacing.lg },
  alreadyWrap: { alignItems: 'center', marginTop: spacing.xs },
  alreadyText: { color: colors.muted, fontSize: fontSize.sm },
  alreadyLink: { color: colors.accent, fontWeight: fontWeight.semibold },
});
