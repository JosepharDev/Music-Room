import { useState } from 'react';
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
import {login} from '@/api/auth';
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

  async function handleSocialLogin(provider: 'google' | 'facebook') {
    setLoading(true);
    setSubmitError('');

    try {
      const redirectUrl = Linking.createURL('/auth/callback');

      const authUrl = `${API_URL}/auth/${provider}?redirect_uri=${encodeURIComponent(redirectUrl)}`;

      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);

      if (result.type === 'success' && result.url) {
        const parsed = Linking.parse(result.url);
        const token = parsed.queryParams?.token as string | undefined;

        if (!token) {
          throw new Error('Authentication finished but no token was received.');
        }

        let user;
        if (parsed.queryParams?.user) {
          try {
            user = JSON.parse(decodeURIComponent(parsed.queryParams.user as string));
          } catch {
            user = { id: 'social_user', email: '', username: `${provider}_user` };
          }
        } else {
          user = {
            id: (parsed.queryParams?.id as string) ?? 'social_user',
            email: (parsed.queryParams?.email as string) ?? '',
            username: (parsed.queryParams?.username as string) ?? `${provider}_user`,
            displayName: (parsed.queryParams?.displayName as string) ?? undefined,
          };
        }

        await signIn({ token, user });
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

            <Link href="/(auth)/forgot-password" style={styles.forgot}>
              Forgot password?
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
            <Text style={styles.footerText}>Don't have an account? </Text>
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