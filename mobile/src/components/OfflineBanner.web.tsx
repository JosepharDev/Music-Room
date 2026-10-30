import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useOfflineStore } from '@/lib/offlineStore.web';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';

export function OfflineBanner() {
  const router = useRouter();
  const isOnline = useOfflineStore((s) => s.isOnline);
  const isSimulatedOffline = useOfflineStore((s) => s.isSimulatedOffline);
  const toggleSimulatedOffline = useOfflineStore((s) => s.toggleSimulatedOffline);
  const downloadedCount = useOfflineStore((s) => s.downloadedTracks.length);

  const isEffectiveOffline = !isOnline || isSimulatedOffline;

  if (!isEffectiveOffline) {
    return null;
  }

  return (
    <View style={styles.banner}>
      <View style={styles.left}>
        <View style={styles.iconCircle}>
          <Ionicons name="cloud-offline" size={16} color="#ffb020" />
        </View>
        <View style={styles.textContainer}>
          <Text style={styles.title}>Offline Mode Active</Text>
          <Text style={styles.subtitle}>
            {downloadedCount} saved {downloadedCount === 1 ? 'song' : 'songs'} ready to play
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable
          style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
          onPress={() => router.push('/offline' as any)}
        >
          <Text style={styles.btnText}>Downloads</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.toggleBtn, pressed && styles.pressed]}
          onPress={toggleSimulatedOffline}
        >
          <Ionicons name="refresh" size={14} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#1f1608',
    borderColor: 'rgba(255, 176, 32, 0.4)',
    borderBottomWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 999,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  iconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 176, 32, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textContainer: {
    flex: 1,
  },
  title: {
    color: '#ffb020',
    fontSize: fontSize.xs,
    fontWeight: fontWeight.bold,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 10,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  btn: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'rgba(255, 176, 32, 0.3)',
  },
  btnText: {
    color: colors.text,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },
  toggleBtn: {
    padding: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: 0.7,
  },
});
