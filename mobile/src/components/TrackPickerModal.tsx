import React, { useState, useEffect, useCallback } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import {
  searchAudiusTracks,
  getTrendingAudiusTracks,
  type AudiusTrack,
} from '@/lib/audius';
import { useAudioPlayer } from '@/lib/audioPlayer';
import { useOfflineStore } from '@/lib/offlineStore';

export interface SelectedTrackPayload {
  title: string;
  artist?: string;
  durationSeconds?: number;
  sourceUrl?: string;
}

interface TrackPickerModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectTrack: (track: SelectedTrackPayload) => Promise<void> | void;
  title?: string;
  submitLabel?: string;
}

const GENRE_TAGS = ['Electronic', 'Lo-Fi', 'Pop', 'Rock', 'Hip-Hop', 'Daft Punk'];

function formatDuration(seconds: number): string {
  if (!seconds || isNaN(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function TrackPickerModal({
  visible,
  onClose,
  onSelectTrack,
  title = 'Add Track',
}: TrackPickerModalProps) {
  const [query, setQuery] = useState('');
  const [tracks, setTracks] = useState<AudiusTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  const { currentTrack, isPlaying, playTrack } = useAudioPlayer();

  const isDownloaded = useOfflineStore((s) => s.isDownloaded);
  const downloadingMap = useOfflineStore((s) => s.downloadingMap);
  const downloadTrack = useOfflineStore((s) => s.downloadTrack);

  const loadTrending = useCallback(async () => {
    setLoading(true);
    try {
      const results = await getTrendingAudiusTracks(15);
      setTracks(results);
    } catch {
      setTracks([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible && !query.trim() && !selectedTag) {
      loadTrending();
    }
  }, [visible, loadTrending, query, selectedTag]);

  const handleSearch = async (searchTerm: string) => {
    const term = searchTerm.trim();
    if (!term) {
      setSelectedTag(null);
      loadTrending();
      return;
    }

    setLoading(true);
    try {
      const results = await searchAudiusTracks(term, 20);
      setTracks(results);
    } catch {
      setTracks([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectTag = (tag: string) => {
    if (selectedTag === tag) {
      setSelectedTag(null);
      setQuery('');
      loadTrending();
    } else {
      setSelectedTag(tag);
      setQuery(tag);
      handleSearch(tag);
    }
  };

  const handleChooseAudiusTrack = async (track: AudiusTrack) => {
    setSubmitting(true);
    try {
      await onSelectTrack({
        title: track.title,
        artist: track.artist,
        durationSeconds: track.durationSeconds,
        sourceUrl: track.sourceUrl,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handlePreview = (track: AudiusTrack) => {
    playTrack({
      id: track.id,
      title: track.title,
      artist: track.artist,
      artworkUrl: track.artworkUrl,
      sourceUrl: track.sourceUrl,
    });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          <View style={styles.header}>
            <View>
              <Text style={styles.modalTitle}>{title}</Text>
              <Text style={styles.modalSubtitle}>Search millions of tracks on Audius</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={24} color={colors.muted} />
            </Pressable>
          </View>

          <View style={styles.searchRow}>
            <Ionicons name="search" size={18} color={colors.muted} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search artist, song, remix..."
              placeholderTextColor={colors.muted}
              value={query}
              onChangeText={(text) => {
                setQuery(text);
                if (selectedTag) setSelectedTag(null);
              }}
              onSubmitEditing={() => handleSearch(query)}
              returnKeyType="search"
            />
            {query.length > 0 && (
              <Pressable
                onPress={() => {
                  setQuery('');
                  setSelectedTag(null);
                  loadTrending();
                }}
                hitSlop={8}
              >
                <Ionicons name="close-circle" size={18} color={colors.muted} />
              </Pressable>
            )}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tagsContainer}
          >
            {GENRE_TAGS.map((tag) => {
              const isSelected = selectedTag === tag;
              return (
                <Pressable
                  key={tag}
                  style={[styles.tagChip, isSelected && styles.tagChipActive]}
                  onPress={() => handleSelectTag(tag)}
                >
                  <Text style={[styles.tagText, isSelected && styles.tagTextActive]}>
                    {tag}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {loading ? (
            <View style={styles.loaderContainer}>
              <ActivityIndicator size="large" color={colors.accent} />
              <Text style={styles.loadingText}>Fetching tracks...</Text>
            </View>
          ) : (
            <FlatList
              data={tracks}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.trackListContent}
              ListHeaderComponent={
                !query && !selectedTag ? (
                  <Text style={styles.sectionHeader}>Trending Now</Text>
                ) : null
              }
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Ionicons name="disc-outline" size={40} color={colors.muted} />
                  <Text style={styles.emptyText}>{`No tracks found for "${query}"`}</Text>
                </View>
              }
              renderItem={({ item }) => {
                const isCurrentPlaying =
                  currentTrack?.sourceUrl === item.sourceUrl && isPlaying;

                return (
                  <View style={styles.trackCard}>
                    <View style={styles.artworkWrapper}>
                      {item.artworkUrl ? (
                        <Image source={{ uri: item.artworkUrl }} style={styles.artworkImg} />
                      ) : (
                        <View style={styles.artworkFallback}>
                          <Ionicons name="musical-note" size={18} color={colors.accent} />
                        </View>
                      )}
                    </View>

                    <View style={styles.trackMeta}>
                      <Text style={styles.trackTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={styles.trackArtist} numberOfLines={1}>
                        {item.artist} • {formatDuration(item.durationSeconds)}
                      </Text>
                    </View>

                    <View style={styles.trackActions}>
                      <Pressable
                        style={[
                          styles.previewBtn,
                          isCurrentPlaying && styles.previewBtnPlaying,
                        ]}
                        onPress={() => handlePreview(item)}
                        hitSlop={6}
                      >
                        <Ionicons
                          name={isCurrentPlaying ? 'pause' : 'play'}
                          size={16}
                          color={isCurrentPlaying ? colors.onAccent : colors.text}
                        />
                      </Pressable>

                      <Pressable
                        style={styles.downloadBtn}
                        onPress={() => {
                          if (!isDownloaded(item.id)) {
                            downloadTrack({
                              id: item.id,
                              title: item.title,
                              artist: item.artist,
                              artworkUrl: item.artworkUrl,
                              duration: item.durationSeconds,
                              streamUrl: item.sourceUrl,
                            });
                          }
                        }}
                        hitSlop={6}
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

                      <Pressable
                        style={styles.addBtn}
                        onPress={() => handleChooseAudiusTrack(item)}
                        disabled={submitting}
                      >
                        <Ionicons name="add" size={18} color={colors.onAccent} />
                      </Pressable>
                    </View>
                  </View>
                );
              }}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
    maxHeight: '88%',
    minHeight: '65%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  modalSubtitle: {
    fontSize: fontSize.xs,
    color: colors.muted,
    marginTop: 2,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface2,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
  },
  searchIcon: {
    marginRight: spacing.sm,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.sm,
  },
  tagsContainer: {
    paddingBottom: spacing.sm,
    gap: spacing.xs + 2,
  },
  tagChip: {
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tagChipActive: {
    backgroundColor: 'rgba(255, 176, 32, 0.15)',
    borderColor: colors.accent,
  },
  tagText: {
    fontSize: fontSize.xs,
    color: colors.muted,
  },
  tagTextActive: {
    color: colors.accent,
    fontWeight: fontWeight.semibold,
  },
  sectionHeader: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: spacing.sm,
    marginTop: spacing.xs,
  },
  trackListContent: {
    paddingBottom: spacing.xl,
  },
  trackCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface2,
    gap: spacing.sm,
  },
  artworkWrapper: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.surface2,
  },
  artworkImg: {
    width: '100%',
    height: '100%',
  },
  artworkFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackMeta: {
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
  trackActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  previewBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewBtnPlaying: {
    backgroundColor: colors.accent,
  },
  downloadBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  loadingText: {
    color: colors.muted,
    fontSize: fontSize.xs,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  emptyText: {
    color: colors.muted,
    fontSize: fontSize.sm,
  },
});
