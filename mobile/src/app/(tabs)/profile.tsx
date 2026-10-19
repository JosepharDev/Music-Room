import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/store/auth';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/Button';
import { colors, fontSize, fontWeight, spacing } from '@/constants/theme';

const PREFERENCES = ['Electronic', 'Jazz', 'Hip-hop'];

export default function ProfileScreen() {
  const user  = useAuth((s) => s.user);
  const signOut = useAuth((s) => s.signOut);
  const initial = (user?.displayName ?? user?.email ?? 'A')[0].toUpperCase();
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Avatar + name ──────────────────────────────────── */}
        <View style={styles.avatarSection}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <Text style={styles.name}>{user?.displayName ?? 'You'}</Text>
          <Text style={styles.email}>{user?.email}</Text>
        </View>
        {/* ── Music preferences ───────────────────────────────── */}
        <Text style={styles.sectionTitle}>Music preferences</Text>
        <View style={styles.tags}>
          {PREFERENCES.map((p) => (
            <View key={p} style={styles.tag}>
              <Text style={styles.tagText}>{p}</Text>
            </View>
          ))}
        </View>
        {/* ── Sign out ─────────────────────────────────────────── */}
        <View style={styles.signOutWrap}>
          {/* variant="ghost" = transparent background, accent text */}
          <Button label="Sign out" onPress={signOut} variant="ghost" />
        </View>
      </ScrollView>
    </Screen>
  );
}
const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: spacing.xl, gap: spacing.xl },
  avatarSection: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.lg },
  avatar: {
    width: 96, height: 96, borderRadius: 48,
    backgroundColor: colors.surface2,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: colors.text, fontSize: 40, fontWeight: fontWeight.bold },
  name: { color: colors.text, fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  email: { color: colors.muted, fontSize: fontSize.sm },
  sectionTitle: { color: colors.text, fontSize: fontSize.md, fontWeight: fontWeight.bold },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tag: {
    backgroundColor: colors.text,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  tagText: { color: colors.bg, fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
  signOutWrap: { marginTop: 'auto' },
});