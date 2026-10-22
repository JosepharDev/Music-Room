import { useState } from 'react';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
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

import { resendVerificationCode, verifyEmail } from '@/api/auth';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';

export default function VerifyEmailWeb() {
  const { width } = useWindowDimensions();
  const compact = width < 900;
  const narrow = width < 560;
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const email = typeof params.email === 'string' ? params.email : '';

  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  function updateCode(value: string) {
    setCode(value.replace(/\D/g, '').slice(0, 6));
    setError('');
    setMessage('');
  }

  async function onVerify() {
    if (!email) {
      setError('We could not find the email address for this verification. Please create your account again.');
      return;
    }
    if (code.length !== 6) {
      setError('Enter the 6-digit code from your email.');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');
    try {
      await verifyEmail(email, code);
      router.replace('/(auth)/email-verified');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'We could not verify that code. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function onResend() {
    if (!email) {
      setError('We could not find the email address for this verification. Please create your account again.');
      return;
    }

    setResending(true);
    setError('');
    setMessage('');
    try {
      await resendVerificationCode(email);
      setMessage('A new code is on its way. Check your inbox.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'We could not resend the code. Please try again.');
    } finally {
      setResending(false);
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
          <Link href="/(auth)/sign-up" asChild>
            <Pressable accessibilityRole="link" style={styles.backLink}>
              <Ionicons name="arrow-back" size={17} color={colors.muted} />
              <Text style={styles.backText}>Back to sign up</Text>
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
              <Text style={styles.eyebrowText}>ONE LAST STEP</Text>
            </View>
            <Text style={[styles.title, narrow && styles.titleNarrow]}>
              Check your{ '\n' }
              inbox.
            </Text>
            <Text style={styles.introText}>
              Confirm your email address and you’ll be ready to sign in and join your friends.
            </Text>
            <View style={styles.note}>
              <Ionicons name="mail-open-outline" size={20} color={colors.accent} />
              <Text style={styles.noteText}>
                The code is valid for a limited time. If it expires, you can request another one here.
              </Text>
            </View>
          </View>

          <View style={[styles.card, compact && styles.cardCompact]}>
            <View style={styles.iconCircle}>
              <Ionicons name="mail-outline" size={26} color={colors.onAccent} />
            </View>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Verify your email</Text>
              <Text style={styles.cardSubtitle}>
                Enter the 6-digit code we sent to
              </Text>
              {email ? (
                <Text accessibilityLabel={`Verification email: ${email}`} style={styles.email}>
                  {email}
                </Text>
              ) : (
                <Text style={styles.missingEmail}>
                  We couldn’t find an email address for this verification.
                </Text>
              )}
            </View>

            <View style={styles.form}>
              <View style={styles.field}>
                <Text style={styles.label}>6-digit code</Text>
                <View style={[styles.inputShell, error && styles.inputShellError]}>
                  <TextInput
                    accessibilityLabel="6-digit verification code"
                    value={code}
                    onChangeText={updateCode}
                    placeholder="000000"
                    placeholderTextColor="#777165"
                    keyboardType="number-pad"
                    autoComplete="one-time-code"
                    maxLength={6}
                    returnKeyType="go"
                    onSubmitEditing={onVerify}
                    editable={!loading && Boolean(email)}
                    style={styles.input}
                  />
                </View>
              </View>

              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              {message ? (
                <Text accessibilityLiveRegion="polite" style={styles.success}>
                  {message}
                </Text>
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={onVerify}
                disabled={loading || !email}
                style={({ pressed }) => [
                  styles.submitButton,
                  pressed && !loading && styles.pressed,
                  (loading || !email) && styles.disabled,
                ]}
              >
                {loading ? (
                  <ActivityIndicator color={colors.onAccent} />
                ) : (
                  <>
                    <Text style={styles.submitButtonText}>Verify email</Text>
                    <Ionicons name="arrow-forward" size={17} color={colors.onAccent} />
                  </>
                )}
              </Pressable>
            </View>

            <View style={styles.resendRow}>
              <Text style={styles.resendText}>Didn’t get the email? </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => void onResend()}
                disabled={resending || loading || !email}
              >
                <Text style={[styles.resendLink, (resending || !email) && styles.resendDisabled]}>
                  {resending ? 'Sending…' : 'Resend code'}
                </Text>
              </Pressable>
            </View>

            <Link href="/(auth)/sign-up" replace asChild>
              <Pressable accessibilityRole="link" style={styles.changeEmail}>
                <Text style={styles.changeEmailText}>Use a different email</Text>
              </Pressable>
            </Link>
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
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 56,
    paddingVertical: 40,
  },
  mainCompact: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 28,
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
  note: {
    maxWidth: 430,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginTop: 28,
    padding: 16,
    borderWidth: 1,
    borderColor: '#302E28',
    borderRadius: radius.md,
    backgroundColor: '#171613',
  },
  noteText: {
    flex: 1,
    color: colors.muted,
    fontSize: fontSize.sm,
    lineHeight: 21,
  },
  card: {
    width: 500,
    padding: 28,
    alignItems: 'stretch',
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
    padding: 24,
  },
  iconCircle: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 27,
    backgroundColor: colors.accent,
    marginBottom: 18,
  },
  cardHeader: {
    gap: 5,
    marginBottom: 22,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 24,
    fontWeight: fontWeight.bold,
    letterSpacing: -0.5,
  },
  cardSubtitle: {
    color: colors.muted,
    fontSize: fontSize.sm,
  },
  email: {
    color: '#E9E3D7',
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
  },
  missingEmail: {
    color: colors.danger,
    fontSize: fontSize.sm,
    lineHeight: 21,
  },
  form: {
    gap: 14,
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
    minHeight: 58,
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
    height: 56,
    paddingHorizontal: 16,
    color: colors.text,
    fontSize: 22,
    fontWeight: fontWeight.semibold,
    letterSpacing: 8,
    textAlign: 'center',
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    lineHeight: 20,
  },
  success: {
    color: colors.success,
    fontSize: fontSize.sm,
    lineHeight: 20,
  },
  submitButton: {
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
    flexWrap: 'wrap',
    gap: 3,
    marginTop: 20,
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
  resendDisabled: {
    opacity: 0.55,
  },
  changeEmail: {
    alignSelf: 'center',
    marginTop: 16,
  },
  changeEmailText: {
    color: colors.muted,
    fontSize: fontSize.sm,
  },
});
