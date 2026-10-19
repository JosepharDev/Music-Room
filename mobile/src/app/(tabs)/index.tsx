import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/Button';
import { useAuth } from '@/store/auth';
import { colors, fontSize, fontWeight, spacing } from '@/constants/theme';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeScreen() {
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const token = useAuth((s) => s.token);
  const signOut = useAuth((s) => s.signOut);

  const initial = (user?.displayName ?? user?.email ?? 'A')[0].toUpperCase();

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ──────────────────────────────────────────── */}
        <View style={styles.header}>
          <View>
            <Text style={styles.hi}>👋 Hi there,</Text>
            <Text style={styles.greet}>{greeting()}</Text>
          </View>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
        </View>

        {/* ── Auth Status Card ─────────────────────────────────── */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>🔐 Auth Session Status</Text>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>User ID:</Text>
            <Text style={styles.infoValue} numberOfLines={1}>{user?.id ?? 'N/A'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Email:</Text>
            <Text style={styles.infoValue}>{user?.email ?? 'N/A'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Name:</Text>
            <Text style={styles.infoValue}>{user?.displayName ?? 'Not set'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Token:</Text>
            <Text style={styles.tokenBadge}>
              {token ? 'Active (Valid Session)' : 'None'}
            </Text>
          </View>
        </View>

        {/* ── Navigation / Test Actions ───────────────────────── */}
        <View style={styles.actions}>
          <Button
            label="View Profile Tab"
            onPress={() => router.push('/(tabs)/profile')}
            variant="secondary"
          />
          <Button
            label="Sign Out"
            onPress={signOut}
            variant="ghost"
          />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: spacing.xl, gap: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hi: { color: colors.muted, fontSize: fontSize.sm },
  greet: { color: colors.text, fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  avatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.surface2,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: colors.accent, fontSize: fontSize.md, fontWeight: fontWeight.bold },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.lg,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  cardTitle: { color: colors.text, fontSize: fontSize.md, fontWeight: fontWeight.bold },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  infoLabel: { color: colors.muted, fontSize: fontSize.sm },
  infoValue: { color: colors.text, fontSize: fontSize.sm, fontWeight: fontWeight.semibold, maxWidth: '65%' },
  tokenBadge: {
    color: colors.success ?? colors.accent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.bold,
  },
  actions: { marginTop: spacing.md, gap: spacing.sm },
});