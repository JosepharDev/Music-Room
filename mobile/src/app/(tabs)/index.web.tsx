import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { MiniPlayer } from '@/components/MiniPlayer';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Screen } from '@/components/Screen';
import { getRooms, type MusicEvent } from '@/api/events';
import { getPlaylists, type Playlist } from '@/api/playlists';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import { getTrendingAudiusTracks, type AudiusTrack } from '@/lib/audius';
import { useAudioPlayer } from '@/lib/audioPlayer';
import { useOfflineStore } from '@/lib/offlineStore';
import { useAuth } from '@/store/auth';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function formatDuration(seconds: number): string {
  if (!seconds || Number.isNaN(seconds) || seconds <= 0) return '0:00';
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${remainder < 10 ? '0' : ''}${remainder}`;
}

const playlistGradients: [string, string][] = [
  ['#8b5cf6', '#ec4899'],
  ['#3b82f6', '#10b981'],
  ['#ffb020', '#f43f5e'],
  ['#06b6d4', '#3b82f6'],
  ['#f97316', '#eab308'],
];

function getPlaylistGradient(id: string): [string, string] {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash << 5) - hash + id.charCodeAt(index);
  }
  return playlistGradients[Math.abs(hash) % playlistGradients.length];
}

export default function HomeWeb() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const compact = width < 720;
  const user = useAuth((state) => state.user);
  const isDownloaded = useOfflineStore((state) => state.isDownloaded);
  const downloadingMap = useOfflineStore((state) => state.downloadingMap);
  const downloadTrack = useOfflineStore((state) => state.downloadTrack);
  const { currentTrack, isPlaying, playTrack } = useAudioPlayer();

  const [rooms, setRooms] = useState<MusicEvent[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [trendingTracks, setTrendingTracks] = useState<AudiusTrack[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);

    try {
      const [roomData, playlistData, trackData] = await Promise.all([
        getRooms(10).catch(() => []),
        getPlaylists(10).catch(() => []),
        getTrendingAudiusTracks(12).catch(() => []),
      ]);
      setRooms(roomData);
      setPlaylists(playlistData);
      setTrendingTracks(trackData);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- The initial fetch controls the loading indicator.
    void loadData();
  }, [loadData]);

  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Music Lover';
  const activeRooms = rooms.filter((room) => room.status === 'OPEN');

  const renderSectionHeading = (
    icon: React.ComponentProps<typeof Ionicons>['name'],
    title: string,
    action?: { label: string; onPress: () => void },
  ) => (
    <View style={styles.sectionHeading}>
      <View style={styles.sectionTitleRow}>
        <Ionicons name={icon} size={19} color={colors.accent} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {action ? (
        <Pressable
          accessibilityRole="link"
          onPress={action.onPress}
          style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}
        >
          <Text style={styles.textActionLabel}>{action.label}</Text>
          <Ionicons name="arrow-forward" size={14} color={colors.accent} />
        </Pressable>
      ) : null}
    </View>
  );

  const renderLoading = () => (
    <View style={styles.loadingState}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );

  return (
    <Screen padded={false}>
      <OfflineBanner />
      <ScrollView
        contentContainerStyle={[styles.pageContent, compact && styles.pageContentCompact]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.page}>
          <View style={styles.greeting}>
            <Text style={styles.greetingText}>{getGreeting()}</Text>
            <Text
              numberOfLines={1}
              style={[styles.greetingTitle, compact && styles.greetingTitleCompact]}
            >
              {displayName}
            </Text>
          </View>

          <View style={styles.quickActions}>
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push('/events/new' as never)}
              style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]}
            >
              <LinearGradient
                colors={['#ffb020', '#f43f5e']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.actionGradient}
              >
                <View style={styles.actionIcon}>
                  <Ionicons name="radio" size={20} color={colors.onAccent} />
                </View>
                <View style={styles.actionCopy}>
                  <Text style={styles.actionTitle}>Start a Room</Text>
                  <Text style={styles.actionSubtitle}>Vote on live tracks</Text>
                </View>
                <Ionicons name="arrow-forward" size={18} color="#fff" />
              </LinearGradient>
            </Pressable>
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push('/playlists/new' as never)}
              style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]}
            >
              <LinearGradient
                colors={['#8b5cf6', '#3b82f6']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.actionGradient}
              >
                <View style={styles.actionIcon}>
                  <Ionicons name="list" size={20} color="#fff" />
                </View>
                <View style={styles.actionCopy}>
                  <Text style={styles.actionTitle}>New Playlist</Text>
                  <Text style={styles.actionSubtitle}>Collaborate & reorder</Text>
                </View>
                <Ionicons name="arrow-forward" size={18} color="#fff" />
              </LinearGradient>
            </Pressable>
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push('/offline' as never)}
              style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]}
            >
              <LinearGradient
                colors={['#06b6d4', '#10b981']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.actionGradient}
              >
                <View style={styles.actionIcon}>
                  <Ionicons name="cloud-offline" size={20} color="#fff" />
                </View>
                <View style={styles.actionCopy}>
                  <Text style={styles.actionTitle}>Offline Music</Text>
                  <Text style={styles.actionSubtitle}>Play saved tracks</Text>
                </View>
                <Ionicons name="arrow-forward" size={18} color="#fff" />
              </LinearGradient>
            </Pressable>
          </View>

          <View style={styles.section}>
            {renderSectionHeading('radio-outline', 'Active Listening Rooms', {
              label: 'See all rooms',
              onPress: () => router.push('/(tabs)/events'),
            })}
            {loading ? (
              renderLoading()
            ) : activeRooms.length ? (
              <View style={styles.cardGrid}>
                {activeRooms.map((room) => (
                  <Pressable
                    key={room.id}
                    accessibilityRole="link"
                    onPress={() =>
                      router.push({
                        pathname: '/events/[eventId]',
                        params: { eventId: room.id },
                      } as never)
                    }
                    style={({ pressed }) => [styles.roomCard, pressed && styles.pressed]}
                  >
                    <View style={styles.roomMeta}>
                      <View style={styles.liveBadge}>
                        <View style={styles.liveDot} />
                        <Text style={styles.liveLabel}>OPEN</Text>
                      </View>
                      {room.votingLicense === 'GEO_TEMPORAL' ? (
                        <View style={styles.geoBadge}>
                          <Ionicons name="location" size={12} color={colors.accent} />
                          <Text style={styles.geoLabel}>GPS</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.roomTitle} numberOfLines={1}>{room.title}</Text>
                    <Text style={styles.roomDescription} numberOfLines={2}>
                      {room.description || 'Community listening session'}
                    </Text>
                    <View style={styles.cardFooter}>
                      <Text style={styles.cardLink}>Join Session</Text>
                      <Ionicons name="arrow-forward" size={14} color={colors.accent} />
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIcon}>
                  <Ionicons name="musical-notes-outline" size={22} color={colors.accent} />
                </View>
                <View style={styles.emptyCopy}>
                  <Text style={styles.emptyTitle}>No rooms live right now</Text>
                  <Text style={styles.emptySubtitle}>Start a room and invite your friends!</Text>
                </View>
                <Pressable
                  accessibilityRole="link"
                  onPress={() => router.push('/events/new' as never)}
                  style={({ pressed }) => [styles.smallButton, pressed && styles.pressed]}
                >
                  <Text style={styles.smallButtonLabel}>Start a room</Text>
                </Pressable>
              </View>
            )}
          </View>

          <View style={styles.section}>
            {renderSectionHeading('trending-up-outline', 'Trending on Audius')}
            {loading ? (
              renderLoading()
            ) : trendingTracks.length ? (
              <View style={styles.cardGrid}>
                {trendingTracks.map((track) => {
                  const playing = currentTrack?.sourceUrl === track.sourceUrl && isPlaying;
                  return (
                    <View key={track.id} style={styles.trackCard}>
                      <View style={styles.trackArtworkWrap}>
                        {track.artworkUrl ? (
                          <Image source={{ uri: track.artworkUrl }} style={styles.trackArtwork} />
                        ) : (
                          <LinearGradient
                            colors={['#25231e', '#131210']}
                            style={styles.trackArtworkFallback}
                          >
                            <Ionicons name="musical-note" size={30} color={colors.accent} />
                          </LinearGradient>
                        )}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${playing ? 'Pause' : 'Play'} ${track.title} by ${track.artist}`}
                          onPress={() =>
                            playTrack({
                              id: track.id,
                              title: track.title,
                              artist: track.artist,
                              artworkUrl: track.artworkUrl,
                              sourceUrl: track.sourceUrl,
                            })
                          }
                          style={({ pressed }) => [
                            styles.playOverlay,
                            playing && styles.playOverlayActive,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Ionicons
                            name={playing ? 'pause' : 'play'}
                            size={17}
                            color={playing ? colors.onAccent : '#fff'}
                          />
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={isDownloaded(track.id) ? 'Downloaded' : 'Download track'}
                          onPress={(event) => {
                            event.stopPropagation();
                            if (!isDownloaded(track.id)) {
                              void downloadTrack({
                                id: track.id,
                                title: track.title,
                                artist: track.artist,
                                artworkUrl: track.artworkUrl,
                                duration: track.durationSeconds,
                                streamUrl: track.sourceUrl,
                              });
                            }
                          }}
                          style={({ pressed }) => [styles.downloadButton, pressed && styles.pressed]}
                        >
                          {downloadingMap[track.id] ? (
                            <ActivityIndicator size="small" color={colors.accent} />
                          ) : (
                            <Ionicons
                              name={isDownloaded(track.id) ? 'checkmark-circle' : 'cloud-download-outline'}
                              size={17}
                              color={isDownloaded(track.id) ? colors.success : '#fff'}
                            />
                          )}
                        </Pressable>
                      </View>
                      <Text style={styles.trackTitle} numberOfLines={1}>{track.title}</Text>
                      <Text style={styles.trackArtist} numberOfLines={1}>{track.artist}</Text>
                      <Text style={styles.trackDuration}>{formatDuration(track.durationSeconds)}</Text>
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIcon}>
                  <Ionicons name="disc-outline" size={22} color={colors.accent} />
                </View>
                <View style={styles.emptyCopy}>
                  <Text style={styles.emptyTitle}>Unable to load trending songs</Text>
                  <Text style={styles.emptySubtitle}>Please try again in a moment.</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void loadData()}
                  style={({ pressed }) => [styles.smallButton, pressed && styles.pressed]}
                >
                  <Text style={styles.smallButtonLabel}>Retry</Text>
                </Pressable>
              </View>
            )}
          </View>

          <View style={styles.section}>
            {renderSectionHeading('albums-outline', 'Collaborative Playlists', {
              label: 'See all playlists',
              onPress: () => router.push('/(tabs)/playlists'),
            })}
            {loading ? (
              renderLoading()
            ) : playlists.length ? (
              <View style={styles.cardGrid}>
                {playlists.map((playlist) => {
                  const openEdit = playlist.editLicense === 'OPEN';
                  return (
                    <Pressable
                      key={playlist.id}
                      accessibilityRole="link"
                      onPress={() =>
                        router.push({
                          pathname: '/playlists/[playlistId]',
                          params: { playlistId: playlist.id },
                        } as never)
                      }
                      style={({ pressed }) => [styles.playlistCard, pressed && styles.pressed]}
                    >
                      <LinearGradient
                        colors={getPlaylistGradient(playlist.id)}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.playlistCover}
                      >
                        <Ionicons name="people" size={25} color="#fff" />
                        <View style={styles.coverNote}>
                          <Ionicons name="musical-notes" size={20} color="rgba(255,255,255,0.9)" />
                        </View>
                      </LinearGradient>
                      <Text style={styles.playlistTitle} numberOfLines={1}>{playlist.title}</Text>
                      <View style={styles.playlistMeta}>
                        <View style={styles.licensePill}>
                          <Text style={styles.licenseLabel}>{openEdit ? 'Open Edit' : 'Invited'}</Text>
                        </View>
                        <Text style={styles.playlistVersion}>v{playlist.version ?? 0}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIcon}>
                  <Ionicons name="list-outline" size={22} color={colors.accent} />
                </View>
                <View style={styles.emptyCopy}>
                  <Text style={styles.emptyTitle}>No playlists found</Text>
                  <Text style={styles.emptySubtitle}>Create one to curate music with friends!</Text>
                </View>
                <Pressable
                  accessibilityRole="link"
                  onPress={() => router.push('/playlists/new' as never)}
                  style={({ pressed }) => [styles.smallButton, pressed && styles.pressed]}
                >
                  <Text style={styles.smallButtonLabel}>Create playlist</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </ScrollView>
      <MiniPlayer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: 40,
    paddingBottom: 42,
  },
  pageContentCompact: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
  },
  page: {
    width: '100%',
    maxWidth: 1240,
    alignSelf: 'center',
    gap: 40,
  },
  greeting: {
    gap: 2,
  },
  greetingText: {
    color: colors.muted,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  greetingTitle: {
    color: colors.text,
    fontSize: 28,
    lineHeight: 35,
    fontWeight: fontWeight.bold,
    letterSpacing: -0.7,
  },
  greetingTitleCompact: {
    fontSize: fontSize.xl,
    lineHeight: 30,
  },
  quickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  actionCard: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 220,
    overflow: 'hidden',
    borderRadius: radius.lg,
  },
  actionGradient: {
    minHeight: 112,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  actionIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: 'rgba(15,15,15,0.16)',
  },
  actionCopy: {
    flex: 1,
    gap: 4,
  },
  actionTitle: {
    color: '#fff',
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
  },
  actionSubtitle: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: fontSize.xs,
  },
  section: {
    gap: spacing.lg,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    letterSpacing: -0.3,
  },
  textAction: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  textActionLabel: {
    color: colors.accent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },
  loadingState: {
    minHeight: 150,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#282721',
    borderRadius: radius.lg,
    backgroundColor: '#151411',
  },
  cardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  roomCard: {
    flexGrow: 1,
    flexBasis: '31%',
    minWidth: 230,
    minHeight: 184,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#302e28',
    borderRadius: radius.lg,
    backgroundColor: '#171613',
  },
  roomMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 24,
    marginBottom: spacing.md,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(74,222,128,0.1)',
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.success,
  },
  liveLabel: {
    color: colors.success,
    fontSize: 9,
    fontWeight: fontWeight.bold,
    letterSpacing: 0.8,
  },
  geoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  geoLabel: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: fontWeight.bold,
  },
  roomTitle: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
  },
  roomDescription: {
    minHeight: 38,
    marginTop: spacing.xs,
    color: colors.muted,
    fontSize: fontSize.xs,
    lineHeight: 19,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 'auto',
    paddingTop: spacing.md,
  },
  cardLink: {
    color: colors.accent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },
  emptyCard: {
    minHeight: 112,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#302e28',
    borderRadius: radius.lg,
    backgroundColor: '#171613',
  },
  emptyIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,176,32,0.1)',
  },
  emptyCopy: {
    flex: 1,
    gap: 4,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
  },
  emptySubtitle: {
    color: colors.muted,
    fontSize: fontSize.xs,
    lineHeight: 18,
  },
  smallButton: {
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255,176,32,0.35)',
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,176,32,0.1)',
  },
  smallButtonLabel: {
    color: colors.accent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },
  trackCard: {
    flexGrow: 1,
    flexBasis: '22%',
    minWidth: 174,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: radius.lg,
    backgroundColor: '#171613',
  },
  trackArtworkWrap: {
    aspectRatio: 1,
    overflow: 'hidden',
    borderRadius: radius.md,
    backgroundColor: colors.surface2,
  },
  trackArtwork: {
    width: '100%',
    height: '100%',
  },
  trackArtworkFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playOverlay: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: 'rgba(15,15,15,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  playOverlayActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  downloadButton: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: 'rgba(15,15,15,0.78)',
  },
  trackTitle: {
    marginTop: spacing.md,
    color: colors.text,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },
  trackArtist: {
    marginTop: 3,
    color: colors.muted,
    fontSize: fontSize.xs,
  },
  trackDuration: {
    marginTop: 7,
    color: '#77746c',
    fontSize: 10,
  },
  playlistCard: {
    flexGrow: 1,
    flexBasis: '22%',
    minWidth: 174,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: radius.lg,
    backgroundColor: '#171613',
  },
  playlistCover: {
    height: 130,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  coverNote: {
    position: 'absolute',
    right: 12,
    bottom: 10,
    opacity: 0.7,
  },
  playlistTitle: {
    marginTop: spacing.md,
    color: colors.text,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },
  playlistMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  licensePill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,176,32,0.1)',
  },
  licenseLabel: {
    color: colors.accent,
    fontSize: 9,
    fontWeight: fontWeight.semibold,
  },
  playlistVersion: {
    color: colors.muted,
    fontSize: 10,
  },
  pressed: {
    opacity: 0.78,
  },
});
