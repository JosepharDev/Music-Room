import { useState, useEffect } from 'react';
import {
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
import { isValidEmail, isValidUsername, MIN_PASSWORD } from '@/utils/validation';
import { colors, fontSize, fontWeight, spacing } from '@/constants/theme';
import { useSafeBack } from '@/hooks/useSafeBack';
import { register } from '@/api/auth';
import { SocialButton } from '@/components/SocialButton';
import {
  signInWithFacebook,
  signInWithGoogle,
  signInWith42,
  checkWebOAuthRedirect,
} from '@/lib/socialAuth';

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
    errors.username = '3-20 characters (letters, numbers, underscores only)';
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

export default function SignUp() {
  const goBack = useSafeBack();
  const signIn = useAuth((s) => s.signIn);
  const router = useRouter();

  const [form, setForm] = useState<Form>({
    username: '',
    email: '',
    password: '',
    confirm: '',
  });
  const [errors, setErrors] = useState<Errors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);

  function update(field: keyof Form, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  }
  useEffect(() => {
    checkWebOAuthRedirect()
      .then((authData) => {
        if (authData) signIn(authData);
      })
      .catch((err) => {
        setSubmitError(err instanceof Error ? err.message : 'Signup failed');
      });
  }, [signIn]);

  async function handleSocialLogin(provider: 'google' | 'facebook' | 'fortytwo') {
    setLoading(true);
    setSubmitError('');

    try {
      let authData;
      if (provider === 'facebook') {
        authData = await signInWithFacebook('sign-up');
      } else if (provider === 'google') {
        authData = await signInWithGoogle('sign-up');
      } else {
        authData = await signInWith42('sign-up');
      }
      await signIn(authData);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Social login failed');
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
      confirmPassword: clean.confirm
    })
      router.push({
        pathname: '/(auth)/verify-email',
        params: {email: clean.email}
,      });
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  const eyeButton = (
    <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={12}>
      <Ionicons
        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
        size={22}
        color={colors.muted}
      />
    </Pressable>
  );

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
            <Text style={styles.title}>Create account</Text>
            <Text style={styles.subtitle}>Start a room and invite your friends</Text>
          </View>

          <View style={styles.form}>
            <Field
              label="Username"
              placeholder="e.g. youssef_81"
              value={form.username}
              onChangeText={(t) => update('username', t)}
              error={errors.username}
              autoCapitalize="words"
              autoComplete="name"
            />
            <Field
              label="Email"
              placeholder="you@example.com"
              value={form.email}
              onChangeText={(t) => update('email', t)}
              error={errors.email}
              keyboardType="email-address"
              autoComplete="email"
            />
            <Field
              label="Password"
              placeholder="••••••••"
              value={form.password}
              onChangeText={(t) => update('password', t)}
              error={errors.password}
              secureTextEntry={!showPassword}
              autoComplete="new-password"
              right={eyeButton}
            />
            <Field
              label="Confirm password"
              placeholder="••••••••"
              value={form.confirm}
              onChangeText={(t) => update('confirm', t)}
              error={errors.confirm}
              secureTextEntry={!showPassword}
              autoComplete="new-password"
              returnKeyType="go"
              onSubmitEditing={onSubmit}
            />

            <Text style={styles.hint}>
              At least {MIN_PASSWORD} characters, with a number.
            </Text>

            {submitError ? <Text style={styles.submitError}>{submitError}</Text> : null}

            <Button label="Create account" onPress={onSubmit} loading={loading} />
          </View>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>OR</Text>
            <View style={styles.dividerLine}/>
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
            <Text style={styles.footerText}>Already have an account? </Text>
            <Link href="/(auth)/sign-in" replace style={styles.link}>
              Sign in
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
  hint: { color: colors.muted, fontSize: fontSize.xs },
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