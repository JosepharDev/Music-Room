import { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import { MiniPlayer } from '@/components/MiniPlayer';
import { colors } from '@/constants/theme';
import { useSafeBack } from '@/hooks/useSafeBack';
import { useAudioPlayer } from '@/lib/audioPlayer';
import { useOfflineStore, type DownloadedTrack } from '@/lib/offlineStore.web';

function Action({ label, icon, onPress, primary = false, danger = false, disabled = false }: { label: string; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void; primary?: boolean; danger?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={({ hovered, pressed }) => [styles.action, primary && styles.actionPrimary, danger && styles.actionDanger, hovered && styles.hover, pressed && styles.pressed, disabled && styles.disabled]}>{icon ? <Ionicons name={icon} size={16} color={primary ? colors.onAccent : danger ? colors.danger : colors.text} /> : null}<Text style={[styles.actionText, primary && styles.actionTextPrimary, danger && styles.actionTextDanger]}>{label}</Text></Pressable>;
}

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

export default function OfflineWeb() {
  const router = useRouter();
  const goBack = useSafeBack();
  const { width } = useWindowDimensions();
  const compact = width < 760;
  const isOnline = useOfflineStore((state) => state.isOnline);
  const simulatedOffline = useOfflineStore((state) => state.isSimulatedOffline);
  const toggleOffline = useOfflineStore((state) => state.toggleSimulatedOffline);
  const tracks = useOfflineStore((state) => state.downloadedTracks);
  const deleteDownload = useOfflineStore((state) => state.deleteDownload);
  const playDownloadedTrack = useOfflineStore((state) => state.playDownloadedTrack);
  const syncDownloads = useOfflineStore((state) => state.syncDownloads);
  const lastSync = useOfflineStore((state) => state.lastSyncAt);
  const currentTrack = useAudioPlayer((state) => state.currentTrack);
  const isPlaying = useAudioPlayer((state) => state.isPlaying);
  const togglePlayPause = useAudioPlayer((state) => state.togglePlayPause);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedTrack, setSelectedTrack] = useState<DownloadedTrack | null>(null);
  const [removing, setRemoving] = useState(false);
  const offline = !isOnline || simulatedOffline;
  const totalSize = tracks.reduce((total, track) => total + (track.fileSizeMb || 3.5), 0).toFixed(1);

  const sync = async () => {
    setSyncing(true);
    setNotice(null);
    try {
      const result = await syncDownloads();
      setNotice(`Synced: ${result.updated} verified, ${result.obsolete} obsolete.`);
    } catch { setNotice('Unable to sync downloads. Please try again.'); }
    finally { setSyncing(false); }
  };

  const play = async (track: DownloadedTrack) => {
    setNotice(null);
    try {
      if (currentTrack?.id === track.id) togglePlayPause();
      else await playDownloadedTrack(track);
    } catch { setNotice('Could not play this track.'); }
  };

  const remove = async () => {
    if (!selectedTrack || removing) return;
    setRemoving(true);
    setNotice(null);
    try { await deleteDownload(selectedTrack.id); setSelectedTrack(null); }
    catch { setNotice('Could not remove this download.'); setSelectedTrack(null); }
    finally { setRemoving(false); }
  };

  return <View style={styles.root}>
    <ScrollView contentContainerStyle={[styles.page, compact && styles.pageCompact]}>
      <View style={styles.topBar}><Pressable accessibilityRole="button" onPress={goBack} style={styles.back}><Ionicons name="arrow-back" size={18} color={colors.muted} /><Text style={styles.backText}>Back</Text></Pressable><View style={styles.brand}><View style={styles.brandIcon}><Ionicons name="musical-notes" size={18} color={colors.onAccent} /></View><Text style={styles.brandText}>Music Room</Text></View></View>
      <View style={[styles.header, compact && styles.headerCompact]}><View style={styles.heading}><Text style={styles.eyebrow}>YOUR SAVED MUSIC</Text><Text style={styles.title}>Offline Music</Text><Text style={styles.subtitle}>Listen to your downloaded tracks wherever you are.</Text></View><Action label={simulatedOffline ? 'Turn offline mode off' : 'Turn offline mode on'} icon={simulatedOffline ? 'cloud-offline-outline' : 'cloud-outline'} onPress={toggleOffline} /></View>
      <View style={styles.statusCard}><View style={styles.statusTop}><View style={styles.statusLead}><View style={[styles.dot, offline ? styles.dotOffline : styles.dotOnline]} /><Text style={styles.statusTitle}>{offline ? 'Offline Mode (Local Playback)' : 'Connected to Network'}</Text></View><Action label={syncing ? 'Syncing...' : 'Sync'} icon="sync" disabled={syncing || offline} onPress={() => void sync()} /></View><View style={styles.statusBottom}><Text style={styles.muted}>{tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} · {totalSize} MB cached</Text>{lastSync ? <Text style={styles.muted}>Last sync: {new Date(lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text> : null}</View>{notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}</View>
      <View style={styles.sectionHeader}><View style={styles.sectionLead}><Ionicons name="download-outline" size={20} color={colors.accent} /><Text style={styles.sectionTitle}>Downloaded tracks</Text></View><Text style={styles.count}>{tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}</Text></View>
      {tracks.length ? <View style={styles.list}>{tracks.map((track) => { const playing = currentTrack?.id === track.id && isPlaying; return <View key={track.id} style={[styles.trackCard, playing && styles.trackPlaying]}><Pressable accessibilityRole="button" accessibilityLabel={`${playing ? 'Pause' : 'Play'} ${track.title}`} onPress={() => void play(track)} style={styles.trackMain}><View style={styles.artwork}>{track.artworkUrl ? <Image source={{ uri: track.artworkUrl }} style={styles.artworkImage} /> : <Ionicons name="musical-notes" size={22} color={colors.accent} />}<View style={styles.playOverlay}><Ionicons name={playing ? 'pause' : 'play'} size={16} color={colors.text} /></View></View><View style={styles.trackInfo}><Text numberOfLines={1} style={[styles.trackTitle, playing && styles.trackTitlePlaying]}>{track.title}</Text><Text numberOfLines={1} style={styles.trackArtist}>{track.artist} · {formatDuration(track.duration)}</Text><View style={styles.downloaded}><Ionicons name="checkmark-circle" size={13} color={colors.success} /><Text style={styles.downloadedText}>Downloaded{track.fileSizeMb ? ` (${track.fileSizeMb} MB)` : ''}</Text></View></View></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Remove download ${track.title}`} onPress={() => setSelectedTrack(track)} style={styles.removeButton}><Ionicons name="trash-outline" size={19} color={colors.danger} /></Pressable></View>; })}</View> : <View style={styles.empty}><View style={styles.emptyIcon}><Ionicons name="download-outline" size={26} color={colors.accent} /></View><Text style={styles.emptyTitle}>No downloaded tracks</Text><Text style={styles.emptyText}>Save songs while online to enjoy uninterrupted playback when you have no connection.</Text><Action label="Explore Music" icon="arrow-forward" primary onPress={() => router.push('/(tabs)')} /></View>}
    </ScrollView>
    <Modal visible={selectedTrack !== null} transparent animationType="fade" onRequestClose={() => { if (!removing) setSelectedTrack(null); }}><View style={styles.backdrop}><View style={styles.dialog}><Ionicons name="trash-outline" size={26} color={colors.danger} /><Text style={styles.dialogTitle}>Remove download?</Text><Text style={styles.dialogText}>Remove {selectedTrack?.title} from your downloaded music?</Text><View style={styles.dialogActions}><Action label="Cancel" disabled={removing} onPress={() => setSelectedTrack(null)} /><Action label={removing ? 'Removing...' : 'Remove'} danger disabled={removing} onPress={() => void remove()} /></View></View></View></Modal>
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
  header: { paddingVertical: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 20 },
  headerCompact: { alignItems: 'flex-start', flexWrap: 'wrap' },
  heading: { gap: 7 },
  eyebrow: { color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.text, fontSize: 32, fontWeight: '700' },
  subtitle: { color: colors.muted, fontSize: 15 },
  action: { minHeight: 41, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 15, borderRadius: 999, borderWidth: 1, borderColor: colors.surface2, backgroundColor: colors.surface },
  actionPrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
  actionDanger: { borderColor: 'rgba(255,107,107,0.3)', backgroundColor: 'rgba(255,107,107,0.08)' },
  actionText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  actionTextPrimary: { color: colors.onAccent },
  actionTextDanger: { color: colors.danger },
  hover: { opacity: 0.85 },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
  statusCard: { borderWidth: 1, borderColor: colors.surface2, borderRadius: 16, backgroundColor: '#191815', padding: 20, gap: 14 },
  statusTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  statusLead: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1, minWidth: 180 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  dotOffline: { backgroundColor: colors.accent },
  dotOnline: { backgroundColor: colors.success },
  statusTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  statusBottom: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  notice: { color: colors.accent, fontSize: 12 },
  sectionHeader: { marginTop: 36, marginBottom: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sectionLead: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sectionTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  count: { color: colors.muted, fontSize: 12 },
  list: { gap: 10 },
  trackCard: { minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderWidth: 1, borderColor: colors.surface2, borderRadius: 14, backgroundColor: '#161616' },
  trackPlaying: { borderColor: colors.accent },
  trackMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14 },
  artwork: { width: 52, height: 52, overflow: 'hidden', borderRadius: 11, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  artworkImage: { width: '100%', height: '100%' },
  playOverlay: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.3)', alignItems: 'center', justifyContent: 'center' },
  trackInfo: { flex: 1, minWidth: 0, gap: 4 },
  trackTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  trackTitlePlaying: { color: colors.accent },
  trackArtist: { color: colors.muted, fontSize: 12 },
  downloaded: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  downloadedText: { color: colors.success, fontSize: 11 },
  removeButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  empty: { minHeight: 250, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, borderWidth: 1, borderColor: colors.surface2, borderRadius: 15, backgroundColor: '#161616' },
  emptyIcon: { width: 54, height: 54, borderRadius: 17, backgroundColor: 'rgba(255,176,32,0.1)', alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  emptyText: { color: colors.muted, fontSize: 13, lineHeight: 20, textAlign: 'center', maxWidth: 400 },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.74)' },
  dialog: { width: '100%', maxWidth: 410, alignItems: 'center', gap: 14, borderWidth: 1, borderColor: colors.surface2, borderRadius: 18, backgroundColor: '#171716', padding: 26 },
  dialogTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  dialogText: { color: colors.muted, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  dialogActions: { flexDirection: 'row', gap: 9 },
});
