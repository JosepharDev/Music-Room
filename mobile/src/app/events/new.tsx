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
import { createRoom, type RoomVisibility, type VotingLicense } from '@/api/events';

const VISIBILITY_OPTIONS: { key: RoomVisibility; label: string; desc: string }[] = [
  { key: 'PUBLIC', label: 'Public', desc: 'Anyone can discover and join this room' },
  { key: 'PRIVATE', label: 'Private', desc: 'Only users you invite can access' },
];

const VOTING_OPTIONS: { key: VotingLicense; label: string; desc: string }[] = [
  { key: 'OPEN', label: 'Open Voting', desc: 'Everyone in the room can vote on tracks' },
  { key: 'INVITED_ONLY', label: 'Invited Only', desc: 'Only invited guests can cast votes' },
];

export default function NewEventScreen() {
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<RoomVisibility>('PUBLIC');
  const [votingLicense, setVotingLicense] = useState<VotingLicense>('OPEN');

  const [titleError, setTitleError] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleCreate() {
    if (title.trim().length < 2) {
      setTitleError('Room name must be at least 2 characters');
      return;
    }

    setTitleError('');
    setError(null);
    setLoading(true);

    try {
      const room = await createRoom({
        title: title.trim(),
        description: description.trim() || undefined,
        visibility,
        votingLicense,
      });

      // Jump straight into the room we just created!
      router.replace({
        pathname: '/events/[eventId]',
        params: { eventId: room.id },
      } as any);
    } catch (err: any) {
      setError(err?.message || 'Failed to create room');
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
          {/* Header & Back Button */}
          <View style={styles.topBar}>
            <Pressable
              onPress={() => router.back()}
              hitSlop={12}
              style={styles.backBtn}
            >
              <Ionicons name="chevron-back" size={24} color={colors.text} />
            </Pressable>
            <Text style={styles.headerTitle}>Create Music Room</Text>
            <View style={{ width: 40 }} />
          </View>

          {error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={18} color={colors.danger} />
              <Text style={styles.errorBoxText}>{error}</Text>
            </View>
          )}

          {/* Room Title Field */}
          <Field
            label="Room Name"
            placeholder="e.g. Friday Rooftop Jam"
            value={title}
            onChangeText={(t) => {
              setTitle(t);
              setTitleError('');
            }}
            error={titleError}
            autoCapitalize="sentences"
          />

          {/* Description Field */}
          <Field
            label="Description (Optional)"
            placeholder="What's the vibe of this room?"
            value={description}
            onChangeText={setDescription}
            autoCapitalize="sentences"
            multiline
          />

          {/* Visibility Section */}
          <Text style={styles.sectionTitle}>Room Visibility</Text>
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
                      name={opt.key === 'PUBLIC' ? 'globe-outline' : 'lock-closed-outline'}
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

          {/* Voting Rules Section */}
          <Text style={styles.sectionTitle}>Voting License</Text>
          <View style={styles.optionsList}>
            {VOTING_OPTIONS.map((opt) => {
              const isSelected = votingLicense === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  style={[styles.optionCard, isSelected && styles.optionCardSelected]}
                  onPress={() => setVotingLicense(opt.key)}
                >
                  <View style={styles.optionHeader}>
                    <Ionicons
                      name={opt.key === 'OPEN' ? 'people-outline' : 'shield-checkmark-outline'}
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

          {/* Submit Button */}
          <View style={styles.submitContainer}>
            <Button
              title="Create Room"
              onPress={handleCreate}
              loading={loading}
              size="lg"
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
