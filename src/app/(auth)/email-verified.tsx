import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Button } from '@/components';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';

export default function EmailVerified() {
  const router = useRouter();

  return (
    <Screen>
      <View style={styles.container}>
        <View style={styles.iconCircle}>
          <Ionicons name="checkmark-circle-outline" size={54} color={colors.onAccent} />
        </View>

        <Text style={styles.title}>Email Verified</Text>
        <Text style={styles.body}>
          Your account is active. You can now sign in to start creating rooms, voting on tracks, and building playlists.
        </Text>

        <View style={styles.action}>
          <Button
            label="Sign in"
            onPress={() => router.replace('/(auth)/sign-in')}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    gap: spacing.lg,
  },
  iconCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: fontWeight.bold,
    textAlign: 'center',
  },
  body: {
    color: colors.muted,
    fontSize: fontSize.md,
    textAlign: 'center',
    lineHeight: 24,
    maxWidth: 320,
  },
  action: {
    alignSelf: 'stretch',
    paddingTop: spacing.lg,
  },
});
