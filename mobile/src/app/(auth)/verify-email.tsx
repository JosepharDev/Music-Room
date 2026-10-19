import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import * as Linking from 'expo-linking';
import {Screen} from '@/components/Screen';
import {Button} from '@/components/Button';
import {colors, fontSize, fontWeight, spacing} from '@/constants/theme';
import { useState } from "react";
import { Field } from "@/components";
import { verifyEmail, resendVerificationCode } from "@/api/auth";


export default function VerifyEmail() {
  const router = useRouter();
  const {email} = useLocalSearchParams<{email?: string}>();

  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  function useDifferentEmail() {
    router.replace('/(auth)/sign-up');
  }
  async function onVerify(){
    if (!email) return;
    if (code.trim().length !== 6){
      setError('Enter the 6-digit code');
      return;
    }
    setLoading(true);
    setError('');

    try {
      await verifyEmail(email, code.trim());
      router.replace('/(auth)/email-verified');
    }catch (e){
      setError(e instanceof Error ? e.message: 'Invalid code');
    }finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
          <View style={styles.spacer} />
          <View style={styles.iconCircle}>
            <Text style={styles.icon}>✉️</Text>
          </View>

          <Text style={styles.title}>Check your inbox</Text>
          <Text style={styles.body}>
            We sent a confirmation 6-digit code to your email,{'\n'}
            Enter the code to activate your account.
          </Text>
          <Field
            label="Verification Code"
            placeholder="6-digit code"
            value={code}
            onChangeText={(t) => {setCode(t); setError('');}}
            keyboardType="number-pad"
            maxLength={6}
            error={error}/>
            <Button label="Verify Email" onPress={onVerify} loading={loading}/>
          <Pressable style={styles.outline} onPress={useDifferentEmail}>
            <Text style={styles.outlineText}>Use a different email</Text>
          </Pressable>
        </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.lg,
  },
  spacer: {
    flex:1
  },
  iconCircle : {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 44
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
    textAlign: 'center'
  },
  body: {
    color: colors.muted,
    fontSize: fontSize.sm,
    textAlign: 'center',
    lineHeight: 22,
  },
  outline: {
    height: 52,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'stretch',
  },
  outlineText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
  },
});