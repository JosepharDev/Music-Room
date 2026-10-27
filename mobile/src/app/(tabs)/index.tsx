import React, { useEffect, useState, useCallback } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Screen } from '@/components/Screen';
import { Avatar } from '@/components/Avatar';
import { MiniPlayer } from '@/components/MiniPlayer';
import { OfflineBanner } from '@/components/OfflineBanner';
import { useAuth } from '@/store/auth';
import { useAudioPlayer } from '@/lib/audioPlayer';
import { useOfflineStore } from '@/lib/offlineStore';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import { getRooms, type MusicEvent } from '@/api/events';
import { getPlaylists, type Playlist } from '@/api/playlists';
import { getTrendingAudiusTracks, type AudiusTrack } from '@/lib/audius';

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function formatDuration(seconds: number): string {
  if (!seconds || isNaN(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

const PLAYLIST_GRADIENTS: [string, string][] = [
  ['#8b5cf6', '#ec4899'],
  ['#3b82f6', '#10b981'],
  ['#ffb020', '#f43f5e'],
  ['#06b6d4', '#3b82f6'],
  ['#f97316', '#eab308'],
];

function getPlaylistGradient(id: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash << 5) - hash + id.charCodeAt(i);
  }
  return PLAYLIST_GRADIENTS[Math.abs(hash) % PLAYLIST_GRADIENTS.length];
}

export default function HomeScreen() {
  const router = useRouter();
  const user = useAuth((s) => s.user);

  const isDownloaded = useOfflineStore((s) => s.isDownloaded);
  const downloadingMap = useOfflineStore((s) => s.downloadingMap);
  const downloadTrack = useOfflineStore((s) => s.downloadTrack);

  const [rooms, setRooms] = useState<MusicEvent[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [trendingTracks, setTrendingTracks] = useState<AudiusTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const { currentTrack, isPlaying, playTrack } = useAudioPlayer();

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const [roomsData, playlistsData, trendingData] = await Promise.all([
        getRooms(10).catch(() => []),
        getPlaylists(10).catch(() => []),
        getTrendingAudiusTracks(12).catch(() => []),
      ]);

      setRooms(roomsData);
      setPlaylists(playlistsData);
      setTrendingTracks(trendingData);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeRooms = rooms.filter((r) => r.status === 'OPEN');
  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Music Lover';

  return (
    <Screen>
      <OfflineBanner />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData(true)}
            tintColor={colors.accent}
          />
        }
      >
        <View style={styles.header}>
          <View style={styles.headerTextCol}>
            <Text style={styles.greetingText}>{getGreeting()},</Text>
            <Text style={styles.userNameText} numberOfLines={1}>
              {displayName}
            </Text>
          </View>

          <Pressable
            onPress={() => router.push('/(tabs)/profile')}
            hitSlop={8}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Avatar name={displayName} size={46} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.heroRow}
        >
          <Pressable
            style={({ pressed }) => [styles.heroCard, pressed && styles.pressed]}
            onPress={() => router.push('/events/new' as any)}
          >
            <LinearGradient
              colors={['#ffb020', '#f43f5e']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroGradient}
            >
              <View style={styles.heroIconBadge}>
                <Ionicons name="radio" size={20} color={colors.onAccent} />
              </View>
              <Text style={styles.heroTitle}>Start a Room</Text>
              <Text style={styles.heroSubtitle}>Vote on live tracks</Text>
            </LinearGradient>
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.heroCard, pressed && styles.pressed]}
            onPress={() => router.push('/playlists/new' as any)}
          >
            <LinearGradient
              colors={['#8b5cf6', '#3b82f6']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroGradient}
            >
              <View style={styles.heroIconBadge}>
                <Ionicons name="list" size={20} color="#ffffff" />
              </View>
              <Text style={styles.heroTitle}>New Playlist</Text>
              <Text style={styles.heroSubtitle}>Collaborate & reorder</Text>
            </LinearGradient>
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.heroCard, pressed && styles.pressed]}
            onPress={() => router.push('/offline' as any)}
          >
            <LinearGradient
              colors={['#06b6d4', '#10b981']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroGradient}
            >
              <View style={styles.heroIconBadge}>
                <Ionicons name="cloud-offline" size={20} color="#ffffff" />
              </View>
              <Text style={styles.heroTitle}>Offline Music</Text>
              <Text style={styles.heroSubtitle}>Play saved tracks</Text>
            </LinearGradient>
          </Pressable>
        </ScrollView>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="radio-outline" size={18} color={colors.accent} />
              <Text style={styles.sectionTitle}>Active Listening Rooms</Text>
            </View>
            <Pressable onPress={() => router.push('/(tabs)/events')} hitSlop={8}>
              <Text style={styles.seeAllText}>See All →</Text>
            </Pressable>
          </View>

          {loading ? (
            <ActivityIndicator size="small" color={colors.accent} style={styles.loader} />
          ) : activeRooms.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
            >
              {activeRooms.map((room) => {
                const isGeo = room.votingLicense === 'GEO_TEMPORAL';

                return (
                  <Pressable
                    key={room.id}
                    style={({ pressed }) => [styles.roomCard, pressed && styles.pressed]}
                    onPress={() =>
                      router.push({
                        pathname: '/events/[eventId]',
                        params: { eventId: room.id },
                      } as any)
                    }
                  >
                    <View style={styles.roomCardHeader}>
                      <View style={styles.liveBadge}>
                        <View style={styles.liveDot} />
                        <Text style={styles.liveText}>OPEN</Text>
                      </View>

                      {isGeo && (
                        <View style={styles.geoBadge}>
                          <Ionicons name="location" size={10} color={colors.accent} />
                          <Text style={styles.geoBadgeText}>GPS</Text>
                        </View>
                      )}
                    </View>

                    <Text style={styles.roomTitle} numberOfLines={1}>
                      {room.title}
                    </Text>

                    <Text style={styles.roomDesc} numberOfLines={2}>
                      {room.description || 'Community listening session'}
                    </Text>

                    <View style={styles.roomFooter}>
                      <Text style={styles.joinPrompt}>Join Session →</Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <View style={styles.emptyCard}>
              <Ionicons name="musical-notes-outline" size={32} color={colors.muted} />
              <Text style={styles.emptyTitle}>No rooms live right now</Text>
              <Text style={styles.emptySubtitle}>Start a room and invite your friends!</Text>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="trending-up-outline" size={18} color={colors.accent} />
              <Text style={styles.sectionTitle}>Trending on Audius</Text>
            </View>
            <View style={styles.audiusPill}>
              <Text style={styles.audiusPillText}>Free Stream</Text>
            </View>
          </View>

          {loading ? (
            <ActivityIndicator size="small" color={colors.accent} style={styles.loader} />
          ) : trendingTracks.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
            >
              {trendingTracks.map((track) => {
                const isThisPlaying =
                  currentTrack?.sourceUrl === track.sourceUrl && isPlaying;

                const handlePlay = () => {
                  playTrack({
                    id: track.id,
                    title: track.title,
                    artist: track.artist,
                    artworkUrl: track.artworkUrl,
                    sourceUrl: track.sourceUrl,
                  });
                };

                return (
                  <Pressable
                    key={track.id}
                    style={({ pressed }) => [
                      styles.trackCard,
                      isThisPlaying && styles.trackCardActive,
                      pressed && styles.pressed,
                    ]}
                    onPress={handlePlay}
                  >
                    <View style={styles.artworkContainer}>
                      {track.artworkUrl ? (
                        <Image source={{ uri: track.artworkUrl }} style={styles.artwork} />
                      ) : (
                        <LinearGradient
                          colors={['#1d1d1d', '#2a2a2a']}
                          style={styles.artworkFallback}
                        >
                          <Ionicons name="musical-note" size={32} color={colors.accent} />
                        </LinearGradient>
                      )}

                      <View
                        style={[
                          styles.playOverlay,
                          isThisPlaying && styles.playOverlayActive,
                        ]}
                      >
                        <Ionicons
                          name={isThisPlaying ? 'pause' : 'play'}
                          size={18}
                          color={isThisPlaying ? colors.onAccent : '#ffffff'}
                        />
                      </View>

                      <Pressable
                        style={styles.cardDownloadBtn}
                        hitSlop={6}
                        onPress={(e) => {
                          e.stopPropagation?.();
                          if (!isDownloaded(track.id)) {
                            downloadTrack({
                              id: track.id,
                              title: track.title,
                              artist: track.artist,
                              artworkUrl: track.artworkUrl,
                              duration: track.durationSeconds,
                              streamUrl: track.sourceUrl,
                            });
                          }
                        }}
                      >
                        {downloadingMap[track.id] ? (
                          <ActivityIndicator size={12} color={colors.accent} />
                        ) : (
                          <Ionicons
                            name={isDownloaded(track.id) ? 'checkmark-circle' : 'cloud-download-outline'}
                            size={16}
                            color={isDownloaded(track.id) ? colors.success : '#ffffff'}
                          />
                        )}
                      </Pressable>
                    </View>

                    <Text style={styles.trackCardTitle} numberOfLines={1}>
                      {track.title}
                    </Text>

                    <Text style={styles.trackCardArtist} numberOfLines={1}>
                      {track.artist}
                    </Text>

                    <Text style={styles.trackCardDuration}>
                      {formatDuration(track.durationSeconds)}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <View style={styles.emptyCard}>
              <Ionicons name="disc-outline" size={32} color={colors.muted} />
              <Text style={styles.emptyTitle}>Unable to load trending songs</Text>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="albums-outline" size={18} color={colors.accent} />
              <Text style={styles.sectionTitle}>Collaborative Playlists</Text>
            </View>
            <Pressable onPress={() => router.push('/(tabs)/playlists')} hitSlop={8}>
              <Text style={styles.seeAllText}>See All →</Text>
            </Pressable>
          </View>

          {loading ? (
            <ActivityIndicator size="small" color={colors.accent} style={styles.loader} />
          ) : playlists.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
            >
              {playlists.map((pl) => {
                const gradient = getPlaylistGradient(pl.id);
                const isOpen = pl.editLicense === 'OPEN';

                return (
                  <Pressable
                    key={pl.id}
                    style={({ pressed }) => [styles.playlistCard, pressed && styles.pressed]}
                    onPress={() =>
                      router.push({
                        pathname: '/playlists/[playlistId]',
                        params: { playlistId: pl.id },
                      } as any)
                    }
                  >
                    <LinearGradient
                      colors={gradient}
                      style={styles.playlistThumbnail}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    >
                      <Ionicons name="list" size={24} color="#ffffff" />
                    </LinearGradient>

                    <View style={styles.playlistMeta}>
                      <Text style={styles.playlistTitle} numberOfLines={1}>
                        {pl.title}
                      </Text>

                      <View style={styles.playlistBadgesRow}>
                        <View style={styles.licensePill}>
                          <Text style={styles.licensePillText}>
                            {isOpen ? 'Open Edit' : 'Invited'}
                          </Text>
                        </View>
                        <Text style={styles.playlistVersionText}>v{pl.version ?? 0}</Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <View style={styles.emptyCard}>
              <Ionicons name="list-outline" size={32} color={colors.muted} />
              <Text style={styles.emptyTitle}>No playlists found</Text>
              <Text style={styles.emptySubtitle}>Create one to curate music with friends!</Text>
            </View>
          )}
        </View>
      </ScrollView>

      <MiniPlayer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxl,
    gap: spacing.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
    paddingTop: spacing.xs,
  },
  headerTextCol: {
    flex: 1,
    paddingRight: spacing.md,
  },
  greetingText: {
    color: colors.muted,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  userNameText: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
    marginTop: 2,
  },
  heroRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  heroCard: {
    width: 155,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  heroGradient: {
    padding: spacing.md,
    borderRadius: radius.lg,
    minHeight: 110,
    justifyContent: 'space-between',
  },
  heroIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    color: '#ffffff',
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
    marginTop: spacing.xs,
  },
  heroSubtitle: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
  },
  section: {
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
  },
  seeAllText: {
    color: colors.accent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },
  audiusPill: {
    backgroundColor: 'rgba(255, 176, 32, 0.15)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  audiusPillText: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: fontWeight.bold,
  },
  horizontalList: {
    gap: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  roomCard: {
    width: 220,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface2,
    gap: spacing.xs,
  },
  roomCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(74, 222, 128, 0.15)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.success,
  },
  liveText: {
    color: colors.success,
    fontSize: 10,
    fontWeight: fontWeight.bold,
  },
  geoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.surface2,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  geoBadgeText: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: fontWeight.bold,
  },
  roomTitle: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
  },
  roomDesc: {
    color: colors.muted,
    fontSize: fontSize.xs,
    minHeight: 32,
  },
  roomFooter: {
    marginTop: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.surface2,
  },
  joinPrompt: {
    color: colors.accent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },
  trackCard: {
    width: 140,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  trackCardActive: {
    borderColor: colors.accent,
  },
  artworkContainer: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.surface2,
    position: 'relative',
    marginBottom: spacing.xs + 2,
  },
  artwork: {
    width: '100%',
    height: '100%',
  },
  artworkFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playOverlay: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playOverlayActive: {
    backgroundColor: colors.accent,
  },
  cardDownloadBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackCardTitle: {
    color: colors.text,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.bold,
  },
  trackCardArtist: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 1,
  },
  trackCardDuration: {
    color: colors.muted,
    fontSize: 10,
    marginTop: 2,
  },
  playlistCard: {
    width: 180,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface2,
    gap: spacing.sm,
  },
  playlistThumbnail: {
    width: '100%',
    height: 90,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playlistMeta: {
    gap: 4,
  },
  playlistTitle: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
  },
  playlistBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  licensePill: {
    backgroundColor: colors.surface2,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  licensePillText: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: fontWeight.semibold,
  },
  playlistVersionText: {
    color: colors.muted,
    fontSize: 10,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.surface2,
    gap: spacing.xs,
    marginHorizontal: spacing.xs,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    marginTop: spacing.xs,
  },
  emptySubtitle: {
    color: colors.muted,
    fontSize: fontSize.xs,
    textAlign: 'center',
  },
  loader: {
    paddingVertical: spacing.lg,
  },
  pressed: {
    opacity: 0.75,
  },
});