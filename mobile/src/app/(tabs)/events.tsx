import React, { useEffect, useState, useCallback } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Screen } from '@/components/Screen';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import { getRooms, type MusicEvent } from '@/api/events';
import { useAuth } from '@/store/auth';

type Filter = 'all' | 'mine' | 'public';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All Rooms' },
  { key: 'mine', label: 'My Rooms' },
  { key: 'public', label: 'Public' },
];

// Presets of gradient colors for room cards
const ROOM_GRADIENTS: [string, string][] = [
  ['#ffb020', '#ff6b6b'], // Sunset Amber
  ['#208aef', '#a855f7'], // Electric Violet
  ['#10b981', '#3b82f6'], // Emerald Ocean
  ['#ec4899', '#f43f5e'], // Pink Crimson
  ['#8b5cf6', '#3b82f6'], // Indigo Blue
];

function getGradientForId(id: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash << 5) - hash + id.charCodeAt(i);
  }
  const index = Math.abs(hash) % ROOM_GRADIENTS.length;
  return ROOM_GRADIENTS[index];
}

export default function EventsScreen() {
  const router = useRouter();
  const currentUserId = useAuth((s) => s.user?.id);

  const [rooms, setRooms] = useState<MusicEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');

  // Load rooms from the backend API
  const loadRooms = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const data = await getRooms();
      setRooms(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load rooms');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  // Apply filters using real backend properties
  const filteredRooms = rooms.filter((room) => {
    if (filter === 'mine') return room.ownerId === currentUserId;
    if (filter === 'public') return room.visibility === 'PUBLIC';
    return true;
  });

  return (
    <Screen>
      {/* ── 1. Header ────────────────────────────────────────────── */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Music Rooms</Text>
          <Text style={styles.subtitle}>Vote & listen together</Text>
        </View>

        <Pressable
          style={({ pressed }) => [styles.newBtn, pressed && styles.pressed]}
          onPress={() => router.push('/events/new' as any)}
        >
          <Text style={styles.newBtnText}>+ Create</Text>
        </Pressable>
      </View>

      {/* ── 2. Filter chips ──────────────────────────────────────── */}
      <View style={styles.chipsContainer}>
        {FILTERS.map((f) => {
          const isActive = filter === f.key;
          return (
            <Pressable
              key={f.key}
              onPress={() => setFilter(f.key)}
              style={[styles.chip, isActive && styles.chipActive]}
            >
              <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* ── 3. Room List or Loading / Empty States ────────────────── */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={styles.loadingText}>Loading rooms...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retryBtn} onPress={() => loadRooms()}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </Pressable>
        </View>
      ) : filteredRooms.length === 0 ? (
        <View style={styles.centerContainer}>
          <Text style={styles.emptyTitle}>No rooms found</Text>
          <Text style={styles.emptySubtitle}>
            {filter === 'mine'
              ? "You haven't created any rooms yet."
              : 'Be the first to start a listening room!'}
          </Text>
          <Pressable
            style={styles.createFirstBtn}
            onPress={() => router.push('/events/new' as any)}
          >
            <Text style={styles.createFirstBtnText}>Create a Room</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={filteredRooms}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadRooms(true)}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
          renderItem={({ item }) => {
            const isMine = item.ownerId === currentUserId;
            const isOpen = item.status === 'OPEN';
            const gradientColors = getGradientForId(item.id);

            return (
              <Pressable
                style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
                onPress={() =>
                  router.push({
                    pathname: '/events/[eventId]',
                    params: { eventId: item.id },
                  } as any)
                }
              >
                {/* Visual Thumbnail */}
                <LinearGradient
                  colors={gradientColors}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.cardThumbnail}
                >
                  <Text style={styles.cardInitial}>
                    {item.title.charAt(0).toUpperCase()}
                  </Text>
                </LinearGradient>

                {/* Details */}
                <View style={styles.cardInfo}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.cardMeta}>
                    {item.visibility} • {item.votingLicense.replace('_', ' ')}
                  </Text>
                </View>

                {/* Badges */}
                <View style={styles.badgesCol}>
                  {isOpen ? (
                    <View style={[styles.badge, styles.badgeActive]}>
                      <Text style={styles.badgeTextActive}>● ACTIVE</Text>
                    </View>
                  ) : (
                    <View style={[styles.badge, styles.badgeClosed]}>
                      <Text style={styles.badgeTextClosed}>CLOSED</Text>
                    </View>
                  )}
                  {isMine && (
                    <View style={[styles.badge, styles.badgeMine]}>
                      <Text style={styles.badgeTextMine}>Host</Text>
                    </View>
                  )}
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}

// ==========================================
// STYLES (Clean, Modern Dark-Mode Theme)
// ==========================================
const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  title: {
    fontSize: fontSize.xxl,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  subtitle: {
    fontSize: fontSize.sm,
    color: colors.muted,
    marginTop: 2,
  },
  newBtn: {
    backgroundColor: colors.accent,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
  },
  newBtnText: {
    color: colors.onAccent,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.sm,
  },
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },
  chipsContainer: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  chip: {
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
  },
  chipActive: {
    backgroundColor: colors.text,
  },
  chipText: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
    color: colors.muted,
  },
  chipTextActive: {
    color: colors.bg,
    fontWeight: fontWeight.bold,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radius.lg,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  cardPressed: {
    backgroundColor: colors.surface2,
  },
  cardThumbnail: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardInitial: {
    color: '#ffffff',
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
  },
  cardInfo: {
    flex: 1,
  },
  cardTitle: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: colors.text,
  },
  cardMeta: {
    fontSize: fontSize.xs,
    color: colors.muted,
    marginTop: 4,
    textTransform: 'capitalize',
  },
  badgesCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  badgeActive: {
    backgroundColor: 'rgba(74, 222, 128, 0.15)',
  },
  badgeTextActive: {
    color: colors.success,
    fontSize: 10,
    fontWeight: fontWeight.bold,
  },
  badgeClosed: {
    backgroundColor: colors.surface2,
  },
  badgeTextClosed: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: fontWeight.medium,
  },
  badgeMine: {
    backgroundColor: 'rgba(255, 176, 32, 0.15)',
  },
  badgeTextMine: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: fontWeight.bold,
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
  retryBtn: {
    backgroundColor: colors.surface2,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
  },
  retryBtnText: {
    color: colors.text,
    fontSize: fontSize.sm,
  },
  emptyTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  emptySubtitle: {
    fontSize: fontSize.sm,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: spacing.lg,
  },
  createFirstBtn: {
    backgroundColor: colors.accent,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
  },
  createFirstBtnText: {
    color: colors.onAccent,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.sm,
  },
});