import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { advancePlayback, getRoomState, inviteUser, removeTrack, suggestTrack, voteTrack, withdrawVote, type MusicEvent, type TrackSuggestion } from '@/api/events';
import { getFriends, searchPeople, type FriendItem, type SearchUserItem } from '@/api/friends';
import { Avatar } from '@/components/Avatar';
import { MiniPlayer } from '@/components/MiniPlayer';
import { ResourceSettingsModal } from '@/components/ResourceSettingsModal';
import { TrackPickerModal, type SelectedTrackPayload } from '@/components/TrackPickerModal';
import { colors } from '@/constants/theme';
import { useAudioPlayer } from '@/lib/audioPlayer';
import { getGeoTemporalStatus, getUserLocation, type UserCoordinates } from '@/lib/location';
import { joinEventRoom, leaveEventRoom, onEventDeleted, onEventUpdated } from '@/lib/realtime';
import { useAuth } from '@/store/auth';

const GRADIENTS: [string, string][] = [['#ffb020', '#ff6b6b'], ['#208aef', '#a855f7'], ['#10b981', '#3b82f6'], ['#ec4899', '#f43f5e'], ['#8b5cf6', '#3b82f6']];

function trackGradient(id: string): [string, string] {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (hash << 5) - hash + id.charCodeAt(index);
  return GRADIENTS[Math.abs(hash) % GRADIENTS.length];
}

function Action({ label, icon, onPress, primary = false, disabled = false }: { label: string; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={({ hovered, pressed }) => [styles.action, primary && styles.actionPrimary, hovered && styles.hover, pressed && styles.pressed, disabled && styles.disabled]}>{icon ? <Ionicons name={icon} size={16} color={primary ? colors.onAccent : colors.text} /> : null}<Text style={[styles.actionText, primary && styles.actionTextPrimary]}>{label}</Text></Pressable>;
}

export default function RoomDetailWeb() {
  const router = useRouter();
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const { width } = useWindowDimensions();
  const compact = width < 760;
  const userId = useAuth((state) => state.user?.id);
  const { currentTrack: audioTrack, isPlaying, playTrack } = useAudioPlayer();
  const [event, setEvent] = useState<MusicEvent | null>(null);
  const [currentTrack, setCurrentTrack] = useState<TrackSuggestion | null>(null);
  const [tracks, setTracks] = useState<TrackSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [invited, setInvited] = useState<Record<string, boolean>>({});
  const [inviteQuery, setInviteQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchUserItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteMessage, setInviteMessage] = useState<string | null>(null);
  const [coordinates, setCoordinates] = useState<UserCoordinates | null>(null);
  const [locating, setLocating] = useState(false);
  const requestedLocation = useRef(false);

  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/events');
  };

  const loadState = useCallback(async (background = false) => {
    if (!eventId) { setLoadError('Room ID is missing.'); setLoading(false); return; }
    if (!background) setLoading(true);
    try {
      const data = await getRoomState(eventId);
      setEvent(data.event);
      setCurrentTrack(data.currentTrack);
      setTracks(data.tracks);
      setLoadError(null);
    } catch (cause) {
      if (!background) setLoadError(cause instanceof Error ? cause.message : 'Could not load room.');
    } finally {
      if (!background) setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    if (!eventId) return;
    void loadState();
    void joinEventRoom(eventId);
    const unsubscribeUpdate = onEventUpdated((payload) => { if (payload.eventId === eventId) void loadState(true); });
    const unsubscribeDelete = onEventDeleted((payload) => { if (payload.id === eventId) setDeleted(true); });
    const interval = setInterval(() => { void loadState(true); }, 8000);
    return () => { unsubscribeUpdate(); unsubscribeDelete(); clearInterval(interval); leaveEventRoom(eventId); };
  }, [eventId, loadState]);

  const updateLocation = useCallback(async () => {
    setLocating(true);
    const result = await getUserLocation();
    if (result) setCoordinates(result);
    else setActionError('Could not read your location. Check your browser location permissions.');
    setLocating(false);
    return result;
  }, []);

  useEffect(() => {
    if (event?.votingLicense === 'GEO_TEMPORAL' && !requestedLocation.current) {
      requestedLocation.current = true;
      void updateLocation();
    }
  }, [event?.votingLicense, updateLocation]);

  const runAction = async (key: string, operation: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(key);
    setActionError(null);
    try { await operation(); await loadState(true); }
    catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Could not complete this action.'); }
    finally { setBusy(null); }
  };

  const toggleVote = async (track: TrackSuggestion) => {
    if (!event || !eventId || busy) return;
    let location = coordinates;
    if (event.votingLicense === 'GEO_TEMPORAL') {
      if (!location) location = await updateLocation();
      if (!location) return;
      const status = getGeoTemporalStatus(event, location);
      if (!status.canVote) { setActionError(status.statusMessage); return; }
    }
    await runAction(track.id, () => track.hasVoted ? withdrawVote(eventId, track.id) : voteTrack(eventId, track.id, location?.latitude, location?.longitude));
  };

  const openInvite = async () => {
    setInviteOpen(true);
    setInviteQuery('');
    setSearchResults([]);
    setSearching(false);
    setInviteError(null);
    setInviteMessage(null);
    setLoadingFriends(true);
    try { setFriends((await getFriends()).friends || []); }
    catch (cause) { setInviteError(cause instanceof Error ? cause.message : 'Could not load friends.'); }
    finally { setLoadingFriends(false); }
  };

  useEffect(() => {
    const query = inviteQuery.trim();
    if (!inviteOpen || query.length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      setSearching(true);
      searchPeople(query)
        .then((users) => { if (active) setSearchResults(users.filter((user) => user.id !== userId)); })
        .catch((cause: unknown) => { if (active) setInviteError(cause instanceof Error ? cause.message : 'Could not search for people.'); })
        .finally(() => { if (active) setSearching(false); });
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [inviteOpen, inviteQuery, userId]);

  const sendInvite = async (id: string) => {
    if (!eventId || busy) return;
    if (!id.trim()) { setInviteError('Please enter a user ID.'); return; }
    setBusy(id);
    setInviteError(null);
    setInviteMessage(null);
    try {
      await inviteUser(eventId, id.trim());
      setInvited((previous) => ({ ...previous, [id.trim()]: true }));
      setInviteMessage('Invitation sent successfully.');
    } catch (cause) { setInviteError(cause instanceof Error ? cause.message : 'Could not send invitation.'); }
    finally { setBusy(null); }
  };

  const play = (track: TrackSuggestion) => {
    if (track.sourceUrl) void playTrack({ id: track.id, title: track.title, artist: track.artist || undefined, sourceUrl: track.sourceUrl });
  };

  const isOwner = !!userId && event?.ownerId === userId;
  const isOpen = event?.status === 'OPEN';
  const geo = event ? getGeoTemporalStatus(event, coordinates) : null;
  const isPlayingTrack = (track: TrackSuggestion) => !!track.sourceUrl && audioTrack?.sourceUrl === track.sourceUrl && isPlaying;

  return <View style={styles.root}>
    <ScrollView contentContainerStyle={[styles.page, compact && styles.pageCompact]}>
      <View style={styles.topBar}><Pressable accessibilityRole="button" onPress={back} style={styles.back}><Ionicons name="arrow-back" size={18} color={colors.muted} /><Text style={styles.backText}>Back to rooms</Text></Pressable><View style={styles.brand}><View style={styles.brandIcon}><Ionicons name="musical-notes" size={18} color={colors.onAccent} /></View><Text style={styles.brandText}>Music Room</Text></View></View>
      {deleted ? <View style={styles.state}><Ionicons name="alert-circle-outline" size={34} color={colors.accent} /><Text style={styles.stateTitle}>Room closed</Text><Text style={styles.muted}>This room was deleted by the host.</Text><Action label="Back to rooms" onPress={back} /></View> : loading ? <View style={styles.state}><ActivityIndicator size="large" color={colors.accent} /><Text style={styles.muted}>Loading queue...</Text></View> : loadError || !event ? <View style={styles.state}><Text style={styles.stateTitle}>Could not load room</Text><Text style={styles.muted}>{loadError || 'Room unavailable.'}</Text><Action label="Retry" onPress={() => void loadState()} /></View> : <>
        <View style={[styles.roomHeader, compact && styles.roomHeaderCompact]}><View style={styles.roomHeading}><Text style={styles.eyebrow}>MUSIC ROOM</Text><Text style={styles.title}>{event.title}</Text><View style={styles.metaRow}><View style={[styles.status, isOpen ? styles.statusOpen : styles.statusClosed]}><Text style={isOpen ? styles.statusOpenText : styles.statusClosedText}>{isOpen ? '● LIVE QUEUE' : 'CLOSED'}</Text></View><Text style={styles.metaText}>{event.visibility} · {event.votingLicense.replace('_', ' ')}</Text></View>{event.description ? <Text style={styles.description}>{event.description}</Text> : null}</View><View style={styles.headerActions}>{isOwner ? <Action label="Settings" icon="settings-outline" onPress={() => setSettingsOpen(true)} /> : null}{isOwner ? <Action label="Invite" icon="person-add-outline" onPress={() => void openInvite()} /> : null}<Action label="Suggest a Song" icon="add" primary disabled={!isOpen} onPress={() => setPickerOpen(true)} /></View></View>
        {actionError ? <View accessibilityRole="alert" style={styles.errorBox}><Ionicons name="alert-circle-outline" size={18} color={colors.danger} /><Text style={styles.errorText}>{actionError}</Text><Pressable accessibilityRole="button" accessibilityLabel="Dismiss error" onPress={() => setActionError(null)}><Ionicons name="close" size={18} color={colors.danger} /></Pressable></View> : null}
        {event.votingLicense === 'GEO_TEMPORAL' ? <View style={styles.geoCard}><View style={styles.geoTitleRow}><Ionicons name="navigate-circle-outline" size={20} color={colors.accent} /><Text style={styles.geoTitle}>Venue Geofence</Text></View><Text style={styles.geoText}>{geo?.statusMessage} · {geo?.timeMessage}</Text><Action label={locating ? 'Updating GPS...' : 'Update GPS'} icon="locate-outline" disabled={locating} onPress={() => void updateLocation()} /></View> : null}
        <View style={styles.nowCard}><View style={styles.nowHeader}><View style={styles.nowLabelRow}><Ionicons name="volume-high" size={17} color={colors.accent} /><Text style={styles.nowLabel}>NOW PLAYING</Text></View>{isOwner ? <Action label={busy === 'advance' ? 'Loading...' : 'Next Track'} icon="play-forward" disabled={!!busy} onPress={() => void runAction('advance', () => advancePlayback(eventId, event.playbackVersion))} /> : null}</View>{currentTrack ? <View style={styles.nowTrack}><LinearGradient colors={trackGradient(currentTrack.id)} style={styles.nowArt}><Ionicons name="musical-note" size={27} color={colors.text} /></LinearGradient><View style={styles.trackInfo}><Text numberOfLines={1} style={styles.nowTitle}>{currentTrack.title}</Text><Text numberOfLines={1} style={styles.artist}>{currentTrack.artist || 'Unknown Artist'}</Text></View>{currentTrack.sourceUrl ? <Action label={isPlayingTrack(currentTrack) ? 'Pause' : 'Listen'} icon={isPlayingTrack(currentTrack) ? 'pause' : 'play'} primary onPress={() => play(currentTrack)} /> : null}</View> : <View style={styles.nowEmpty}><Text style={styles.muted}>No track currently playing.</Text>{isOwner && tracks.length > 0 ? <Text style={styles.nowHint}>Use Next Track to play the top voted song.</Text> : null}</View>}</View>
        <View style={styles.queueHeader}><View><Text style={styles.queueTitle}>Up Next ({tracks.length})</Text><Text style={styles.queueHint}>Ranked by votes</Text></View></View>
        {tracks.length ? <View style={styles.list}>{tracks.map((track, index) => <View key={track.id} style={styles.trackCard}><Text style={[styles.rank, index === 0 && styles.rankFirst]}>#{index + 1}</Text><LinearGradient colors={trackGradient(track.id)} style={styles.trackArt}><Ionicons name="musical-note" size={18} color={colors.text} /></LinearGradient><View style={styles.trackInfo}><Text numberOfLines={1} style={styles.trackTitle}>{track.title}</Text><Text numberOfLines={1} style={styles.artist}>{track.artist || 'Community Suggestion'}</Text></View><View style={styles.trackActions}>{track.sourceUrl ? <Pressable accessibilityRole="button" accessibilityLabel={`${isPlayingTrack(track) ? 'Pause' : 'Play'} ${track.title}`} onPress={() => play(track)} style={styles.iconButton}><Ionicons name={isPlayingTrack(track) ? 'pause' : 'play'} size={17} color={colors.accent} /></Pressable> : null}<Pressable accessibilityRole="button" accessibilityLabel={`${track.hasVoted ? 'Withdraw vote for' : 'Vote for'} ${track.title}`} accessibilityState={{ selected: !!track.hasVoted }} disabled={!!busy} onPress={() => void toggleVote(track)} style={[styles.vote, track.hasVoted && styles.voteActive, !!busy && styles.disabled]}><Ionicons name="arrow-up" size={16} color={track.hasVoted ? colors.onAccent : colors.accent} /><Text style={[styles.voteText, track.hasVoted && styles.voteTextActive]}>{track.voteCount}</Text></Pressable>{isOwner ? <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${track.title}`} disabled={!!busy} onPress={() => void runAction(track.id, () => removeTrack(eventId, track.id))} style={styles.iconButton}><Ionicons name="trash-outline" size={18} color={colors.danger} /></Pressable> : null}</View></View>)}</View> : <View style={styles.empty}><Ionicons name="musical-notes-outline" size={32} color={colors.accent} /><Text style={styles.emptyTitle}>Queue is empty</Text><Text style={styles.muted}>Suggest a song to kick off the voting!</Text>{isOpen ? <Action label="Suggest a Song" icon="add" primary onPress={() => setPickerOpen(true)} /> : null}</View>}
      </>}
    </ScrollView>
    <TrackPickerModal visible={pickerOpen && !deleted} onClose={() => setPickerOpen(false)} title="Suggest a Song" submitLabel="Add to Queue" onSelectTrack={async (track: SelectedTrackPayload) => { if (!eventId) return; await runAction('suggest', () => suggestTrack(eventId, track)); }} />
    <Modal visible={inviteOpen && !deleted} transparent animationType="fade" onRequestClose={() => setInviteOpen(false)}>
      <View style={styles.backdrop}>
        <View style={styles.dialog}>
          <View style={styles.dialogHeader}>
            <View><Text style={styles.dialogTitle}>Invite to Room</Text><Text style={styles.dialogSubtitle}>Find people by username or invite your friends.</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close invitations" onPress={() => setInviteOpen(false)} style={styles.iconButton}><Ionicons name="close" size={22} color={colors.text} /></Pressable>
          </View>
          {inviteError ? <Text accessibilityRole="alert" style={styles.inviteError}>{inviteError}</Text> : null}
          {inviteMessage ? <Text style={styles.inviteSuccess}>{inviteMessage}</Text> : null}
          <ScrollView style={styles.dialogScroll} contentContainerStyle={styles.dialogBody} keyboardShouldPersistTaps="handled">
            <Text style={styles.inputLabel}>Search by username</Text>
            <TextInput accessibilityLabel="Search by username" style={styles.input} placeholder="Enter at least 2 characters" placeholderTextColor={colors.muted} value={inviteQuery} onChangeText={(value) => { setInviteQuery(value); setSearchResults([]); setSearching(value.trim().length >= 2); setInviteError(null); }} autoCapitalize="none" autoCorrect={false} />
            {inviteQuery.trim().length >= 2 ? (
              searching ? <ActivityIndicator color={colors.accent} /> : searchResults.length ? searchResults.map((person) => (
                <View key={person.id} style={styles.friendRow}><Avatar name={person.username} size={40} /><Text style={styles.friendName}>@{person.username}</Text><Action label={invited[person.id] ? 'Invited' : busy === person.id ? 'Sending...' : 'Invite'} disabled={!!busy || !!invited[person.id]} onPress={() => void sendInvite(person.id)} /></View>
              )) : inviteError ? null : <Text style={styles.muted}>No users found.</Text>
            ) : (
              <>
                <Text style={styles.inputLabel}>Your Friends</Text>
                {loadingFriends ? <ActivityIndicator color={colors.accent} /> : friends.length ? friends.map((friend) => (
                  <View key={friend.id} style={styles.friendRow}><Avatar name={friend.username} size={40} /><Text style={styles.friendName}>@{friend.username || 'user'}</Text><Action label={invited[friend.id] ? 'Invited' : busy === friend.id ? 'Sending...' : 'Invite'} disabled={!!busy || !!invited[friend.id]} onPress={() => void sendInvite(friend.id)} /></View>
                )) : <Text style={styles.muted}>No friends yet. Search by username to invite someone.</Text>}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
    {event && <ResourceSettingsModal visible={settingsOpen} resource={{ type: 'room', value: event }} onClose={() => setSettingsOpen(false)} onSaved={() => void loadState(true)} />}
    <MiniPlayer />
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { width: '100%', maxWidth: 1288, alignSelf: 'center', paddingHorizontal: 24, paddingBottom: 80 },
  pageCompact: { paddingHorizontal: 18 },
  topBar: { minHeight: 86, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: '#292929', gap: 12 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8 },
  backText: { color: colors.muted, fontSize: 13 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: colors.accent },
  brandText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  roomHeader: { paddingTop: 38, paddingBottom: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 20 },
  roomHeaderCompact: { alignItems: 'flex-start', flexWrap: 'wrap' },
  roomHeading: { flex: 1, minWidth: 200, gap: 8 },
  eyebrow: { color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.text, fontSize: 32, fontWeight: '700' },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  metaText: { color: colors.muted, fontSize: 12 },
  description: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  status: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  statusOpen: { backgroundColor: 'rgba(74,222,128,0.12)' },
  statusClosed: { backgroundColor: colors.surface2 },
  statusOpenText: { color: colors.success, fontSize: 10, fontWeight: '700' },
  statusClosedText: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  action: { minHeight: 41, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 15, borderRadius: 999, borderWidth: 1, borderColor: colors.surface2, backgroundColor: colors.surface },
  actionPrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
  actionText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  actionTextPrimary: { color: colors.onAccent },
  hover: { opacity: 0.85 },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  state: { minHeight: 300, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  stateTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 13, marginBottom: 16, borderRadius: 11, backgroundColor: 'rgba(255,107,107,0.1)' },
  errorText: { color: colors.danger, flex: 1, fontSize: 13 },
  geoCard: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: 'rgba(255,176,32,0.2)', borderRadius: 14, backgroundColor: 'rgba(255,176,32,0.05)' },
  geoTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  geoTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  geoText: { flex: 1, minWidth: 180, color: colors.muted, fontSize: 12, lineHeight: 18 },
  nowCard: { borderWidth: 1, borderColor: '#3b3429', borderRadius: 18, backgroundColor: '#191815', padding: 22, gap: 20 },
  nowHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  nowLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nowLabel: { color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 1.1 },
  nowTrack: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 },
  nowArt: { width: 76, height: 76, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  trackInfo: { flex: 1, minWidth: 100, gap: 5 },
  nowTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  artist: { color: colors.muted, fontSize: 13 },
  nowEmpty: { paddingVertical: 20, gap: 6 },
  nowHint: { color: colors.accent, fontSize: 12 },
  queueHeader: { marginTop: 36, marginBottom: 16 },
  queueTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  queueHint: { color: colors.muted, fontSize: 12, marginTop: 4 },
  list: { gap: 10 },
  trackCard: { minHeight: 82, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14, padding: 14, borderWidth: 1, borderColor: colors.surface2, borderRadius: 14, backgroundColor: '#161616' },
  rank: { width: 26, color: colors.muted, fontSize: 13, fontWeight: '700' },
  rankFirst: { color: colors.accent },
  trackArt: { width: 48, height: 48, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  trackTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  trackActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconButton: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  vote: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,176,32,0.3)', backgroundColor: 'rgba(255,176,32,0.08)' },
  voteActive: { backgroundColor: colors.accent },
  voteText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  voteTextActive: { color: colors.onAccent },
  empty: { minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, borderWidth: 1, borderColor: colors.surface2, borderRadius: 15, backgroundColor: '#161616' },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.74)' },
  dialog: { width: '100%', maxWidth: 520, maxHeight: '90%', borderWidth: 1, borderColor: colors.surface2, borderRadius: 18, backgroundColor: '#171716', overflow: 'hidden' },
  dialogHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 20, borderBottomWidth: 1, borderColor: colors.surface2 },
  dialogTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  dialogSubtitle: { color: colors.muted, fontSize: 12, marginTop: 5 },
  dialogScroll: { flexGrow: 0, flexShrink: 1 },
  dialogBody: { padding: 20, gap: 12 },
  inputLabel: { color: colors.text, fontSize: 13, fontWeight: '700' },
  input: { minHeight: 45, borderWidth: 1, borderColor: colors.surface2, borderRadius: 10, backgroundColor: '#22211e', color: colors.text, fontSize: 14, paddingHorizontal: 12 },
  friendRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  friendName: { flex: 1, color: colors.text, fontSize: 13, fontWeight: '600' },
  dialogDivider: { height: 1, backgroundColor: colors.surface2, marginVertical: 5 },
  inviteError: { color: colors.danger, fontSize: 12, paddingHorizontal: 20, paddingTop: 12 },
  inviteSuccess: { color: colors.success, fontSize: 12, paddingHorizontal: 20, paddingTop: 12 },
});
