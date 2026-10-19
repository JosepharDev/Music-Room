import { useState } from "react";
import {View, Text, StyleSheet, Pressable, ScrollView, KeyboardAvoidingView} from 'react-native';
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Button, Screen, Field } from "@/components";
import { colors, spacing, fontWeight, fontSize } from "@/constants/theme";
import { useSafeBack } from "@/hooks/useSafeBack";
import { resetPassword } from "@/api/auth";

export default function ResetPassword(){
    const router = useRouter();
    const goBack = useSafeBack('/(auth)/sign-in');
    const params = useLocalSearchParams<{token?: string}>();
    const [token, setToken] = useState(params.token ?? '');

    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [errors, setErrors] = useState<{token?: string; password?: string; confirmPassword?: string}>({});
    const [submitError, setSubmitError] = useState('');
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);

    function validate() {
        const errs: Record<string, string> = {};
        if (!token.trim()) errs.token = 'Token or reset code is required';
        if (password.length < 6) errs.password = 'Password must be at least 6 characters';
        if (password !== confirmPassword) errs.confirmPassword = 'Passwords do not match';
        return errs;
    }

    async function onSubmit() {
        const errs = validate();
        setErrors(errs);
        setSubmitError('');
        if (Object.keys(errs).length > 0) return;

        setLoading(true);
        try {
            await resetPassword(token.trim(), password);
            setSuccess(true);
        } catch (e) {
            setSubmitError(e instanceof Error ? e.message : 'Reset failed');
        } finally {
            setLoading(false);
        }
    }

    return (
        <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={{ paddingBottom: spacing.xl }}>
          <Pressable onPress={goBack} style={{ alignSelf: 'flex-start', paddingTop: spacing.sm }}>
            <Ionicons name="chevron-back" size={26} color={colors.text} />
          </Pressable>
          {success ? (
            <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.xxl }}>
              <Text style={{ color: colors.text, fontSize: fontSize.xl, fontWeight: fontWeight.bold }}>
                Password Updated
              </Text>
              <Text style={{ color: colors.muted, textAlign: 'center' }}>
                You can now sign in with your new password.
              </Text>
              <Button label="Sign in" onPress={() => router.replace('/(auth)/sign-in')} />
            </View>
          ) : (
            <View style={{ gap: spacing.lg, paddingTop: spacing.xl }}>
              <Text style={{ color: colors.text, fontSize: fontSize.xl, fontWeight: fontWeight.bold }}>
                Reset password
              </Text>
              {submitError ? (
                <Text style={{ color: '#f87171', fontSize: fontSize.sm }}>{submitError}</Text>
              ) : null}
              {!params.token ? (
                <Field
                  label="Reset Token / Code"
                  placeholder="Paste token from email"
                  value={token}
                  onChangeText={setToken}
                  error={errors.token}
                  autoCapitalize="none"
                />
              ) : null}
              <Field
                label="New Password"
                placeholder="At least 8 characters"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                error={errors.password}
              />
              <Field
                label="Confirm Password"
                placeholder="Re-enter password"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showPassword}
                error={errors.confirmPassword}
              />
              <Button label="Change password" onPress={onSubmit} loading={loading} />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}