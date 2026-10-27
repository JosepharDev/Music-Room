import React, { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { MiniPlayer } from '@/components/MiniPlayer';
import { useSafeBack } from '@/hooks/useSafeBack';
import { useOfflineStore, DownloadedTrack } from '@/lib/offlineStore';
import { useAudioPlayer } from '@/lib/audioPlayer';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';

export default function OfflineScreen() {
  const router = useRouter();
  const goBack = useSafeBack();

  const isOnline = useOfflineStore((s) => s.isOnline);
  const isSimulatedOffline = useOfflineStore((s) => s.isSimulatedOffline);
  const toggleSimulatedOffline = useOfflineStore((s) => s.toggleSimulatedOffline);
  const downloadedTracks = useOfflineStore((s) => s.downloadedTracks);
  const deleteDownload = useOfflineStore((s) => s.deleteDownload);
  const playDownloadedTrack = useOfflineStore((s) => s.playDownloadedTrack);
  const syncDownloads = useOfflineStore((s) => s.syncDownloads);
  const lastSyncAt = useOfflineStore((s) => s.lastSyncAt);

  const currentTrack = useAudioPlayer((s) => s.currentTrack);
  const isPlaying = useAudioPlayer((s) => s.isPlaying);

  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const isEffectiveOffline = !isOnline || isSimulatedOffline;

  const totalSizeMb = downloadedTracks
    .reduce((acc, t) => acc + (t.fileSizeMb || 3.5), 0)
    .toFixed(1);

  async function handleSync() {
    setSyncing(true);
    setSyncNotice(null);
    try {
      const res = await syncDownloads();
      setSyncNotice(`Synced: ${res.updated} verified, ${res.obsolete} obsolete.`);
    } catch {
      setSyncNotice('Unable to sync while offline.');
    } finally {
      setSyncing(false);
    }
  }

  function formatDuration(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  return (
    <Screen>
      <View style={styles.header}>
        <Pressable onPress={goBack} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Offline Music</Text>
        <Pressable
          onPress={toggleSimulatedOffline}
          style={[styles.simBadge, isSimulatedOffline && styles.simBadgeActive]}
        >
          <Text style={[styles.simBadgeText, isSimulatedOffline && styles.simBadgeTextActive]}>
            {isSimulatedOffline ? 'Offline' : 'Online'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.statusCard}>
        <View style={styles.statusRow}>
          <View style={styles.statusLead}>
            <View
              style={[
                styles.statusDot,
                isEffectiveOffline ? styles.statusDotOffline : styles.statusDotOnline,
              ]}
            />
            <Text style={styles.statusLabel}>
              {isEffectiveOffline ? 'Offline Mode (Local Playback)' : 'Connected to Network'}
            </Text>
          </View>

          <Pressable
            onPress={handleSync}
            disabled={syncing || isEffectiveOffline}
            style={({ pressed }) => [
              styles.syncBtn,
              (syncing || isEffectiveOffline) && styles.syncBtnDisabled,
              pressed && styles.pressed,
            ]}
          >
            {syncing ? (
              <ActivityIndicator size="small" color={colors.text} />
            ) : (
              <>
                <Ionicons name="sync" size={14} color={colors.text} />
                <Text style={styles.syncBtnText}>Sync</Text>
              </>
            )}
          </Pressable>
        </View>

        <View style={styles.storageRow}>
          <Text style={styles.storageText}>
            {downloadedTracks.length} tracks • {totalSizeMb} MB cached
          </Text>
          {lastSyncAt ? (
            <Text style={styles.lastSyncText}>
              Last sync: {new Date(lastSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </Text>
          ) : null}
        </View>

        {syncNotice ? (
          <Text style={styles.syncNotice}>{syncNotice}</Text>
        ) : null}
      </View>

      {downloadedTracks.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconBox}>
            <Ionicons name="download-outline" size={40} color={colors.muted} />
          </View>
          <Text style={styles.emptyTitle}>No downloaded tracks</Text>
          <Text style={styles.emptySubtitle}>
            Save songs while online to enjoy uninterrupted playback when you have no connection.
          </Text>
          <Pressable
            style={styles.browseBtn}
            onPress={() => router.push('/(tabs)')}
          >
            <Text style={styles.browseBtnText}>Explore Music</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={downloadedTracks}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const isThisPlaying = currentTrack?.id === item.id && isPlaying;

            return (
              <View style={styles.trackCard}>
                <Pressable
                  style={styles.trackLeft}
                  onPress={() => playDownloadedTrack(item)}
                >
                  <View style={styles.artworkWrap}>
                    {item.artworkUrl ? (
                      <Image source={{ uri: item.artworkUrl }} style={styles.artwork} />
                    ) : (
                      <View style={styles.artworkFallback}>
                        <Ionicons name="musical-notes" size={20} color={colors.accent} />
                      </View>
                    )}
                    <View style={styles.playOverlay}>
                      <Ionicons
                        name={isThisPlaying ? 'pause' : 'play'}
                        size={16}
                        color={colors.onAccent}
                      />
                    </View>
                  </View>

                  <View style={styles.trackMeta}>
                    <Text
                      style={[styles.trackTitle, isThisPlaying && styles.trackTitlePlaying]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    <Text style={styles.trackArtist} numberOfLines={1}>
                      {item.artist} • {formatDuration(item.duration)}
                    </Text>
                    <View style={styles.offlineBadge}>
                      <Ionicons name="checkmark-circle" size={12} color={colors.success} />
                      <Text style={styles.offlineBadgeText}>
                        Downloaded {item.fileSizeMb ? `(${item.fileSizeMb}MB)` : ''}
                      </Text>
                    </View>
                  </View>
                </Pressable>

                <View style={styles.trackActions}>
                  <Pressable
                    hitSlop={8}
                    style={styles.deleteBtn}
                    onPress={() => deleteDownload(item.id)}
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.danger} />
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}

      <MiniPlayer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
  },
  backBtn: {
    padding: spacing.xs,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
  },
  simBadge: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  simBadgeActive: {
    backgroundColor: 'rgba(255, 176, 32, 0.2)',
    borderColor: '#ffb020',
  },
  simBadgeText: {
    color: colors.muted,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },
  simBadgeTextActive: {
    color: '#ffb020',
  },
  statusCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.surface2,
    padding: spacing.md,
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusLead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusDotOnline: {
    backgroundColor: colors.success,
  },
  statusDotOffline: {
    backgroundColor: '#ffb020',
  },
  statusLabel: {
    color: colors.text,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
  },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface2,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.sm,
  },
  syncBtnDisabled: {
    opacity: 0.4,
  },
  syncBtnText: {
    color: colors.text,
    fontSize: fontSize.xs,
  },
  storageRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  storageText: {
    color: colors.muted,
    fontSize: fontSize.xs,
  },
  lastSyncText: {
    color: colors.muted,
    fontSize: 10,
  },
  syncNotice: {
    color: colors.accent,
    fontSize: fontSize.xs,
    marginTop: 4,
  },
  list: {
    paddingBottom: 90,
    gap: spacing.sm,
  },
  trackCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.surface2,
    padding: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  trackLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  artworkWrap: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    overflow: 'hidden',
    position: 'relative',
  },
  artwork: {
    width: '100%',
    height: '100%',
  },
  artworkFallback: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playOverlay: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(0,0,0,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackMeta: {
    flex: 1,
    gap: 2,
  },
  trackTitle: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
  },
  trackTitlePlaying: {
    color: colors.accent,
  },
  trackArtist: {
    color: colors.muted,
    fontSize: fontSize.xs,
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  offlineBadgeText: {
    color: colors.success,
    fontSize: 10,
    fontWeight: fontWeight.medium,
  },
  trackActions: {
    paddingLeft: spacing.sm,
  },
  deleteBtn: {
    padding: spacing.xs,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
    marginTop: 60,
  },
  emptyIconBox: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
  },
  emptySubtitle: {
    color: colors.muted,
    fontSize: fontSize.sm,
    textAlign: 'center',
    lineHeight: 20,
  },
  browseBtn: {
    marginTop: spacing.md,
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  browseBtnText: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
  },
  pressed: {
    opacity: 0.7,
  },
});
