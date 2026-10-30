import React, { useEffect, useState, useCallback } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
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
import { useAudioPlayer } from '@/lib/audioPlayer';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import {
  getRoomState,
  voteTrack,
  withdrawVote,
  suggestTrack,
  removeTrack,
  advancePlayback,
  inviteUser,
  type MusicEvent,
  type TrackSuggestion,
} from '@/api/events';
import {
  getFriends,
  searchPeople,
  type FriendItem,
  type SearchUserItem,
} from '@/api/friends';
import {
  joinEventRoom,
  leaveEventRoom,
  onEventUpdated,
  onEventDeleted,
} from '@/lib/realtime';
import {
  getUserLocation,
  getGeoTemporalStatus,
  formatDistance,
  type UserCoordinates,
  type GeoTemporalStatus,
} from '@/lib/location';
import { useAuth } from '@/store/auth';

const TRACK_GRADIENTS: [string, string][] = [
  ['#ffb020', '#ff6b6b'],
  ['#208aef', '#a855f7'],
  ['#10b981', '#3b82f6'],
  ['#ec4899', '#f43f5e'],
  ['#8b5cf6', '#3b82f6'],
];

function getTrackGradient(id: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash << 5) - hash + id.charCodeAt(i);
  }
  return TRACK_GRADIENTS[Math.abs(hash) % TRACK_GRADIENTS.length];
}

export default function RoomDetailScreen() {
  const router = useRouter();
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const currentUserId = useAuth((s) => s.user?.id);

  const [event, setEvent] = useState<MusicEvent | null>(null);
  const [currentTrack, setCurrentTrack] = useState<TrackSuggestion | null>(null);
  const [tracks, setTracks] = useState<TrackSuggestion[]>([]);
  const [playbackVersion, setPlaybackVersion] = useState(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const { currentTrack: activePlayingAudio, isPlaying: isAudioPlaying, playTrack } = useAudioPlayer();

  const [inviteModalVisible, setInviteModalVisible] = useState(false);
  const [inviteSearchQuery, setInviteSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchUserItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [inviteSuccessMsg, setInviteSuccessMsg] = useState('');
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [invitedUserIds, setInvitedUserIds] = useState<Record<string, boolean>>({});
  const [actionUserId, setActionUserId] = useState<string | null>(null);

  const [advancing, setAdvancing] = useState(false);

  const [userCoords, setUserCoords] = useState<UserCoordinates | null>(null);
  const [fetchingLocation, setFetchingLocation] = useState(false);

  const refreshLocation = useCallback(async () => {
    setFetchingLocation(true);
    const coords = await getUserLocation();
    if (coords) {
      setUserCoords(coords);
    }
    setFetchingLocation(false);
    return coords;
  }, []);

  const fetchState = useCallback(
    async (isBackground = false) => {
      if (!eventId) return;
      if (!isBackground) setLoading(true);

      try {
        const data = await getRoomState(eventId);
        setEvent(data.event);
        setCurrentTrack(data.currentTrack);
        setTracks(data.tracks);
        setPlaybackVersion(data.event.playbackVersion);
        setError(null);
      } catch (err: any) {
        if (!isBackground) {
          setError(err?.message || 'Could not load room');
        }
      } finally {
        if (!isBackground) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [eventId],
  );

  useEffect(() => {
    fetchState();
  }, [fetchState]);

  useEffect(() => {
    if (!eventId) return;

    joinEventRoom(eventId);

    const unsubUpdate = onEventUpdated((payload) => {
      if (payload.eventId === eventId) {
        fetchState(true);
      }
    });

    const unsubDelete = onEventDeleted((payload) => {
      if (payload.id === eventId) {
        Alert.alert('Room Closed', 'This room was deleted by the host.', [
          {
            text: 'OK',
            onPress: () => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/(tabs)/events');
              }
            },
          },
        ]);
      }
    });

    const interval = setInterval(() => {
      fetchState(true);
    }, 8000);

    return () => {
      unsubUpdate();
      unsubDelete();
      clearInterval(interval);
      leaveEventRoom(eventId);
    };
  }, [eventId, fetchState, router]);

  useEffect(() => {
    if (event?.votingLicense === 'GEO_TEMPORAL' && !userCoords) {
      refreshLocation();
    }
  }, [event?.votingLicense, refreshLocation, userCoords]);

  const geoStatus: GeoTemporalStatus | null = event
    ? getGeoTemporalStatus(event, userCoords)
    : null;

  async function handleVoteToggle(track: TrackSuggestion) {
    if (!eventId || !event) return;

    let activeCoords = userCoords;
    if (event.votingLicense === 'GEO_TEMPORAL') {
      if (!activeCoords) {
        activeCoords = await refreshLocation();
      }
      if (!activeCoords) {
        Alert.alert(
          'Location Required',
          'This room requires GPS verification to vote. Please enable location permissions.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Enable Location', onPress: () => refreshLocation() },
          ],
        );
        return;
      }

      const status = getGeoTemporalStatus(event, activeCoords);
      if (!status.timeActive) {
        Alert.alert('Voting Closed', status.statusMessage);
        return;
      }
      if (!status.isWithinRadius) {
        Alert.alert(
          'Outside Venue',
          `You are currently ${status.distanceKm != null ? formatDistance(status.distanceKm) : 'too far'} away. You must be within ${formatDistance(event.radiusKm ?? 0.5)} of the venue to vote.`,
        );
        return;
      }
    }

    const previousHasVoted = track.hasVoted;
    const previousVoteCount = track.voteCount;

    setTracks((prev) =>
      prev.map((t) => {
        if (t.id === track.id) {
          return {
            ...t,
            hasVoted: !previousHasVoted,
            voteCount: previousHasVoted ? t.voteCount - 1 : t.voteCount + 1,
          };
        }
        return t;
      }),
    );

    try {
      if (previousHasVoted) {
        await withdrawVote(eventId, track.id);
      } else {
        await voteTrack(
          eventId,
          track.id,
          activeCoords?.latitude,
          activeCoords?.longitude,
        );
      }
      fetchState(true);
    } catch (err: any) {
      setTracks((prev) =>
        prev.map((t) =>
          t.id === track.id
            ? { ...t, hasVoted: previousHasVoted, voteCount: previousVoteCount }
            : t,
        ),
      );
      Alert.alert('Vote Failed', err?.message || 'Could not update your vote.');
    }
  }

  async function handleSuggestTrackFromPicker(track: SelectedTrackPayload) {
    if (!eventId) return;

    try {
      await suggestTrack(eventId, {
        title: track.title,
        artist: track.artist,
        durationSeconds: track.durationSeconds,
        sourceUrl: track.sourceUrl,
      });

      fetchState(true);
    } catch (err: any) {
      Alert.alert('Suggest Failed', err?.message || 'Failed to suggest song');
    }
  }

  async function handleAdvancePlayback() {
    if (!eventId || advancing) return;

    setAdvancing(true);
    try {
      await advancePlayback(eventId, playbackVersion);
      await fetchState(true);
    } catch (err: any) {
      setError(err?.message || 'Could not advance track');
    } finally {
      setAdvancing(false);
    }
  }

  async function handleRemoveTrack(trackId: string) {
    if (!eventId) return;

    setTracks((prev) => prev.filter((t) => t.id !== trackId));

    try {
      await removeTrack(eventId, trackId);
      fetchState(true);
    } catch {
      fetchState(true);
    }
  }

  const handleSearchUsers = async (text: string) => {
    setInviteSearchQuery(text);
    const trimmed = text.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }

    setSearching(true);
    setInviteError('');
    try {
      const results = await searchPeople(trimmed);
      setSearchResults(results.filter((u) => u.id !== currentUserId));
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  async function handleInviteTarget(userId: string, username?: string | null) {
    if (!eventId) return;
    setActionUserId(userId);
    setInviteError('');
    setInviteSuccessMsg('');
    try {
      await inviteUser(eventId, userId);
      setInvitedUserIds((prev) => ({ ...prev, [userId]: true }));
      setInviteSuccessMsg(`Invited @${username || 'user'}!`);
      setTimeout(() => setInviteSuccessMsg(''), 2500);
    } catch (err: any) {
      setInviteError(err?.message || `Failed to invite @${username || 'user'}`);
    } finally {
      setActionUserId(null);
    }
  }

  useEffect(() => {
    if (inviteModalVisible) {
      setInviteSearchQuery('');
      setSearchResults([]);
      setLoadingFriends(true);
      setInviteError('');
      setInviteSuccessMsg('');
      getFriends()
        .then((res) => setFriends(res.friends || []))
        .catch(() => setFriends([]))
        .finally(() => setLoadingFriends(false));
    }
  }, [inviteModalVisible]);

  const isOwner = event?.ownerId === currentUserId;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/events');
    }
  };

  return (
    <Screen>
      <View style={styles.topBar}>
        <Pressable onPress={handleBack} hitSlop={12} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>

        <View style={styles.topBarCenter}>
          <Text style={styles.roomHeaderTitle} numberOfLines={1}>
            {event?.title || 'Music Room'}
          </Text>
          <Text style={styles.roomHeaderSubtitle}>
            {event?.status === 'OPEN' ? '● Live Queue' : 'Closed'}
          </Text>
        </View>

        <View style={styles.topRightRow}>
          {isOwner && <Pressable accessibilityRole="button" accessibilityLabel="Room settings" style={styles.iconBtn} onPress={() => setSettingsVisible(true)}><Ionicons name="settings-outline" size={20} color={colors.text} /></Pressable>}
          {isOwner && (
            <Pressable
              style={styles.iconBtn}
              onPress={() => setInviteModalVisible(true)}
              hitSlop={8}
            >
              <Ionicons name="person-add-outline" size={20} color={colors.text} />
            </Pressable>
          )}

          <Pressable
            style={[styles.suggestIconBtn, event?.status !== 'OPEN' && styles.disabledBtn]}
            onPress={() => event?.status === 'OPEN' && setModalVisible(true)}
            disabled={event?.status !== 'OPEN'}
          >
            <Ionicons name="add" size={24} color={colors.onAccent} />
          </Pressable>
        </View>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={styles.loadingText}>Loading queue...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <Text style={styles.errorText}>{error}</Text>
          <Button label="Retry" onPress={() => fetchState()} />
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
                fetchState();
              }}
              tintColor={colors.accent}
            />
          }
          ListHeaderComponent={
            <View style={styles.listHeader}>
              {event?.votingLicense === 'GEO_TEMPORAL' && (
                <View style={styles.geoCard}>
                  <View style={styles.geoCardHeader}>
                    <View style={styles.geoTitleRow}>
                      <Ionicons
                        name="navigate-circle"
                        size={20}
                        color={geoStatus?.canVote ? colors.success : colors.accent}
                      />
                      <Text style={styles.geoTitle}>Venue Geofence</Text>
                    </View>

                    <Pressable
                      style={styles.refreshLocBtn}
                      onPress={refreshLocation}
                      disabled={fetchingLocation}
                    >
                      {fetchingLocation ? (
                        <ActivityIndicator size="small" color={colors.accent} />
                      ) : (
                        <View style={styles.refreshLocRow}>
                          <Ionicons name="locate" size={14} color={colors.accent} />
                          <Text style={styles.refreshLocText}>Update GPS</Text>
                        </View>
                      )}
                    </Pressable>
                  </View>

                  <View style={styles.geoPillRow}>
                    <View
                      style={[
                        styles.geoBadge,
                        geoStatus?.isWithinRadius
                          ? styles.geoBadgeSuccess
                          : styles.geoBadgeWarning,
                      ]}
                    >
                      <Ionicons
                        name={
                          geoStatus?.isWithinRadius
                            ? 'checkmark-circle'
                            : 'alert-circle-outline'
                        }
                        size={14}
                        color={
                          geoStatus?.isWithinRadius
                            ? colors.success
                            : colors.accent
                        }
                      />
                      <Text
                        style={[
                          styles.geoBadgeText,
                          geoStatus?.isWithinRadius
                            ? styles.geoBadgeTextSuccess
                            : styles.geoBadgeTextWarning,
                        ]}
                      >
                        {geoStatus?.isWithinRadius
                          ? `In Venue (${formatDistance(geoStatus?.distanceKm ?? 0)} / ${formatDistance(event.radiusKm ?? 0.5)})`
                          : userCoords
                          ? `Outside (${formatDistance(geoStatus?.distanceKm ?? 0)} away — max ${formatDistance(event.radiusKm ?? 0.5)})`
                          : 'GPS Pending (Tap Update GPS)'}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.geoBadge,
                        geoStatus?.timeActive
                          ? styles.geoBadgeActive
                          : styles.geoBadgeInactive,
                      ]}
                    >
                      <Ionicons
                        name="time-outline"
                        size={14}
                        color={geoStatus?.timeActive ? colors.accent : colors.muted}
                      />
                      <Text
                        style={[
                          styles.geoBadgeText,
                          geoStatus?.timeActive
                            ? styles.geoBadgeTextActive
                            : styles.geoBadgeTextInactive,
                        ]}
                      >
                        {geoStatus?.timeMessage}
                      </Text>
                    </View>
                  </View>
                </View>
              )}

              <View style={styles.nowPlayingCard}>
                <View style={styles.nowPlayingBadgeRow}>
                  <View style={styles.liveIndicator}>
                    <Ionicons name="volume-high" size={16} color={colors.accent} />
                    <Text style={styles.nowPlayingLabel}>NOW PLAYING</Text>
                  </View>

                  {isOwner && (
                    <Pressable
                      style={[styles.advanceBtn, advancing && styles.advanceBtnDisabled]}
                      onPress={handleAdvancePlayback}
                      disabled={advancing}
                    >
                      {advancing ? (
                        <ActivityIndicator size="small" color={colors.text} />
                      ) : (
                        <>
                          <Text style={styles.advanceBtnText}>Next Track</Text>
                          <Ionicons name="play-forward" size={14} color={colors.text} />
                        </>
                      )}
                    </Pressable>
                  )}
                </View>

                {currentTrack ? (
                  <View style={styles.nowPlayingTrackRow}>
                    <LinearGradient
                      colors={getTrackGradient(currentTrack.id)}
                      style={styles.nowPlayingArt}
                    >
                      <Ionicons name="musical-note" size={24} color="#ffffff" />
                    </LinearGradient>
                    <View style={styles.nowPlayingInfo}>
                      <Text style={styles.nowPlayingTitle} numberOfLines={1}>
                        {currentTrack.title}
                      </Text>
                      <Text style={styles.nowPlayingArtist} numberOfLines={1}>
                        {currentTrack.artist || 'Unknown Artist'}
                      </Text>
                    </View>

                    {currentTrack.sourceUrl && (
                      <Pressable
                        style={[
                          styles.listenLiveBtn,
                          activePlayingAudio?.sourceUrl === currentTrack.sourceUrl &&
                            isAudioPlaying &&
                            styles.listenLiveBtnActive,
                        ]}
                        onPress={() => {
                          if (currentTrack.sourceUrl) {
                            playTrack({
                              id: currentTrack.id,
                              title: currentTrack.title,
                              artist: currentTrack.artist || undefined,
                              sourceUrl: currentTrack.sourceUrl,
                            });
                          }
                        }}
                        hitSlop={6}
                      >
                        <Ionicons
                          name={
                            activePlayingAudio?.sourceUrl === currentTrack.sourceUrl &&
                            isAudioPlaying
                              ? 'pause'
                              : 'play'
                          }
                          size={14}
                          color={
                            activePlayingAudio?.sourceUrl === currentTrack.sourceUrl &&
                            isAudioPlaying
                              ? colors.onAccent
                              : colors.accent
                          }
                        />
                        <Text
                          style={[
                            styles.listenLiveText,
                            activePlayingAudio?.sourceUrl === currentTrack.sourceUrl &&
                              isAudioPlaying &&
                              styles.listenLiveTextActive,
                          ]}
                        >
                          {activePlayingAudio?.sourceUrl === currentTrack.sourceUrl &&
                          isAudioPlaying
                            ? 'Pause'
                            : 'Listen'}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                ) : (
                  <View style={styles.nowPlayingEmpty}>
                    <Text style={styles.nowPlayingEmptyText}>
                      No track currently playing.
                    </Text>
                    {isOwner && tracks.length > 0 && (
                      <Text style={styles.nowPlayingHint}>
                        {'Tap "Next Track" to play the top voted song!'}
                      </Text>
                    )}
                  </View>
                )}
              </View>

              <View style={styles.queueHeader}>
                <Text style={styles.queueTitle}>Up Next ({tracks.length})</Text>
                <Text style={styles.queueHint}>Ranked by votes</Text>
              </View>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyQueue}>
              <Ionicons name="musical-notes-outline" size={48} color={colors.muted} />
              <Text style={styles.emptyQueueTitle}>Queue is empty</Text>
              <Text style={styles.emptyQueueSubtitle}>
                Suggest a song to kick off the voting!
              </Text>
              <Pressable
                style={styles.suggestFirstBtn}
                onPress={() => setModalVisible(true)}
              >
                <Text style={styles.suggestFirstBtnText}>+ Suggest a Song</Text>
              </Pressable>
            </View>
          }
          renderItem={({ item, index }) => {
            const hasVoted = Boolean(item.hasVoted);
            const gradientColors = getTrackGradient(item.id);

            return (
              <View style={styles.trackCard}>
                <Text style={[styles.rankNumber, index === 0 && styles.rankOne]}>
                  #{index + 1}
                </Text>

                <LinearGradient colors={gradientColors} style={styles.trackThumbnail}>
                  <Ionicons name="musical-note" size={18} color="#ffffff" />
                </LinearGradient>

                <View style={styles.trackDetails}>
                  <Text style={styles.trackTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.trackArtist} numberOfLines={1}>
                    {item.artist || 'Community Suggestion'}
                  </Text>
                </View>

                {item.sourceUrl && (
                  <Pressable
                    style={styles.queuePreviewBtn}
                    onPress={() =>
                      playTrack({
                        id: item.id,
                        title: item.title,
                        artist: item.artist || undefined,
                        sourceUrl: item.sourceUrl!,
                      })
                    }
                    hitSlop={6}
                  >
                    <Ionicons
                      name={
                        activePlayingAudio?.sourceUrl === item.sourceUrl &&
                        isAudioPlaying
                          ? 'pause'
                          : 'play'
                      }
                      size={14}
                      color={colors.accent}
                    />
                  </Pressable>
                )}

                <Pressable
                  style={[styles.votePill, hasVoted && styles.votePillActive]}
                  onPress={() => handleVoteToggle(item)}
                >
                  <Ionicons
                    name={hasVoted ? 'arrow-up' : 'arrow-up-outline'}
                    size={16}
                    color={hasVoted ? colors.onAccent : colors.accent}
                  />
                  <Text
                    style={[styles.voteCountText, hasVoted && styles.voteCountActive]}
                  >
                    {item.voteCount}
                  </Text>
                </Pressable>

                {isOwner && (
                  <Pressable
                    hitSlop={8}
                    style={styles.deleteTrackBtn}
                    onPress={() => handleRemoveTrack(item.id)}
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.danger} />
                  </Pressable>
                )}
              </View>
            );
          }}
        />
      )}

      <TrackPickerModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onSelectTrack={handleSuggestTrackFromPicker}
        title="Suggest a Song"
        submitLabel="Add to Queue"
      />

      <Modal
        visible={inviteModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setInviteModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Invite to Room</Text>
              <Pressable onPress={() => setInviteModalVisible(false)} hitSlop={8}>
                <Ionicons name="close" size={24} color={colors.muted} />
              </Pressable>
            </View>

            <Text style={styles.modalSubtitle}>
              Search by username to invite anyone to vote and suggest tracks.
            </Text>

            <View style={styles.inviteSearchBar}>
              <Ionicons name="search" size={18} color={colors.muted} />
              <TextInput
                style={styles.inviteSearchInput}
                placeholder="Search by username (min 2 chars)..."
                placeholderTextColor={colors.muted}
                value={inviteSearchQuery}
                onChangeText={handleSearchUsers}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {inviteSearchQuery.length > 0 && (
                <Pressable onPress={() => handleSearchUsers('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color={colors.muted} />
                </Pressable>
              )}
            </View>

            {inviteSuccessMsg ? (
              <View style={styles.successBox}>
                <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                <Text style={styles.successText}>{inviteSuccessMsg}</Text>
              </View>
            ) : null}

            {inviteError ? (
              <Text style={styles.modalError}>{inviteError}</Text>
            ) : null}

            {searching ? (
              <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={colors.accent} />
              </View>
            ) : inviteSearchQuery.trim().length >= 2 ? (
              <View>
                <Text style={styles.inputLabel}>
                  Search Results ({searchResults.length})
                </Text>
                {searchResults.length === 0 ? (
                  <View style={styles.noFriendsBox}>
                    <Text style={styles.noFriendsText}>
                      {`No users found matching "@${inviteSearchQuery.trim()}".`}
                    </Text>
                  </View>
                ) : (
                  <ScrollView style={styles.friendsListScroll} nestedScrollEnabled>
                    {searchResults.map((user) => {
                      const isInvited = Boolean(invitedUserIds[user.id]);
                      const isBusy = actionUserId === user.id;

                      return (
                        <View key={user.id} style={styles.friendRow}>
                          <Avatar name={user.username} size={36} />
                          <View style={styles.friendRowInfo}>
                            <Text style={styles.friendRowUsername}>
                              @{user.username}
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
                              onPress={() => handleInviteTarget(user.id, user.username)}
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
                )}
              </View>
            ) : (
              <View>
                <Text style={styles.inputLabel}>Your Friends</Text>
                {loadingFriends ? (
                  <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
                    <ActivityIndicator size="small" color={colors.accent} />
                  </View>
                ) : friends.length > 0 ? (
                  <ScrollView style={styles.friendsListScroll} nestedScrollEnabled>
                    {friends.map((friend) => {
                      const isInvited = Boolean(invitedUserIds[friend.id]);
                      const isBusy = actionUserId === friend.id;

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
                              onPress={() => handleInviteTarget(friend.id, friend.username)}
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
                      No friends yet. Search any user by username above to invite them!
                    </Text>
                  </View>
                )}
              </View>
            )}

            <Pressable
              style={styles.doneBtn}
              onPress={() => setInviteModalVisible(false)}
            >
              <Text style={styles.doneBtnText}>Close</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      {event && <ResourceSettingsModal visible={settingsVisible} resource={{ type: 'room', value: event }} onClose={() => setSettingsVisible(false)} onSaved={() => void fetchState(true)} />}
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
  roomHeaderTitle: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  roomHeaderSubtitle: {
    fontSize: fontSize.xs,
    color: colors.success,
    marginTop: 2,
  },
  suggestIconBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledBtn: {
    opacity: 0.5,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  loadingText: {
    color: colors.muted,
    fontSize: fontSize.sm,
    marginTop: spacing.sm,
  },
  errorText: {
    color: colors.danger,
    fontSize: fontSize.sm,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  listHeader: {
    marginBottom: spacing.md,
  },
  nowPlayingCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 176, 32, 0.3)',
    marginBottom: spacing.md,
  },
  nowPlayingBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nowPlayingLabel: {
    fontSize: 11,
    fontWeight: fontWeight.bold,
    color: colors.accent,
    letterSpacing: 0.5,
  },
  advanceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface2,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  advanceBtnDisabled: {
    opacity: 0.5,
  },
  advanceBtnText: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
    color: colors.text,
  },
  nowPlayingTrackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  nowPlayingArt: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nowPlayingInfo: {
    flex: 1,
  },
  nowPlayingTitle: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  nowPlayingArtist: {
    fontSize: fontSize.sm,
    color: colors.muted,
    marginTop: 2,
  },
  listenLiveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 176, 32, 0.15)',
    borderWidth: 1,
    borderColor: colors.accent,
  },
  listenLiveBtnActive: {
    backgroundColor: colors.accent,
  },
  listenLiveText: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
    color: colors.accent,
  },
  listenLiveTextActive: {
    color: colors.onAccent,
  },
  queuePreviewBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nowPlayingEmpty: {
    paddingVertical: spacing.sm,
  },
  nowPlayingEmptyText: {
    fontSize: fontSize.sm,
    color: colors.muted,
  },
  nowPlayingHint: {
    fontSize: fontSize.xs,
    color: colors.accent,
    marginTop: 4,
  },
  queueHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
  },
  queueTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  queueHint: {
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
  rankNumber: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
    color: colors.muted,
    width: 26,
    textAlign: 'center',
  },
  rankOne: {
    color: colors.accent,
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
  votePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
  },
  votePillActive: {
    backgroundColor: colors.accent,
  },
  voteCountText: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
    color: colors.accent,
  },
  voteCountActive: {
    color: colors.onAccent,
  },
  deleteTrackBtn: {
    padding: spacing.xs,
    marginLeft: 2,
  },
  emptyQueue: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
    gap: spacing.sm,
  },
  emptyQueueTitle: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
    color: colors.text,
    marginTop: spacing.sm,
  },
  emptyQueueSubtitle: {
    fontSize: fontSize.xs,
    color: colors.muted,
  },
  suggestFirstBtn: {
    marginTop: spacing.md,
    backgroundColor: colors.accent,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
  },
  suggestFirstBtnText: {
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
    marginBottom: 4,
    marginTop: spacing.sm,
  },
  inviteSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface2,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    height: 44,
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  inviteSearchInput: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.sm,
    marginLeft: spacing.sm,
  },
  friendsListScroll: {
    maxHeight: 220,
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
  doneBtn: {
    marginTop: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    alignItems: 'center',
  },
  doneBtnText: {
    color: colors.muted,
    fontWeight: fontWeight.semibold,
    fontSize: fontSize.sm,
  },
  geoCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surface2,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  geoCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  geoTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  geoTitle: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
  },
  refreshLocBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
  },
  refreshLocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  refreshLocText: {
    color: colors.accent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
  },
  geoPillRow: {
    flexDirection: 'column',
    gap: spacing.xs,
  },
  geoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.md,
  },
  geoBadgeSuccess: {
    backgroundColor: 'rgba(74, 222, 128, 0.12)',
  },
  geoBadgeWarning: {
    backgroundColor: 'rgba(255, 176, 32, 0.12)',
  },
  geoBadgeActive: {
    backgroundColor: 'rgba(255, 176, 32, 0.12)',
  },
  geoBadgeInactive: {
    backgroundColor: 'rgba(154, 154, 154, 0.12)',
  },
  geoBadgeText: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
  },
  geoBadgeTextSuccess: {
    color: colors.success,
  },
  geoBadgeTextWarning: {
    color: colors.accent,
  },
  geoBadgeTextActive: {
    color: colors.accent,
  },
  geoBadgeTextInactive: {
    color: colors.muted,
  },
});

