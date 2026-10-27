import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { Field } from '@/components/Field';
import { Button } from '@/components/Button';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import {
  createPlaylist,
  type PlaylistVisibility,
  type PlaylistEditLicense,
} from '@/api/playlists';

const VISIBILITY_OPTIONS: { key: PlaylistVisibility; label: string; desc: string; icon: any }[] = [
  {
    key: 'PUBLIC',
    label: 'Public',
    desc: 'Anyone can discover, view, and listen to this playlist',
    icon: 'globe-outline',
  },
  {
    key: 'PRIVATE',
    label: 'Private',
    desc: 'Only you and users you invite can view or access',
    icon: 'lock-closed-outline',
  },
];

const EDIT_OPTIONS: { key: PlaylistEditLicense; label: string; desc: string; icon: any }[] = [
  {
    key: 'OPEN',
    label: 'Open Editing',
    desc: 'Anyone who can view can add, reorder, and remove tracks',
    icon: 'people-outline',
  },
  {
    key: 'INVITED_ONLY',
    label: 'Invited Collaborators Only',
    desc: 'Only you and explicitly invited collaborators can edit tracks',
    icon: 'shield-checkmark-outline',
  },
];

export default function NewPlaylistScreen() {
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<PlaylistVisibility>('PUBLIC');
  const [editLicense, setEditLicense] = useState<PlaylistEditLicense>('OPEN');

  const [titleError, setTitleError] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/playlists');
    }
  };

  async function handleCreate() {
    if (title.trim().length === 0) {
      setTitleError('Playlist title is required');
      return;
    }

    setTitleError('');
    setError(null);
    setLoading(true);

    try {
      const playlist = await createPlaylist({
        title: title.trim(),
        description: description.trim() || undefined,
        visibility,
        editLicense,
      });

      router.replace({
        pathname: '/playlists/[playlistId]',
        params: { playlistId: playlist.id },
      } as any);
    } catch (err: any) {
      setError(err?.message || 'Failed to create playlist');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topBar}>
            <Pressable
              onPress={handleBack}
              hitSlop={12}
              style={styles.backBtn}
            >
              <Ionicons name="chevron-back" size={24} color={colors.text} />
            </Pressable>
            <Text style={styles.headerTitle}>Create Playlist</Text>
            <View style={{ width: 40 }} />
          </View>

          {error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={18} color={colors.danger} />
              <Text style={styles.errorBoxText}>{error}</Text>
            </View>
          )}

          <Field
            label="Playlist Title"
            placeholder="e.g. Late Night Coding Mix"
            value={title}
            onChangeText={(t) => {
              setTitle(t);
              setTitleError('');
            }}
            error={titleError}
            autoCapitalize="sentences"
            maxLength={120}
          />

          <Field
            label="Description (Optional)"
            placeholder="What's the vibe of this playlist?"
            value={description}
            onChangeText={setDescription}
            autoCapitalize="sentences"
            multiline
            maxLength={500}
          />

          <Text style={styles.sectionTitle}>Visibility</Text>
          <View style={styles.optionsList}>
            {VISIBILITY_OPTIONS.map((opt) => {
              const isSelected = visibility === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  style={[styles.optionCard, isSelected && styles.optionCardSelected]}
                  onPress={() => setVisibility(opt.key)}
                >
                  <View style={styles.optionHeader}>
                    <Ionicons
                      name={opt.icon}
                      size={20}
                      color={isSelected ? colors.accent : colors.muted}
                    />
                    <Text
                      style={[
                        styles.optionLabel,
                        isSelected && styles.optionLabelSelected,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </View>
                  <Text style={styles.optionDesc}>{opt.desc}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.sectionTitle}>Editing Permissions</Text>
          <View style={styles.optionsList}>
            {EDIT_OPTIONS.map((opt) => {
              const isSelected = editLicense === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  style={[styles.optionCard, isSelected && styles.optionCardSelected]}
                  onPress={() => setEditLicense(opt.key)}
                >
                  <View style={styles.optionHeader}>
                    <Ionicons
                      name={opt.icon}
                      size={20}
                      color={isSelected ? colors.accent : colors.muted}
                    />
                    <Text
                      style={[
                        styles.optionLabel,
                        isSelected && styles.optionLabelSelected,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </View>
                  <Text style={styles.optionDesc}>{opt.desc}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.submitContainer}>
            <Button
              label="Create Playlist"
              onPress={handleCreate}
              loading={loading}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    marginBottom: spacing.sm,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 107, 107, 0.1)',
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  errorBoxText: {
    flex: 1,
    color: colors.danger,
    fontSize: fontSize.sm,
  },
  sectionTitle: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
    color: colors.text,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  optionsList: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  optionCard: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.surface2,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  optionCardSelected: {
    borderColor: colors.accent,
    backgroundColor: 'rgba(255, 176, 32, 0.05)',
  },
  optionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: 4,
  },
  optionLabel: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: colors.text,
  },
  optionLabelSelected: {
    color: colors.accent,
  },
  optionDesc: {
    fontSize: fontSize.xs,
    color: colors.muted,
    lineHeight: 18,
  },
  submitContainer: {
    marginTop: spacing.lg,
  },
});
