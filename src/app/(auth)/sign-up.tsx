import { useState } from 'react';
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
import { isValidEmail, MIN_PASSWORD } from '@/utils/validation';
import { colors, fontSize, fontWeight, spacing } from '@/constants/theme';
import { useSafeBack } from '@/hooks/useSafeBack';
import {register} from '@/api/auth';
// ---------- types and helpers ----------

type Form = {
  displayName: string;
  email: string;
  password: string;
  confirm: string;
};

// "an object that can have an error message for any field of Form"
type Errors = Partial<Record<keyof Form, string>>;

function validate(form: Form): Errors {
  const errors: Errors = {};

  if (form.displayName.trim().length < 2) {
    errors.displayName = 'Enter at least 2 characters';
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


// ---------- screen ----------

export default function SignUp() {
  const goBack = useSafeBack();
  const signIn = useAuth((s) => s.signIn);

  const [form, setForm] = useState<Form>({
    displayName: '',
    email: '',
    password: '',
    confirm: '',
  });
  const [errors, setErrors] = useState<Errors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);

  // One function updates any field and clears that field's error
  function update(field: keyof Form, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  async function onSubmit() {
    const clean: Form = {
      ...form,
      displayName: form.displayName.trim(),
      email: form.email.trim(),
    };
    const found = validate(clean);
    setErrors(found);
    setSubmitError('');
    if (Object.keys(found).length > 0) return;

    setLoading(true);
    try {
      const session = await register({
      displayName: clean.displayName,
      email: clean.email,
      password: clean.password,
    })
      await signIn(session); // the auth gate moves us to the tabs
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
              label="Display name"
              placeholder="How friends will see you"
              value={form.displayName}
              onChangeText={(t) => update('displayName', t)}
              error={errors.displayName}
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
});