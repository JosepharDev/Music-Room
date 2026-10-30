import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';

import { getRooms, type MusicEvent } from '@/api/events';
import { OfflineBanner } from '@/components/OfflineBanner';
import { colors } from '@/constants/theme';
import { useAuth } from '@/store/auth';

type Filter = 'all' | 'mine' | 'public';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All Rooms' },
  { key: 'mine', label: 'My Rooms' },
  { key: 'public', label: 'Public' },
];

const ROOM_GRADIENTS: [string, string][] = [
  ['#ffb020', '#ff6b6b'],
  ['#208aef', '#a855f7'],
  ['#10b981', '#3b82f6'],
  ['#ec4899', '#f43f5e'],
  ['#8b5cf6', '#3b82f6'],
];

function getGradient(id: string): [string, string] {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash << 5) - hash + id.charCodeAt(index);
  }
  return ROOM_GRADIENTS[Math.abs(hash) % ROOM_GRADIENTS.length];
}

export default function RoomsWeb() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const compact = width < 720;
  const currentUserId = useAuth((state) => state.user?.id);
  const [rooms, setRooms] = useState<MusicEvent[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRooms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRooms(await getRooms());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load rooms');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    let mounted = true;
    setLoading(true);
    setError(null);
    getRooms()
      .then((data) => { if (mounted) setRooms(data); })
      .catch((cause: unknown) => {
        if (mounted) setError(cause instanceof Error ? cause.message : 'Failed to load rooms');
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []));

  const filteredRooms = rooms.filter((room) => {
    if (filter === 'mine') return room.ownerId === currentUserId;
    if (filter === 'public') return room.visibility === 'PUBLIC';
    return true;
  });

  const createRoom = () => router.push('/events/new' as never);

  return (
    <View style={styles.root}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={[styles.page, compact && styles.pageCompact]}>
        <View style={[styles.header, compact && styles.headerCompact]}>
          <View style={styles.headingCopy}>
            <Text style={styles.eyebrow}>LISTEN TOGETHER</Text>
            <Text style={styles.title}>Music Rooms</Text>
            <Text style={styles.subtitle}>Vote & listen together</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={createRoom} style={({ hovered, pressed }) => [styles.createButton, hovered && styles.hover, pressed && styles.pressed]}>
            <Ionicons name="add" size={20} color={colors.onAccent} />
            <Text style={styles.createButtonText}>Create a room</Text>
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
            <Ionicons name="radio-outline" size={20} color={colors.accent} />
            <Text style={styles.sectionTitle}>{FILTERS.find((item) => item.key === filter)?.label}</Text>
          </View>
          {!loading && !error ? <Text style={styles.count}>{filteredRooms.length} {filteredRooms.length === 1 ? 'room' : 'rooms'}</Text> : null}
        </View>

        {loading ? (
          <View style={styles.state}><ActivityIndicator size="large" color={colors.accent} /><Text style={styles.stateBody}>Loading rooms...</Text></View>
        ) : error ? (
          <View style={styles.state}><Ionicons name="alert-circle-outline" size={34} color={colors.danger} /><Text style={styles.stateTitle}>Could not load rooms</Text><Text style={styles.stateBody}>{error}</Text><Pressable onPress={() => void loadRooms()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Retry</Text></Pressable></View>
        ) : filteredRooms.length === 0 ? (
          <View style={styles.state}><View style={styles.emptyIcon}><Ionicons name="musical-notes-outline" size={26} color={colors.accent} /></View><Text style={styles.stateTitle}>No rooms found</Text><Text style={styles.stateBody}>{filter === 'mine' ? "You haven't created any rooms yet." : 'Be the first to start a listening room!'}</Text><Pressable onPress={createRoom} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Create a Room</Text><Ionicons name="arrow-forward" size={15} color={colors.accent} /></Pressable></View>
        ) : (
          <View style={styles.roomList}>
            {filteredRooms.map((room) => {
              const isMine = room.ownerId === currentUserId;
              const isOpen = room.status === 'OPEN';
              return (
                <Pressable key={room.id} accessibilityRole="button" accessibilityLabel={`Open room ${room.title}`} onPress={() => router.push({ pathname: '/events/[eventId]', params: { eventId: room.id } } as never)} style={({ hovered, pressed }) => [styles.roomCard, hovered && styles.roomCardHover, pressed && styles.pressed]}>
                  <LinearGradient colors={getGradient(room.id)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.thumbnail}><Text style={styles.initial}>{room.title.charAt(0).toUpperCase()}</Text></LinearGradient>
                  <View style={styles.roomInfo}><Text numberOfLines={1} style={styles.roomTitle}>{room.title}</Text><Text style={styles.roomMeta}>{room.visibility} · {room.votingLicense.replace('_', ' ')}</Text></View>
                  <View style={styles.roomBadges}><View style={[styles.status, isOpen ? styles.statusActive : styles.statusClosed]}><Text style={isOpen ? styles.statusActiveText : styles.statusClosedText}>{isOpen ? '● ACTIVE' : 'CLOSED'}</Text></View>{isMine ? <View style={styles.hostBadge}><Text style={styles.hostText}>Host</Text></View> : null}</View>
                  {!compact ? <Ionicons name="chevron-forward" size={18} color={colors.muted} /> : null}
                </Pressable>
              );
            })}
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
  sectionHeader: { marginTop: 36, marginBottom: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sectionTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  count: { color: colors.muted, fontSize: 13 },
  roomList: { gap: 12 },
  roomCard: { minHeight: 96, flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.surface2, backgroundColor: '#161616' },
  roomCardHover: { borderColor: 'rgba(255,176,32,0.45)', backgroundColor: '#1d1b18' },
  thumbnail: { width: 62, height: 62, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  initial: { color: colors.text, fontSize: 25, fontWeight: '700' },
  roomInfo: { flex: 1, minWidth: 0, gap: 6 },
  roomTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  roomMeta: { color: colors.muted, fontSize: 12 },
  roomBadges: { alignItems: 'flex-end', gap: 6 },
  status: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  statusActive: { backgroundColor: 'rgba(74,222,128,0.12)' },
  statusClosed: { backgroundColor: colors.surface2 },
  statusActiveText: { color: '#4ade80', fontSize: 10, fontWeight: '700' },
  statusClosedText: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  hostBadge: { borderRadius: 999, backgroundColor: 'rgba(255,176,32,0.12)', paddingHorizontal: 9, paddingVertical: 4 },
  hostText: { color: colors.accent, fontSize: 10, fontWeight: '700' },
  state: { minHeight: 240, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, borderWidth: 1, borderColor: colors.surface2, borderRadius: 16, backgroundColor: '#161616' },
  emptyIcon: { width: 54, height: 54, borderRadius: 17, backgroundColor: 'rgba(255,176,32,0.1)', alignItems: 'center', justifyContent: 'center' },
  stateTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  stateBody: { color: colors.muted, fontSize: 14, textAlign: 'center' },
  secondaryButton: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 4, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,176,32,0.35)', backgroundColor: 'rgba(255,176,32,0.08)' },
  secondaryButtonText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
});
