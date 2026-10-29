import React, { useState, useCallback } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Screen } from '@/components/Screen';
import { OfflineBanner } from '@/components/OfflineBanner';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import { getPlaylists, type Playlist } from '@/api/playlists';
import { useAuth } from '@/store/auth';

type PlaylistFilter = 'all' | 'mine' | 'public' | 'open';

const FILTERS: { key: PlaylistFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'mine', label: 'My Playlists' },
  { key: 'public', label: 'Public' },
  { key: 'open', label: 'Open to Edit' },
];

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

export default function PlaylistsScreen() {
  const router = useRouter();
  const currentUserId = useAuth((s) => s.user?.id);

  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<PlaylistFilter>('all');

  const loadPlaylists = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const data = await getPlaylists();
      setPlaylists(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load playlists');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadPlaylists();
    }, [loadPlaylists]),
  );

  const filteredPlaylists = playlists.filter((pl) => {
    if (filter === 'mine') return pl.ownerId === currentUserId;
    if (filter === 'public') return pl.visibility === 'PUBLIC';
    if (filter === 'open') return pl.editLicense === 'OPEN';
    return true;
  });

  return (
    <Screen>
      <OfflineBanner />
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Playlists</Text>
          <Text style={styles.subtitle}>Collaborate & reorder tracks</Text>
        </View>

        <Pressable
          style={({ pressed }) => [styles.newBtn, pressed && styles.pressed]}
          onPress={() => router.push('/playlists/new' as any)}
        >
          <Text style={styles.newBtnText}>+ Create</Text>
        </Pressable>
      </View>

      <View style={styles.chipsContainer}>
        {FILTERS.map((f) => {
          const isSelected = filter === f.key;
          return (
            <Pressable
              key={f.key}
              style={[styles.chip, isSelected && styles.chipSelected]}
              onPress={() => setFilter(f.key)}
            >
              <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={styles.loadingText}>Loading playlists...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retryBtn} onPress={() => loadPlaylists()}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={filteredPlaylists}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadPlaylists(true)}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="musical-notes-outline" size={54} color={colors.muted} />
              <Text style={styles.emptyTitle}>No playlists found</Text>
              <Text style={styles.emptySubtitle}>
                Create collaborative playlists with friends and reorder tracks together.
              </Text>
              <Pressable
                style={styles.createFirstBtn}
                onPress={() => router.push('/playlists/new' as any)}
              >
                <Text style={styles.createFirstBtnText}>+ Create First Playlist</Text>
              </Pressable>
            </View>
          }
          renderItem={({ item }) => {
            const isOwner = item.ownerId === currentUserId;
            const gradientColors = getPlaylistGradient(item.id);

            return (
              <Pressable
                style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
                onPress={() =>
                  router.push({
                    pathname: '/playlists/[playlistId]',
                    params: { playlistId: item.id },
                  } as any)
                }
              >
                <LinearGradient
                  colors={gradientColors}
                  style={styles.cardCover}
                >
                  <Ionicons name="disc" size={26} color="#ffffff" />
                </LinearGradient>

                <View style={styles.cardBody}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    {isOwner && (
                      <View style={styles.ownerBadge}>
                        <Text style={styles.ownerBadgeText}>Owner</Text>
                      </View>
                    )}
                  </View>

                  {item.description ? (
                    <Text style={styles.cardDescription} numberOfLines={2}>
                      {item.description}
                    </Text>
                  ) : null}

                  <View style={styles.badgesRow}>
                    <View style={styles.badge}>
                      <Ionicons
                        name={item.visibility === 'PUBLIC' ? 'globe-outline' : 'lock-closed-outline'}
                        size={12}
                        color={colors.muted}
                      />
                      <Text style={styles.badgeText}>{item.visibility}</Text>
                    </View>

                    <View style={styles.badge}>
                      <Ionicons
                        name={item.editLicense === 'OPEN' ? 'people-outline' : 'shield-outline'}
                        size={12}
                        color={colors.accent}
                      />
                      <Text style={[styles.badgeText, { color: colors.accent }]}>
                        {item.editLicense === 'OPEN' ? 'Open Edit' : 'Invited Only'}
                      </Text>
                    </View>

                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>v{item.version}</Text>
                    </View>
                  </View>
                </View>

                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    paddingVertical: spacing.xs + 4,
    paddingHorizontal: spacing.md + 4,
    borderRadius: radius.pill,
  },
  pressed: {
    opacity: 0.75,
  },
  newBtnText: {
    color: colors.onAccent,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.sm,
  },
  chipsContainer: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
  },
  chipSelected: {
    backgroundColor: colors.accent,
  },
  chipText: {
    fontSize: fontSize.xs,
    color: colors.muted,
    fontWeight: fontWeight.medium,
  },
  chipTextSelected: {
    color: colors.onAccent,
    fontWeight: fontWeight.bold,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    paddingTop: spacing.xs,
    gap: spacing.sm,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.surface2,
    gap: spacing.md,
  },
  cardPressed: {
    borderColor: colors.accent,
    backgroundColor: colors.surface2,
  },
  cardCover: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 4,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
    color: colors.text,
    flex: 1,
  },
  ownerBadge: {
    backgroundColor: 'rgba(255, 176, 32, 0.15)',
    paddingHorizontal: spacing.xs + 4,
    paddingVertical: 2,
    borderRadius: radius.pill,
    marginLeft: spacing.xs,
  },
  ownerBadgeText: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: fontWeight.bold,
  },
  cardDescription: {
    fontSize: fontSize.xs,
    color: colors.muted,
    lineHeight: 16,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: 2,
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
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  retryBtn: {
    backgroundColor: colors.surface2,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  retryBtnText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl * 1.5,
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  emptyTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.text,
    marginTop: spacing.sm,
  },
  emptySubtitle: {
    fontSize: fontSize.xs,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 18,
  },
  createFirstBtn: {
    marginTop: spacing.md,
    backgroundColor: colors.accent,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
  },
  createFirstBtnText: {
    color: colors.onAccent,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.sm,
  },
});
