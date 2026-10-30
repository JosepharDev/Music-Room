import React, { useEffect, useState, useCallback } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/Button';
import { Avatar } from '@/components/Avatar';
import { TrackPickerModal, type SelectedTrackPayload } from '@/components/TrackPickerModal';
import { MiniPlayer } from '@/components/MiniPlayer';
import { ResourceSettingsModal } from '@/components/ResourceSettingsModal';
import { OfflineBanner } from '@/components/OfflineBanner';
import { useAudioPlayer } from '@/lib/audioPlayer';
import { useOfflineStore } from '@/lib/offlineStore';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import {
  getPlaylist,
  addTrackToPlaylist,
  moveTrackPosition,
  removeTrackFromPlaylist,
  deletePlaylist,
  inviteToPlaylist,
  type Playlist,
  type PlaylistTrack,
} from '@/api/playlists';
import { getFriends, type FriendItem } from '@/api/friends';
import {
  joinPlaylistRoom,
  leavePlaylistRoom,
  onPlaylistUpdated,
  onPlaylistDeleted,
} from '@/lib/realtime';
import { useAuth } from '@/store/auth';

const PLAYLIST_TRACK_GRADIENTS: [string, string][] = [
  ['#8b5cf6', '#ec4899'],
  ['#3b82f6', '#10b981'],
  ['#ffb020', '#f43f5e'],
  ['#06b6d4', '#3b82f6'],
  ['#f97316', '#eab308'],
];

function getTrackGradient(id: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash << 5) - hash + id.charCodeAt(i);
  }
  return PLAYLIST_TRACK_GRADIENTS[Math.abs(hash) % PLAYLIST_TRACK_GRADIENTS.length];
}

export default function PlaylistDetailScreen() {
  const router = useRouter();
  const { playlistId } = useLocalSearchParams<{ playlistId: string }>();
  const currentUserId = useAuth((s) => s.user?.id);

  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [tracks, setTracks] = useState<PlaylistTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [addModalVisible, setAddModalVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const { currentTrack: activePlayingTrack, isPlaying: isAudioPlaying, playTrack } = useAudioPlayer();

  const isDownloaded = useOfflineStore((s) => s.isDownloaded);
  const downloadingMap = useOfflineStore((s) => s.downloadingMap);
  const downloadTrack = useOfflineStore((s) => s.downloadTrack);

  const [inviteModalVisible, setInviteModalVisible] = useState(false);
  const [inviteeId, setInviteeId] = useState('');
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [inviteSuccess, setInviteSuccess] = useState(false);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [invitedFriendIds, setInvitedFriendIds] = useState<Record<string, boolean>>({});
  const [actionFriendId, setActionFriendId] = useState<string | null>(null);
  const [showManualInput, setShowManualInput] = useState(false);

  const [movingTrackId, setMovingTrackId] = useState<string | null>(null);

  const fetchPlaylistData = useCallback(
    async (isBackground = false) => {
      if (!playlistId) return;
      if (!isBackground) setLoading(true);

      try {
        const data = await getPlaylist(playlistId);
        setPlaylist(data.playlist);
        setTracks(data.tracks || []);
        setError(null);
      } catch (err: any) {
        if (!isBackground) {
          setError(err?.message || 'Could not load playlist');
        }
      } finally {
        if (!isBackground) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [playlistId],
  );

  useEffect(() => {
    fetchPlaylistData();
  }, [fetchPlaylistData]);

  useEffect(() => {
    if (!playlistId) return;

    joinPlaylistRoom(playlistId);

    const unsubUpdate = onPlaylistUpdated((payload) => {
      if (payload.playlistId === playlistId) {
        fetchPlaylistData(true);
      }
    });

    const unsubDelete = onPlaylistDeleted((payload) => {
      if (payload.id === playlistId) {
        Alert.alert('Playlist Deleted', 'This playlist was deleted by the owner.', [
          {
            text: 'OK',
            onPress: () => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/(tabs)/playlists');
              }
            },
          },
        ]);
      }
    });

    return () => {
      unsubUpdate();
      unsubDelete();
      leavePlaylistRoom(playlistId);
    };
  }, [playlistId, fetchPlaylistData, router]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/playlists');
    }
  };

  const isOwner = playlist?.ownerId === currentUserId;
  const canEdit = playlist?.canEdit ?? (isOwner || playlist?.editLicense === 'OPEN');

  async function handleAddTrackFromPicker(track: SelectedTrackPayload) {
    if (!playlistId || !playlist) return;

    try {
      const result = await addTrackToPlaylist(playlistId, {
        title: track.title,
        artist: track.artist,
        durationSeconds: track.durationSeconds,
        sourceUrl: track.sourceUrl,
        expectedVersion: playlist.version,
      });

      setPlaylist((prev) => (prev ? { ...prev, version: result.version } : prev));
      fetchPlaylistData(true);
    } catch (err: any) {
      Alert.alert('Add Track Failed', err?.message || 'Could not add track to playlist');
    }
  }

  async function handleMoveTrack(trackId: string, currentPos: number, direction: 'up' | 'down') {
    if (!playlistId || !playlist || movingTrackId) return;

    const targetPos = direction === 'up' ? currentPos - 1 : currentPos + 1;
    if (targetPos < 0 || targetPos >= tracks.length) return;

    setMovingTrackId(trackId);

    const oldTracks = [...tracks];
    const newTracks = [...tracks];
    const [moved] = newTracks.splice(currentPos, 1);
    newTracks.splice(targetPos, 0, moved);
    setTracks(newTracks.map((t, idx) => ({ ...t, position: idx })));

    try {
      const res = await moveTrackPosition(
        playlistId,
        trackId,
        targetPos,
        playlist.version,
      );
      setPlaylist((prev) => (prev ? { ...prev, version: res.version } : prev));
      setTracks(res.tracks);
    } catch (err: any) {
      setTracks(oldTracks);
      Alert.alert('Reorder Failed', err?.message || 'Could not reorder track');
      fetchPlaylistData(true);
    } finally {
      setMovingTrackId(null);
    }
  }

  async function handleRemoveTrack(trackId: string) {
    if (!playlistId || !playlist) return;

    const oldTracks = [...tracks];
    setTracks((prev) => prev.filter((t) => t.id !== trackId));

    try {
      const res = await removeTrackFromPlaylist(
        playlistId,
        trackId,
        playlist.version,
      );
      setPlaylist((prev) => (prev ? { ...prev, version: res.version } : prev));
      fetchPlaylistData(true);
    } catch (err: any) {
      setTracks(oldTracks);
      Alert.alert('Remove Failed', err?.message || 'Could not remove track');
      fetchPlaylistData(true);
    }
  }

  function confirmDeletePlaylist() {
    if (!playlistId || !isOwner) return;

    Alert.alert(
      'Delete Playlist',
      'Are you sure you want to permanently delete this playlist?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deletePlaylist(playlistId);
              router.replace('/(tabs)/playlists');
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Failed to delete playlist');
            }
          },
        },
      ],
    );
  }

  async function handleInviteFriend(friend: FriendItem) {
    if (!playlistId) return;
    setActionFriendId(friend.id);
    setInviteError('');
    try {
      await inviteToPlaylist(playlistId, friend.id);
      setInvitedFriendIds((prev) => ({ ...prev, [friend.id]: true }));
    } catch (err: any) {
      setInviteError(err?.message || `Failed to invite @${friend.username}`);
    } finally {
      setActionFriendId(null);
    }
  }

  useEffect(() => {
    if (inviteModalVisible) {
      setLoadingFriends(true);
      setInviteError('');
      getFriends()
        .then((res) => setFriends(res.friends || []))
        .catch(() => setFriends([]))
        .finally(() => setLoadingFriends(false));
    }
  }, [inviteModalVisible]);

  async function handleInviteUser() {
    if (!playlistId || !inviteeId.trim()) {
      setInviteError('Please enter a User ID');
      return;
    }

    setInviting(true);
    setInviteError('');

    try {
      await inviteToPlaylist(playlistId, inviteeId.trim());
      setInviteSuccess(true);
      setTimeout(() => {
        setInviteeId('');
        setInviteSuccess(false);
        setInviteModalVisible(false);
      }, 1200);
    } catch (err: any) {
      setInviteError(err?.message || 'Failed to send invitation');
    } finally {
      setInviting(false);
    }
  }

  return (
    <Screen>
      <OfflineBanner />
      <View style={styles.topBar}>
        <Pressable onPress={handleBack} hitSlop={12} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>

        <View style={styles.topBarCenter}>
          <Text style={styles.playlistHeaderTitle} numberOfLines={1}>
            {playlist?.title || 'Playlist'}
          </Text>
          <Text style={styles.playlistHeaderSubtitle}>
            {tracks.length} track{tracks.length !== 1 ? 's' : ''} • v{playlist?.version ?? 0}
          </Text>
        </View>

        <View style={styles.topRightRow}>
          {isOwner && <Pressable accessibilityRole="button" accessibilityLabel="Playlist settings" style={styles.iconBtn} onPress={() => setSettingsVisible(true)}><Ionicons name="settings-outline" size={20} color={colors.text} /></Pressable>}
          {isOwner && (
            <Pressable
              style={styles.iconBtn}
              onPress={() => setInviteModalVisible(true)}
              hitSlop={8}
            >
              <Ionicons name="person-add-outline" size={20} color={colors.text} />
            </Pressable>
          )}

          {canEdit && (
            <Pressable
              style={styles.addTrackIconBtn}
              onPress={() => setAddModalVisible(true)}
            >
              <Ionicons name="add" size={24} color={colors.onAccent} />
            </Pressable>
          )}

          {isOwner && (
            <Pressable
              style={styles.iconBtn}
              onPress={confirmDeletePlaylist}
              hitSlop={8}
            >
              <Ionicons name="trash-outline" size={20} color={colors.danger} />
            </Pressable>
          )}
        </View>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={styles.loadingText}>Loading tracks...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <Text style={styles.errorText}>{error}</Text>
          <Button label="Retry" onPress={() => fetchPlaylistData()} />
        </View>
      ) : (
        <FlatList
          data={tracks}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchPlaylistData(true);
              }}
              tintColor={colors.accent}
            />
          }
          ListHeaderComponent={
            <View style={styles.listHeader}>
              <View style={styles.metaCard}>
                <Text style={styles.metaTitle}>{playlist?.title}</Text>
                {playlist?.description ? (
                  <Text style={styles.metaDesc}>{playlist.description}</Text>
                ) : null}

                <View style={styles.metaBadgesRow}>
                  <View style={styles.badge}>
                    <Ionicons
                      name={playlist?.visibility === 'PUBLIC' ? 'globe-outline' : 'lock-closed-outline'}
                      size={12}
                      color={colors.muted}
                    />
                    <Text style={styles.badgeText}>{playlist?.visibility}</Text>
                  </View>

                  <View style={styles.badge}>
                    <Ionicons
                      name={playlist?.editLicense === 'OPEN' ? 'people-outline' : 'shield-outline'}
                      size={12}
                      color={colors.accent}
                    />
                    <Text style={[styles.badgeText, { color: colors.accent }]}>
                      {playlist?.editLicense === 'OPEN' ? 'Open Edit' : 'Invited Only'}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.tracksSectionHeader}>
                <Text style={styles.sectionHeaderTitle}>Tracks ({tracks.length})</Text>
                {canEdit && (
                  <Text style={styles.reorderHint}>Use ▲ ▼ to reorder</Text>
                )}
              </View>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="musical-notes-outline" size={48} color={colors.muted} />
              <Text style={styles.emptyTitle}>Playlist is empty</Text>
              <Text style={styles.emptySubtitle}>
                Add songs to start collaborating on this playlist!
              </Text>
              {canEdit && (
                <Pressable
                  style={styles.addFirstBtn}
                  onPress={() => setAddModalVisible(true)}
                >
                  <Text style={styles.addFirstBtnText}>+ Add First Song</Text>
                </Pressable>
              )}
            </View>
          }
          renderItem={({ item, index }) => {
            const gradientColors = getTrackGradient(item.id);
            const isFirst = index === 0;
            const isLast = index === tracks.length - 1;
            const isMoving = movingTrackId === item.id;
            const isThisPlaying =
              activePlayingTrack?.sourceUrl === item.sourceUrl && isAudioPlaying;

            const handlePlayPause = () => {
              if (!item.sourceUrl) return;
              playTrack({
                id: item.id,
                title: item.title,
                artist: item.artist || undefined,
                sourceUrl: item.sourceUrl,
              });
            };

            return (
              <View
                style={[
                  styles.trackCard,
                  isThisPlaying && { borderColor: colors.accent },
                ]}
              >
                <Text style={styles.positionText}>#{index + 1}</Text>

                <Pressable
                  onPress={handlePlayPause}
                  disabled={!item.sourceUrl}
                  hitSlop={4}
                >
                  <LinearGradient colors={gradientColors} style={styles.trackThumbnail}>
                    <Ionicons
                      name={
                        isThisPlaying
                          ? 'pause'
                          : item.sourceUrl
                          ? 'play'
                          : 'musical-note'
                      }
                      size={isThisPlaying || item.sourceUrl ? 18 : 16}
                      color="#ffffff"
                    />
                  </LinearGradient>
                </Pressable>

                <View style={styles.trackDetails}>
                  <Text style={styles.trackTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.trackArtist} numberOfLines={1}>
                    {item.artist || 'Unknown Artist'}
                  </Text>
                </View>

                {item.sourceUrl ? (
                  <Pressable
                    hitSlop={8}
                    style={styles.trackDownloadBtn}
                    onPress={() => {
                      if (!isDownloaded(item.id)) {
                        downloadTrack({
                          id: item.id,
                          title: item.title,
                          artist: item.artist || 'Unknown Artist',
                          duration: item.durationSeconds || 180,
                          streamUrl: item.sourceUrl!,
                        });
                      }
                    }}
                  >
                    {downloadingMap[item.id] ? (
                      <ActivityIndicator size="small" color={colors.accent} />
                    ) : (
                      <Ionicons
                        name={isDownloaded(item.id) ? 'checkmark-circle' : 'cloud-download-outline'}
                        size={16}
                        color={isDownloaded(item.id) ? colors.success : colors.muted}
                      />
                    )}
                  </Pressable>
                ) : null}

                {canEdit && (
                  <View style={styles.reorderControls}>
                    <Pressable
                      style={[styles.moveBtn, isFirst && styles.moveBtnDisabled]}
                      onPress={() => handleMoveTrack(item.id, index, 'up')}
                      disabled={isFirst || isMoving}
                      hitSlop={4}
                    >
                      <Ionicons
                        name="chevron-up"
                        size={18}
                        color={isFirst ? colors.surface2 : colors.text}
                      />
                    </Pressable>

                    <Pressable
                      style={[styles.moveBtn, isLast && styles.moveBtnDisabled]}
                      onPress={() => handleMoveTrack(item.id, index, 'down')}
                      disabled={isLast || isMoving}
                      hitSlop={4}
                    >
                      <Ionicons
                        name="chevron-down"
                        size={18}
                        color={isLast ? colors.surface2 : colors.text}
                      />
                    </Pressable>

                    <Pressable
                      style={styles.removeTrackBtn}
                      onPress={() => handleRemoveTrack(item.id)}
                      hitSlop={8}
                    >
                      <Ionicons name="trash-outline" size={16} color={colors.danger} />
                    </Pressable>
                  </View>
                )}
              </View>
            );
          }}
        />
      )}

      <TrackPickerModal
        visible={addModalVisible}
        onClose={() => setAddModalVisible(false)}
        onSelectTrack={handleAddTrackFromPicker}
        title="Add Song to Playlist"
        submitLabel="Add to Playlist"
      />

      <Modal
        visible={inviteModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setInviteModalVisible(false)}
      >
        <KeyboardAvoidingView style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Invite Collaborators</Text>
              <Pressable onPress={() => setInviteModalVisible(false)}>
                <Ionicons name="close" size={24} color={colors.muted} />
              </Pressable>
            </View>

            <Text style={styles.modalSubtitle}>
              Give friends access to view and collaborate on this playlist.
            </Text>

            {inviteSuccess ? (
              <View style={styles.successBox}>
                <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                <Text style={styles.successText}>Invitation sent successfully!</Text>
              </View>
            ) : null}

            {inviteError ? <Text style={styles.modalError}>{inviteError}</Text> : null}

            <Text style={styles.inputLabel}>Your Friends</Text>
            {loadingFriends ? (
              <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={colors.accent} />
              </View>
            ) : friends.length > 0 ? (
              <ScrollView style={styles.friendsListScroll} nestedScrollEnabled>
                {friends.map((friend) => {
                  const isInvited = Boolean(invitedFriendIds[friend.id]);
                  const isBusy = actionFriendId === friend.id;

                  return (
                    <View key={friend.id} style={styles.friendRow}>
                      <Avatar name={friend.username} size={36} />
                      <View style={styles.friendRowInfo}>
                        <Text style={styles.friendRowUsername}>
                          @{friend.username || 'user'}
                        </Text>
                      </View>

                      {isInvited ? (
                        <View style={styles.invitedPill}>
                          <Ionicons
                            name="checkmark-circle"
                            size={14}
                            color={colors.success}
                          />
                          <Text style={styles.invitedPillText}>Invited</Text>
                        </View>
                      ) : (
                        <Pressable
                          style={[styles.inviteFriendBtn, isBusy && styles.disabledBtn]}
                          onPress={() => handleInviteFriend(friend)}
                          disabled={isBusy}
                        >
                          {isBusy ? (
                            <ActivityIndicator size="small" color={colors.onAccent} />
                          ) : (
                            <Text style={styles.inviteFriendBtnText}>Invite</Text>
                          )}
                        </Pressable>
                      )}
                    </View>
                  );
                })}
              </ScrollView>
            ) : (
              <View style={styles.noFriendsBox}>
                <Text style={styles.noFriendsText}>
                  No friends added yet. Connect with users in the Friends tab!
                </Text>
              </View>
            )}

            <Pressable
              style={styles.toggleManualBtn}
              onPress={() => setShowManualInput((prev) => !prev)}
            >
              <Text style={styles.toggleManualBtnText}>
                {showManualInput ? '▲ Hide User ID Input' : '▼ Or invite by User ID'}
              </Text>
            </Pressable>

            {showManualInput && (
              <View style={{ marginTop: spacing.sm }}>
                <TextInput
                  style={styles.textInput}
                  placeholder="Paste user UUID here"
                  placeholderTextColor={colors.muted}
                  value={inviteeId}
                  onChangeText={setInviteeId}
                  autoCapitalize="none"
                />

                <View style={styles.modalButtons}>
                  <Pressable
                    style={styles.cancelBtn}
                    onPress={() => setInviteModalVisible(false)}
                  >
                    <Text style={styles.cancelBtnText}>Close</Text>
                  </Pressable>

                  <Pressable
                    style={[styles.submitBtn, inviting && styles.disabledBtn]}
                    onPress={handleInviteUser}
                    disabled={inviting}
                  >
                    {inviting ? (
                      <ActivityIndicator size="small" color={colors.onAccent} />
                    ) : (
                      <Text style={styles.submitBtnText}>Send by ID</Text>
                    )}
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
      {playlist && <ResourceSettingsModal visible={settingsVisible} resource={{ type: 'playlist', value: playlist }} onClose={() => setSettingsVisible(false)} onSaved={() => void fetchPlaylistData(true)} />}
      <MiniPlayer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
  },
  topRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  playlistHeaderTitle: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  playlistHeaderSubtitle: {
    fontSize: fontSize.xs,
    color: colors.muted,
    marginTop: 2,
  },
  addTrackIconBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  loadingText: {
    color: colors.muted,
    fontSize: fontSize.sm,
  },
  errorText: {
    color: colors.danger,
    fontSize: fontSize.sm,
    textAlign: 'center',
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  listHeader: {
    marginBottom: spacing.md,
  },
  metaCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface2,
    marginBottom: spacing.md,
    gap: spacing.xs,
  },
  metaTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  metaDesc: {
    fontSize: fontSize.xs,
    color: colors.muted,
    lineHeight: 18,
  },
  metaBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface2,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  badgeText: {
    fontSize: 10,
    color: colors.muted,
    fontWeight: fontWeight.medium,
  },
  tracksSectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
  },
  sectionHeaderTitle: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  reorderHint: {
    fontSize: fontSize.xs,
    color: colors.muted,
  },
  trackCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radius.lg,
    marginBottom: spacing.sm,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  positionText: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
    color: colors.muted,
    width: 24,
    textAlign: 'center',
  },
  trackThumbnail: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackDetails: {
    flex: 1,
  },
  trackTitle: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    color: colors.text,
  },
  trackArtist: {
    fontSize: fontSize.xs,
    color: colors.muted,
    marginTop: 2,
  },
  reorderControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  moveBtn: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moveBtnDisabled: {
    opacity: 0.25,
  },
  removeTrackBtn: {
    padding: spacing.xs,
    marginLeft: spacing.xs,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
    gap: spacing.sm,
  },
  emptyTitle: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
    color: colors.text,
    marginTop: spacing.sm,
  },
  emptySubtitle: {
    fontSize: fontSize.xs,
    color: colors.muted,
    textAlign: 'center',
  },
  addFirstBtn: {
    marginTop: spacing.md,
    backgroundColor: colors.accent,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
  },
  addFirstBtnText: {
    color: colors.onAccent,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.sm,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  modalTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  modalSubtitle: {
    fontSize: fontSize.xs,
    color: colors.muted,
    marginBottom: spacing.sm,
    lineHeight: 18,
  },
  modalError: {
    color: colors.danger,
    fontSize: fontSize.xs,
    marginBottom: spacing.sm,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(74, 222, 128, 0.1)',
    padding: spacing.sm,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
  },
  successText: {
    color: colors.success,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
  },
  inputLabel: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
    color: colors.muted,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  textInput: {
    backgroundColor: colors.surface2,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    fontSize: fontSize.sm,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.surface2,
    alignItems: 'center',
  },
  cancelBtnText: {
    color: colors.muted,
    fontWeight: fontWeight.semibold,
    fontSize: fontSize.sm,
  },
  submitBtn: {
    flex: 2,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
  },
  disabledBtn: {
    opacity: 0.5,
  },
  submitBtnText: {
    color: colors.onAccent,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.sm,
  },
  friendsListScroll: {
    maxHeight: 180,
    marginBottom: spacing.sm,
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface2,
    padding: spacing.sm,
    borderRadius: radius.md,
    marginBottom: spacing.xs,
  },
  friendRowInfo: {
    flex: 1,
    marginLeft: spacing.sm,
  },
  friendRowUsername: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
  },
  inviteFriendBtn: {
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
  },
  inviteFriendBtnText: {
    color: colors.onAccent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.bold,
  },
  invitedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(74, 222, 128, 0.15)',
  },
  invitedPillText: {
    color: colors.success,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },
  noFriendsBox: {
    backgroundColor: colors.surface2,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
  },
  noFriendsText: {
    color: colors.muted,
    fontSize: fontSize.xs,
    textAlign: 'center',
    lineHeight: 18,
  },
  toggleManualBtn: {
    alignSelf: 'center',
    paddingVertical: spacing.xs,
    marginVertical: spacing.xs,
  },
  toggleManualBtnText: {
    color: colors.accent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
  },
  trackDownloadBtn: {
    padding: spacing.xs,
    marginRight: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
