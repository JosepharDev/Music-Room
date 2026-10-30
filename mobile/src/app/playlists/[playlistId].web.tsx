import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { addTrackToPlaylist, deletePlaylist, getPlaylist, inviteToPlaylist, moveTrackPosition, removeTrackFromPlaylist, type Playlist, type PlaylistTrack } from '@/api/playlists';
import { getFriends, type FriendItem } from '@/api/friends';
import { Avatar } from '@/components/Avatar';
import { MiniPlayer } from '@/components/MiniPlayer';
import { ResourceSettingsModal } from '@/components/ResourceSettingsModal';
import { OfflineBanner } from '@/components/OfflineBanner';
import { TrackPickerModal, type SelectedTrackPayload } from '@/components/TrackPickerModal';
import { colors } from '@/constants/theme';
import { useAudioPlayer } from '@/lib/audioPlayer';
import { useOfflineStore } from '@/lib/offlineStore';
import { joinPlaylistRoom, leavePlaylistRoom, onPlaylistDeleted, onPlaylistUpdated } from '@/lib/realtime';
import { useAuth } from '@/store/auth';

const GRADIENTS: [string, string][] = [['#8b5cf6', '#ec4899'], ['#3b82f6', '#10b981'], ['#ffb020', '#f43f5e'], ['#06b6d4', '#3b82f6'], ['#f97316', '#eab308']];

function trackGradient(id: string): [string, string] {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (hash << 5) - hash + id.charCodeAt(index);
  return GRADIENTS[Math.abs(hash) % GRADIENTS.length];
}

function Action({ label, icon, onPress, primary = false, danger = false, disabled = false }: { label: string; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void; primary?: boolean; danger?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={({ hovered, pressed }) => [styles.action, primary && styles.actionPrimary, danger && styles.actionDanger, hovered && styles.hover, pressed && styles.pressed, disabled && styles.disabled]}>{icon ? <Ionicons name={icon} size={16} color={primary ? colors.onAccent : danger ? colors.danger : colors.text} /> : null}<Text style={[styles.actionText, primary && styles.actionTextPrimary, danger && styles.actionTextDanger]}>{label}</Text></Pressable>;
}

export default function PlaylistDetailWeb() {
  const router = useRouter();
  const { playlistId } = useLocalSearchParams<{ playlistId: string }>();
  const { width } = useWindowDimensions();
  const compact = width < 760;
  const userId = useAuth((state) => state.user?.id);
  const { currentTrack: audioTrack, isPlaying, playTrack } = useAudioPlayer();
  const downloadedTracks = useOfflineStore((state) => state.downloadedTracks);
  const downloading = useOfflineStore((state) => state.downloadingMap);
  const downloadTrack = useOfflineStore((state) => state.downloadTrack);
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [tracks, setTracks] = useState<PlaylistTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [invited, setInvited] = useState<Record<string, boolean>>({});
  const [inviteId, setInviteId] = useState('');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteMessage, setInviteMessage] = useState<string | null>(null);

  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/playlists');
  };

  const loadData = useCallback(async (background = false) => {
    if (!playlistId) { setLoadError('Playlist ID is missing.'); setLoading(false); return; }
    if (!background) setLoading(true);
    try {
      const data = await getPlaylist(playlistId);
      setPlaylist(data.playlist);
      setTracks(data.tracks || []);
      setLoadError(null);
    } catch (cause) {
      if (!background) setLoadError(cause instanceof Error ? cause.message : 'Could not load playlist.');
    } finally { if (!background) setLoading(false); }
  }, [playlistId]);

  useEffect(() => {
    if (!playlistId) return;
    void loadData();
    void joinPlaylistRoom(playlistId);
    const unsubscribeUpdate = onPlaylistUpdated((payload) => { if (payload.playlistId === playlistId) void loadData(true); });
    const unsubscribeDelete = onPlaylistDeleted((payload) => { if (payload.id === playlistId) setDeleted(true); });
    return () => { unsubscribeUpdate(); unsubscribeDelete(); leavePlaylistRoom(playlistId); };
  }, [playlistId, loadData]);

  const runAction = async (key: string, operation: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(key);
    setActionError(null);
    try { await operation(); await loadData(true); }
    catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Could not complete this action.'); await loadData(true); }
    finally { setBusy(null); }
  };

  const moveTrack = (track: PlaylistTrack, position: number) => {
    if (!playlist || !playlistId || position < 0 || position >= tracks.length) return;
    void runAction(track.id, () => moveTrackPosition(playlistId, track.id, position, playlist.version));
  };

  const openInvite = async () => {
    setInviteOpen(true);
    setInviteError(null);
    setInviteMessage(null);
    setLoadingFriends(true);
    try { setFriends((await getFriends()).friends || []); }
    catch (cause) { setInviteError(cause instanceof Error ? cause.message : 'Could not load friends.'); }
    finally { setLoadingFriends(false); }
  };

  const sendInvite = async (id: string) => {
    if (!playlistId || busy) return;
    if (!id.trim()) { setInviteError('Please enter a user ID.'); return; }
    setBusy(id);
    setInviteError(null);
    setInviteMessage(null);
    try {
      await inviteToPlaylist(playlistId, id.trim());
      setInvited((previous) => ({ ...previous, [id.trim()]: true }));
      setInviteId('');
      setInviteMessage('Invitation sent successfully.');
    } catch (cause) { setInviteError(cause instanceof Error ? cause.message : 'Could not send invitation.'); }
    finally { setBusy(null); }
  };

  const confirmDelete = async () => {
    if (!playlistId || busy) return;
    setBusy('delete');
    setActionError(null);
    try { await deletePlaylist(playlistId); setDeleteOpen(false); router.replace('/(tabs)/playlists'); }
    catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Could not delete playlist.'); }
    finally { setBusy(null); }
  };

  const download = async (track: PlaylistTrack) => {
    if (!track.sourceUrl) return;
    setActionError(null);
    const success = await downloadTrack({ id: track.id, title: track.title, artist: track.artist || 'Unknown Artist', duration: track.durationSeconds || 180, streamUrl: track.sourceUrl });
    if (!success) setActionError('Could not download this track. Please try again.');
  };

  const isOwner = !!userId && playlist?.ownerId === userId;
  const canEdit = playlist?.canEdit ?? (isOwner || playlist?.editLicense === 'OPEN');
  const isPlayingTrack = (track: PlaylistTrack) => !!track.sourceUrl && audioTrack?.sourceUrl === track.sourceUrl && isPlaying;

  return <View style={styles.root}>
    <OfflineBanner />
    <ScrollView contentContainerStyle={[styles.page, compact && styles.pageCompact]}>
      <View style={styles.topBar}><Pressable accessibilityRole="button" onPress={back} style={styles.back}><Ionicons name="arrow-back" size={18} color={colors.muted} /><Text style={styles.backText}>Back to playlists</Text></Pressable><View style={styles.brand}><View style={styles.brandIcon}><Ionicons name="musical-notes" size={18} color={colors.onAccent} /></View><Text style={styles.brandText}>Music Room</Text></View></View>
      {deleted ? <View style={styles.state}><Ionicons name="alert-circle-outline" size={34} color={colors.accent} /><Text style={styles.stateTitle}>Playlist deleted</Text><Text style={styles.muted}>This playlist was deleted by the owner.</Text><Action label="Back to playlists" onPress={back} /></View> : loading ? <View style={styles.state}><ActivityIndicator size="large" color={colors.accent} /><Text style={styles.muted}>Loading tracks...</Text></View> : loadError || !playlist ? <View style={styles.state}><Text style={styles.stateTitle}>Could not load playlist</Text><Text style={styles.muted}>{loadError || 'Playlist unavailable.'}</Text><Action label="Retry" onPress={() => void loadData()} /></View> : <>
        <View style={[styles.playlistHeader, compact && styles.headerCompact]}><LinearGradient colors={trackGradient(playlist.id)} style={styles.cover}><Ionicons name="disc" size={36} color={colors.text} /></LinearGradient><View style={styles.heading}><Text style={styles.eyebrow}>PLAYLIST</Text><Text style={styles.title}>{playlist.title}</Text>{playlist.description ? <Text style={styles.description}>{playlist.description}</Text> : null}<View style={styles.metaRow}><View style={styles.badge}><Ionicons name={playlist.visibility === 'PUBLIC' ? 'globe-outline' : 'lock-closed-outline'} size={14} color={colors.muted} /><Text style={styles.metaText}>{playlist.visibility}</Text></View><View style={styles.badge}><Ionicons name={playlist.editLicense === 'OPEN' ? 'people-outline' : 'shield-outline'} size={14} color={colors.accent} /><Text style={styles.editText}>{playlist.editLicense === 'OPEN' ? 'Open Edit' : 'Invited Only'}</Text></View><Text style={styles.metaText}>{tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} · v{playlist.version}</Text></View></View><View style={styles.headerActions}>{isOwner ? <Action label="Settings" icon="settings-outline" onPress={() => setSettingsOpen(true)} /> : null}{isOwner ? <Action label="Invite" icon="person-add-outline" onPress={() => void openInvite()} /> : null}{canEdit ? <Action label="Add Song" icon="add" primary onPress={() => setPickerOpen(true)} /> : null}{isOwner ? <Action label="Delete" icon="trash-outline" danger onPress={() => { setActionError(null); setDeleteOpen(true); }} /> : null}</View></View>
        {actionError ? <View accessibilityRole="alert" style={styles.errorBox}><Ionicons name="alert-circle-outline" size={18} color={colors.danger} /><Text style={styles.errorText}>{actionError}</Text><Pressable accessibilityRole="button" accessibilityLabel="Dismiss error" onPress={() => setActionError(null)}><Ionicons name="close" size={18} color={colors.danger} /></Pressable></View> : null}
        <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Tracks ({tracks.length})</Text>{canEdit ? <Text style={styles.hint}>Use arrows to reorder</Text> : null}</View>
        {tracks.length ? <View style={styles.list}>{tracks.map((track, index) => { const downloaded = downloadedTracks.some((item) => item.id === track.id); return <View key={track.id} style={[styles.trackCard, isPlayingTrack(track) && styles.trackPlaying]}><Text style={styles.rank}>#{index + 1}</Text><Pressable accessibilityRole="button" accessibilityLabel={`${isPlayingTrack(track) ? 'Pause' : 'Play'} ${track.title}`} disabled={!track.sourceUrl} onPress={() => { if (track.sourceUrl) void playTrack({ id: track.id, title: track.title, artist: track.artist || undefined, sourceUrl: track.sourceUrl }); }}><LinearGradient colors={trackGradient(track.id)} style={styles.trackArt}><Ionicons name={isPlayingTrack(track) ? 'pause' : track.sourceUrl ? 'play' : 'musical-note'} size={18} color={colors.text} /></LinearGradient></Pressable><View style={styles.trackInfo}><Text numberOfLines={1} style={styles.trackTitle}>{track.title}</Text><Text numberOfLines={1} style={styles.artist}>{track.artist || 'Unknown Artist'}</Text></View><View style={styles.trackActions}>{track.sourceUrl ? <Pressable accessibilityRole="button" accessibilityLabel={downloaded ? `${track.title} downloaded` : `Download ${track.title}`} disabled={downloaded || !!downloading[track.id]} onPress={() => void download(track)} style={styles.iconButton}>{downloading[track.id] ? <ActivityIndicator size="small" color={colors.accent} /> : <Ionicons name={downloaded ? 'checkmark-circle' : 'cloud-download-outline'} size={19} color={downloaded ? colors.success : colors.muted} />}</Pressable> : null}{canEdit ? <><Pressable accessibilityRole="button" accessibilityLabel={`Move ${track.title} up`} disabled={index === 0 || !!busy} onPress={() => moveTrack(track, index - 1)} style={[styles.iconButton, (index === 0 || !!busy) && styles.disabled]}><Ionicons name="chevron-up" size={19} color={colors.text} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Move ${track.title} down`} disabled={index === tracks.length - 1 || !!busy} onPress={() => moveTrack(track, index + 1)} style={[styles.iconButton, (index === tracks.length - 1 || !!busy) && styles.disabled]}><Ionicons name="chevron-down" size={19} color={colors.text} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Remove ${track.title}`} disabled={!!busy} onPress={() => void runAction(track.id, () => removeTrackFromPlaylist(playlistId, track.id, playlist.version))} style={[styles.iconButton, !!busy && styles.disabled]}><Ionicons name="trash-outline" size={18} color={colors.danger} /></Pressable></> : null}</View></View>; })}</View> : <View style={styles.empty}><Ionicons name="musical-notes-outline" size={32} color={colors.accent} /><Text style={styles.emptyTitle}>Playlist is empty</Text><Text style={styles.muted}>Add songs to start collaborating on this playlist!</Text>{canEdit ? <Action label="Add First Song" icon="add" primary onPress={() => setPickerOpen(true)} /> : null}</View>}
      </>}
    </ScrollView>
    <TrackPickerModal visible={pickerOpen && !deleted} onClose={() => setPickerOpen(false)} title="Add Song to Playlist" submitLabel="Add to Playlist" onSelectTrack={async (track: SelectedTrackPayload) => { if (!playlistId || !playlist) return; await runAction('add', () => addTrackToPlaylist(playlistId, { ...track, expectedVersion: playlist.version })); }} />
    <Modal visible={inviteOpen && !deleted} transparent animationType="fade" onRequestClose={() => setInviteOpen(false)}><View style={styles.backdrop}><View style={styles.dialog}><View style={styles.dialogHeader}><View><Text style={styles.dialogTitle}>Invite Collaborators</Text><Text style={styles.dialogSubtitle}>Invite your friends to collaborate.</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close invitations" onPress={() => setInviteOpen(false)} style={styles.iconButton}><Ionicons name="close" size={22} color={colors.text} /></Pressable></View>{inviteError ? <Text accessibilityRole="alert" style={styles.inviteError}>{inviteError}</Text> : null}{inviteMessage ? <Text style={styles.inviteSuccess}>{inviteMessage}</Text> : null}<ScrollView style={styles.dialogScroll} contentContainerStyle={styles.dialogBody}><Text style={styles.inputLabel}>Your Friends</Text>{loadingFriends ? <ActivityIndicator color={colors.accent} /> : friends.length ? friends.map((friend) => <View key={friend.id} style={styles.friendRow}><Avatar name={friend.username} size={40} /><Text style={styles.friendName}>@{friend.username || 'user'}</Text><Action label={invited[friend.id] ? 'Invited' : busy === friend.id ? 'Sending...' : 'Invite'} disabled={!!busy || !!invited[friend.id]} onPress={() => void sendInvite(friend.id)} /></View>) : <Text style={styles.muted}>No friends found. You can invite someone by user ID.</Text>}<View style={styles.dialogDivider} /><Text style={styles.inputLabel}>Invite by User ID</Text><TextInput accessibilityLabel="User ID" style={styles.input} placeholder="Enter user ID" placeholderTextColor={colors.muted} value={inviteId} onChangeText={setInviteId} autoCapitalize="none" /><Action label={busy === inviteId ? 'Sending...' : 'Send invitation'} primary disabled={!!busy || !inviteId.trim()} onPress={() => void sendInvite(inviteId)} /></ScrollView></View></View></Modal>
    <Modal visible={deleteOpen && !deleted} transparent animationType="fade" onRequestClose={() => { if (!busy) setDeleteOpen(false); }}><View style={styles.backdrop}><View style={styles.confirmDialog}><Ionicons name="trash-outline" size={27} color={colors.danger} /><Text style={styles.dialogTitle}>Delete playlist?</Text><Text style={styles.confirmText}>Are you sure you want to permanently delete this playlist?</Text>{actionError ? <Text accessibilityRole="alert" style={styles.inviteError}>{actionError}</Text> : null}<View style={styles.confirmActions}><Action label="Cancel" disabled={!!busy} onPress={() => setDeleteOpen(false)} /><Action label={busy === 'delete' ? 'Deleting...' : 'Delete'} danger disabled={!!busy} onPress={() => void confirmDelete()} /></View></View></View></Modal>
    {playlist && <ResourceSettingsModal visible={settingsOpen} resource={{ type: 'playlist', value: playlist }} onClose={() => setSettingsOpen(false)} onSaved={() => void loadData(true)} />}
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
  playlistHeader: { paddingVertical: 36, flexDirection: 'row', alignItems: 'center', gap: 20 },
  headerCompact: { flexWrap: 'wrap', alignItems: 'flex-start' },
  cover: { width: 105, height: 105, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, minWidth: 160, gap: 8 },
  eyebrow: { color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.text, fontSize: 32, fontWeight: '700' },
  description: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { color: colors.muted, fontSize: 12 },
  editText: { color: colors.accent, fontSize: 12 },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  action: { minHeight: 41, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 15, borderRadius: 999, borderWidth: 1, borderColor: colors.surface2, backgroundColor: colors.surface },
  actionPrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
  actionDanger: { borderColor: 'rgba(255,107,107,0.3)', backgroundColor: 'rgba(255,107,107,0.08)' },
  actionText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  actionTextPrimary: { color: colors.onAccent },
  actionTextDanger: { color: colors.danger },
  hover: { opacity: 0.85 },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  state: { minHeight: 300, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  stateTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 13, marginBottom: 16, borderRadius: 11, backgroundColor: 'rgba(255,107,107,0.1)' },
  errorText: { color: colors.danger, flex: 1, fontSize: 13 },
  sectionHeader: { marginBottom: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sectionTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  hint: { color: colors.muted, fontSize: 12 },
  list: { gap: 10 },
  trackCard: { minHeight: 82, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14, padding: 14, borderWidth: 1, borderColor: colors.surface2, borderRadius: 14, backgroundColor: '#161616' },
  trackPlaying: { borderColor: colors.accent },
  rank: { width: 26, color: colors.muted, fontSize: 13, fontWeight: '700' },
  trackArt: { width: 48, height: 48, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  trackInfo: { flex: 1, minWidth: 100, gap: 5 },
  trackTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  artist: { color: colors.muted, fontSize: 13 },
  trackActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconButton: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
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
  confirmDialog: { width: '100%', maxWidth: 410, alignItems: 'center', gap: 14, borderWidth: 1, borderColor: colors.surface2, borderRadius: 18, backgroundColor: '#171716', padding: 26 },
  confirmText: { color: colors.muted, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  confirmActions: { flexDirection: 'row', gap: 9 },
});
