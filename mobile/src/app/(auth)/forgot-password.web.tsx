import { useState } from 'react';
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

import { requestPasswordReset } from '@/api/auth';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import { isValidEmail } from '@/utils/validation';

export default function ForgotPasswordWeb() {
  const { width } = useWindowDimensions();
  const narrow = width < 560;
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSend() {
    const cleanEmail = email.trim();
    if (!isValidEmail(cleanEmail)) {
      setError('Enter a valid email address');
      return;
    }

    setError('');
    setLoading(true);
    try {
      await requestPasswordReset(cleanEmail);
      router.push({ pathname: '/(auth)/reset-password', params: { email: cleanEmail } });
    } catch {
      setError('Could not send the email. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function goToResetPassword() {
    router.push({ pathname: '/(auth)/reset-password', params: { email: email.trim() } });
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
          <Link href="/(auth)/sign-in" asChild>
            <Pressable accessibilityRole="link" style={styles.backLink}>
              <Ionicons name="arrow-back" size={17} color={colors.muted} />
              <Text style={styles.backText}>Back to sign in</Text>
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
          <View style={[styles.card, narrow && styles.cardCompact]}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Forgot password?</Text>
              <Text style={styles.cardSubtitle}>
                Enter your email and we&apos;ll send you a 6-digit code to reset your password.
              </Text>
            </View>

            <View style={styles.form}>
              <View style={styles.field}>
                <Text style={styles.label}>Email</Text>
                <View style={[styles.inputShell, error && styles.inputShellError]}>
                  <TextInput
                    accessibilityLabel="Email"
                    value={email}
                    onChangeText={(value) => {
                      setEmail(value);
                      setError('');
                    }}
                    placeholder="you@example.com"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    keyboardType="email-address"
                    returnKeyType="send"
                    onSubmitEditing={() => void onSend()}
                    editable={!loading}
                    style={styles.input}
                  />
                </View>
              </View>

              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={() => void onSend()}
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
                    <Text style={styles.submitButtonText}>Send reset code</Text>
                    <Ionicons name="arrow-forward" size={17} color={colors.onAccent} />
                  </>
                )}
              </Pressable>
            </View>

            <View style={styles.footer}>
              <Text style={styles.footerText}>Already have a 6-digit code? </Text>
              <Pressable accessibilityRole="link" onPress={goToResetPassword}>
                <Text style={styles.footerLink}>Enter it here</Text>
              </Pressable>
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
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  card: {
    width: '100%',
    maxWidth: 500,
    paddingHorizontal: 36,
    paddingVertical: 34,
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
    paddingHorizontal: 24,
    paddingVertical: 28,
  },
  cardHeader: {
    gap: spacing.xs,
    marginBottom: spacing.xl,
  },
  cardTitle: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
  },
  cardSubtitle: {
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
    minHeight: 54,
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
    height: 52,
    paddingHorizontal: 16,
    color: colors.text,
    fontSize: fontSize.sm,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    lineHeight: 20,
  },
  submitButton: {
    minHeight: 52,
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
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 2,
    marginTop: spacing.xl,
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
