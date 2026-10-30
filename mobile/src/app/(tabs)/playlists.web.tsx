import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';

import { getPlaylists, type Playlist } from '@/api/playlists';
import { OfflineBanner } from '@/components/OfflineBanner';
import { colors } from '@/constants/theme';
import { useAuth } from '@/store/auth';

type Filter = 'all' | 'mine' | 'public' | 'open';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'mine', label: 'My Playlists' },
  { key: 'public', label: 'Public' },
  { key: 'open', label: 'Open to Edit' },
];

const GRADIENTS: [string, string][] = [
  ['#8b5cf6', '#ec4899'],
  ['#3b82f6', '#10b981'],
  ['#ffb020', '#f43f5e'],
  ['#06b6d4', '#3b82f6'],
  ['#f97316', '#eab308'],
];

function getGradient(id: string): [string, string] {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash << 5) - hash + id.charCodeAt(index);
  }
  return GRADIENTS[Math.abs(hash) % GRADIENTS.length];
}

export default function PlaylistsWeb() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const compact = width < 720;
  const currentUserId = useAuth((state) => state.user?.id);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPlaylists = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPlaylists(await getPlaylists());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load playlists');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    let mounted = true;
    setLoading(true);
    setError(null);
    getPlaylists()
      .then((data) => { if (mounted) setPlaylists(data); })
      .catch((cause: unknown) => {
        if (mounted) setError(cause instanceof Error ? cause.message : 'Failed to load playlists');
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []));

  const filteredPlaylists = playlists.filter((playlist) => {
    if (filter === 'mine') return playlist.ownerId === currentUserId;
    if (filter === 'public') return playlist.visibility === 'PUBLIC';
    if (filter === 'open') return playlist.editLicense === 'OPEN';
    return true;
  });

  const createPlaylist = () => router.push('/playlists/new' as never);

  return (
    <View style={styles.root}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={[styles.page, compact && styles.pageCompact]}>
        <View style={[styles.header, compact && styles.headerCompact]}>
          <View style={styles.headingCopy}>
            <Text style={styles.eyebrow}>MAKE THE MUSIC YOURS</Text>
            <Text style={styles.title}>Playlists</Text>
            <Text style={styles.subtitle}>Collaborate & reorder tracks</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={createPlaylist} style={({ hovered, pressed }) => [styles.createButton, hovered && styles.hover, pressed && styles.pressed]}>
            <Ionicons name="add" size={20} color={colors.onAccent} />
            <Text style={styles.createButtonText}>Create a playlist</Text>
          </Pressable>
        </View>

        <View style={styles.filters}>
          {FILTERS.map((item) => {
            const active = filter === item.key;
            return (
              <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => setFilter(item.key)} style={({ hovered }) => [styles.filter, active && styles.filterActive, hovered && !active && styles.filterHover]}>
                <Text style={[styles.filterText, active && styles.filterTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="list-outline" size={21} color={colors.accent} />
            <Text style={styles.sectionTitle}>{filter === 'all' ? 'All Playlists' : FILTERS.find((item) => item.key === filter)?.label}</Text>
          </View>
          {!loading && !error ? <Text style={styles.count}>{filteredPlaylists.length} {filteredPlaylists.length === 1 ? 'playlist' : 'playlists'}</Text> : null}
        </View>

        {loading ? (
          <View style={styles.state}><ActivityIndicator size="large" color={colors.accent} /><Text style={styles.stateBody}>Loading playlists...</Text></View>
        ) : error ? (
          <View style={styles.state}><Ionicons name="alert-circle-outline" size={34} color={colors.danger} /><Text style={styles.stateTitle}>Could not load playlists</Text><Text style={styles.stateBody}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void loadPlaylists()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry</Text></Pressable></View>
        ) : filteredPlaylists.length === 0 ? (
          <View style={styles.state}><View style={styles.emptyIcon}><Ionicons name="musical-notes-outline" size={26} color={colors.accent} /></View><Text style={styles.stateTitle}>No playlists found</Text><Text style={styles.stateBody}>Create collaborative playlists with friends and reorder tracks together.</Text><Pressable accessibilityRole="button" onPress={createPlaylist} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Create a playlist</Text><Ionicons name="arrow-forward" size={15} color={colors.accent} /></Pressable></View>
        ) : (
          <View style={styles.playlistList}>
            {filteredPlaylists.map((playlist) => (
              <Pressable key={playlist.id} accessibilityRole="button" accessibilityLabel={`Open playlist ${playlist.title}`} onPress={() => router.push({ pathname: '/playlists/[playlistId]', params: { playlistId: playlist.id } } as never)} style={({ hovered, pressed }) => [styles.card, compact && styles.cardCompact, hovered && styles.cardHover, pressed && styles.pressed]}>
                <LinearGradient colors={getGradient(playlist.id)} style={styles.cover}><Ionicons name="disc" size={28} color={colors.text} /></LinearGradient>
                <View style={styles.cardBody}>
                  <View style={styles.titleRow}><Text numberOfLines={1} style={styles.cardTitle}>{playlist.title}</Text>{playlist.ownerId === currentUserId ? <View style={styles.ownerBadge}><Text style={styles.ownerText}>Owner</Text></View> : null}</View>
                  {playlist.description ? <Text numberOfLines={2} style={styles.description}>{playlist.description}</Text> : null}
                  <View style={styles.badges}>
                    <View style={styles.badge}><Ionicons name={playlist.visibility === 'PUBLIC' ? 'globe-outline' : 'lock-closed-outline'} size={13} color={colors.muted} /><Text style={styles.badgeText}>{playlist.visibility}</Text></View>
                    <View style={styles.badge}><Ionicons name={playlist.editLicense === 'OPEN' ? 'people-outline' : 'shield-outline'} size={13} color={colors.accent} /><Text style={styles.editText}>{playlist.editLicense === 'OPEN' ? 'Open Edit' : 'Invited Only'}</Text></View>
                    <View style={styles.badge}><Text style={styles.badgeText}>v{playlist.version}</Text></View>
                  </View>
                </View>
                {!compact ? <Ionicons name="chevron-forward" size={18} color={colors.muted} /> : null}
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { width: '100%', maxWidth: 1288, alignSelf: 'center', paddingHorizontal: 24, paddingTop: 42, paddingBottom: 64 },
  pageCompact: { paddingHorizontal: 18, paddingTop: 28 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 20 },
  headerCompact: { alignItems: 'flex-start', flexWrap: 'wrap' },
  headingCopy: { gap: 6 },
  eyebrow: { color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.text, fontSize: 32, fontWeight: '700' },
  subtitle: { color: colors.muted, fontSize: 15 },
  createButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 46, borderRadius: 999, paddingHorizontal: 19, backgroundColor: colors.accent },
  createButtonText: { color: colors.onAccent, fontSize: 14, fontWeight: '700' },
  hover: { opacity: 0.9 },
  pressed: { opacity: 0.75 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 32 },
  filter: { borderRadius: 999, backgroundColor: colors.surface2, paddingHorizontal: 17, paddingVertical: 10 },
  filterActive: { backgroundColor: colors.text },
  filterHover: { backgroundColor: '#393939' },
  filterText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  filterTextActive: { color: colors.bg },
  sectionHeader: { marginTop: 36, marginBottom: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sectionTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  count: { color: colors.muted, fontSize: 13 },
  playlistList: { gap: 12 },
  card: { minHeight: 104, flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.surface2, backgroundColor: '#161616' },
  cardCompact: { gap: 12, padding: 12 },
  cardHover: { borderColor: 'rgba(255,176,32,0.45)', backgroundColor: '#1d1b18' },
  cover: { width: 70, height: 70, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  cardBody: { flex: 1, minWidth: 0, gap: 7 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { flexShrink: 1, color: colors.text, fontSize: 16, fontWeight: '700' },
  ownerBadge: { borderRadius: 999, backgroundColor: 'rgba(255,176,32,0.12)', paddingHorizontal: 9, paddingVertical: 4 },
  ownerText: { color: colors.accent, fontSize: 10, fontWeight: '700' },
  description: { color: colors.muted, fontSize: 13 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  badgeText: { color: colors.muted, fontSize: 11 },
  editText: { color: colors.accent, fontSize: 11 },
  state: { minHeight: 240, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, borderWidth: 1, borderColor: colors.surface2, borderRadius: 16, backgroundColor: '#161616' },
  emptyIcon: { width: 54, height: 54, borderRadius: 17, backgroundColor: 'rgba(255,176,32,0.1)', alignItems: 'center', justifyContent: 'center' },
  stateTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  stateBody: { color: colors.muted, fontSize: 14, textAlign: 'center' },
  secondaryButton: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 4, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,176,32,0.35)', backgroundColor: 'rgba(255,176,32,0.08)' },
  secondaryButtonText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
});
