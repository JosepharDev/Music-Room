// src/app/(auth)/welcome.tsx
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/Button';
import { ListRow } from '@/components/ListRow';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';

const FEATURES = [
  {
    icon: 'thumbs-up-outline',
    title: 'Vote for the next track',
    subtitle: 'Everyone in the room decides what plays',
  },
  {
    icon: 'swap-horizontal-outline',
    title: 'Share the controls',
    subtitle: 'Hand the music control to a friend',
  },
  {
    icon: 'list-outline',
    title: 'Build playlists together',
    subtitle: 'Edit the same playlist in real time',
  },
] as const;

export default function Welcome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <Screen>
      <View style={styles.hero}>
        <View style={styles.logo}>
          <Ionicons name="musical-notes" size={40} color={colors.onAccent} />
        </View>
        <Text style={styles.title}>Music Room</Text>
        <Text style={styles.tagline}>Listen together. Decide together.</Text>
      </View>

      <View style={styles.features}>
        {FEATURES.map((f) => (
          <ListRow key={f.title} icon={f.icon} title={f.title} subtitle={f.subtitle} />
        ))}
      </View>

      <View style={[styles.actions, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Button label="Create account" onPress={() => router.push('/(auth)/sign-up')} />
        <Button
          label="Sign in"
          variant="secondary"
          onPress={() => router.push('/(auth)/sign-in')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    flex: 1,                    // takes all the free vertical space
    alignItems: 'center',       // centers children horizontally
    justifyContent: 'center',   // centers children vertically
    gap: spacing.md,
  },
  logo: {
    width: 80,
    height: 80,
    borderRadius: radius.lg,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: fontWeight.bold,
  },
  tagline: {
    color: colors.muted,
    fontSize: fontSize.md,
  },
  features: {
    gap: spacing.sm,
  },
  actions: {
    gap: spacing.md,
    paddingTop: spacing.xl,
  },
});