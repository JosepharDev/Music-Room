import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { Field } from '@/components/Field';
import { Button } from '@/components/Button';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import { createRoom, type RoomVisibility, type VotingLicense } from '@/api/events';
import { getUserLocation } from '@/lib/location';

const VISIBILITY_OPTIONS: { key: RoomVisibility; label: string; desc: string }[] = [
  { key: 'PUBLIC', label: 'Public', desc: 'Anyone can discover and join this room' },
  { key: 'PRIVATE', label: 'Private', desc: 'Only users you invite can access' },
];

const VOTING_OPTIONS: { key: VotingLicense; label: string; desc: string; icon: any }[] = [
  {
    key: 'OPEN',
    label: 'Open Voting',
    desc: 'Everyone in the room can vote on tracks',
    icon: 'people-outline',
  },
  {
    key: 'INVITED_ONLY',
    label: 'Invited Only',
    desc: 'Only invited guests can cast votes',
    icon: 'shield-checkmark-outline',
  },
  {
    key: 'GEO_TEMPORAL',
    label: 'Geo & Time Perimeter',
    desc: 'Only guests physically inside venue during active hours can vote',
    icon: 'navigate-circle-outline',
  },
];

const RADIUS_OPTIONS = [
  { label: '100 m', value: 0.1 },
  { label: '500 m', value: 0.5 },
  { label: '1 km', value: 1.0 },
  { label: '5 km', value: 5.0 },
];

function formatHHMM(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export default function NewEventScreen() {
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<RoomVisibility>('PUBLIC');
  const [votingLicense, setVotingLicense] = useState<VotingLicense>('OPEN');

  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radiusKm, setRadiusKm] = useState(0.5);
  const [startTime, setStartTime] = useState(() => formatHHMM(new Date()));
  const [endTime, setEndTime] = useState(() =>
    formatHHMM(new Date(Date.now() + 4 * 3600 * 1000)),
  );
  const [fetchingGPS, setFetchingGPS] = useState(false);

  function addHoursFromStart(hours: number) {
    const timeMatch = /^([0-1]?[0-9]|2[0-3]):([0-5][0-9])$/.exec(startTime.trim());
    const baseDate = new Date();
    if (timeMatch) {
      baseDate.setHours(parseInt(timeMatch[1], 10), parseInt(timeMatch[2], 10), 0, 0);
    }
    const newEnd = new Date(baseDate.getTime() + hours * 3600 * 1000);
    setEndTime(formatHHMM(newEnd));
  }

  function getTimeSummary(): string {
    const sMatch = /^([0-1]?[0-9]|2[0-3]):([0-5][0-9])$/.exec(startTime.trim());
    const eMatch = /^([0-1]?[0-9]|2[0-3]):([0-5][0-9])$/.exec(endTime.trim());
    if (!sMatch || !eMatch) return 'Enter times in HH:MM format';

    const s = new Date();
    s.setHours(parseInt(sMatch[1], 10), parseInt(sMatch[2], 10), 0, 0);
    const e = new Date();
    e.setHours(parseInt(eMatch[1], 10), parseInt(eMatch[2], 10), 0, 0);
    const isNextDay = e <= s;
    if (isNextDay) {
      e.setDate(e.getDate() + 1);
    }
    const diffHours = ((e.getTime() - s.getTime()) / (3600 * 1000)).toFixed(1);
    return `Active from ${startTime} to ${endTime}${isNextDay ? ' (tomorrow)' : ''} — ${diffHours}h window`;
  }

  const [titleError, setTitleError] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleGetGPS() {
    setFetchingGPS(true);
    setError(null);
    const coords = await getUserLocation();
    if (coords) {
      setLatitude(coords.latitude.toFixed(6));
      setLongitude(coords.longitude.toFixed(6));
    } else {
      setError('Could not read GPS position. Please check location permissions.');
    }
    setFetchingGPS(false);
  }

  async function handleCreate() {
    if (title.trim().length < 2) {
      setTitleError('Room name must be at least 2 characters');
      return;
    }

    setTitleError('');
    setError(null);
    setLoading(true);

    try {
      let geoData: {
        latitude?: number;
        longitude?: number;
        radiusKm?: number;
        votingStartsAt?: string;
        votingEndsAt?: string;
      } = {};

      if (votingLicense === 'GEO_TEMPORAL') {
        const lat = parseFloat(latitude);
        const lon = parseFloat(longitude);
        if (
          isNaN(lat) ||
          isNaN(lon) ||
          Math.abs(lat) > 90 ||
          Math.abs(lon) > 180
        ) {
          setError(
            'Please provide valid latitude (-90..90) and longitude (-180..180) coordinates.',
          );
          setLoading(false);
          return;
        }

        const sMatch = /^([0-1]?[0-9]|2[0-3]):([0-5][0-9])$/.exec(startTime.trim());
        const eMatch = /^([0-1]?[0-9]|2[0-3]):([0-5][0-9])$/.exec(endTime.trim());
        if (!sMatch || !eMatch) {
          setError(
            'Please enter valid start and end times in HH:MM format (e.g. 14:00 to 22:00).',
          );
          setLoading(false);
          return;
        }

        const start = new Date();
        start.setHours(parseInt(sMatch[1], 10), parseInt(sMatch[2], 10), 0, 0);

        const end = new Date();
        end.setHours(parseInt(eMatch[1], 10), parseInt(eMatch[2], 10), 0, 0);
        if (end <= start) {
          end.setDate(end.getDate() + 1);
        }

        geoData = {
          latitude: lat,
          longitude: lon,
          radiusKm,
          votingStartsAt: start.toISOString(),
          votingEndsAt: end.toISOString(),
        };
      }

      const room = await createRoom({
        title: title.trim(),
        description: description.trim() || undefined,
        visibility,
        votingLicense,
        ...geoData,
      });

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

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/events');
    }
  };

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
            <Text style={styles.headerTitle}>Create Music Room</Text>
            <View style={{ width: 40 }} />
          </View>

          {error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={18} color={colors.danger} />
              <Text style={styles.errorBoxText}>{error}</Text>
            </View>
          )}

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

          <Field
            label="Description (Optional)"
            placeholder="What's the vibe of this room?"
            value={description}
            onChangeText={setDescription}
            autoCapitalize="sentences"
            multiline
          />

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

          <Text style={styles.sectionTitle}>Voting License</Text>
          <View style={styles.optionsList}>
            {VOTING_OPTIONS.map((opt) => {
              const isSelected = votingLicense === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  style={[styles.optionCard, isSelected && styles.optionCardSelected]}
                  onPress={() => {
                    setVotingLicense(opt.key);
                    if (opt.key === 'GEO_TEMPORAL' && !latitude && !longitude) {
                      handleGetGPS();
                    }
                  }}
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

          {votingLicense === 'GEO_TEMPORAL' && (
            <View style={styles.geoConfigCard}>
              <View style={styles.geoConfigHeader}>
                <Ionicons name="location" size={18} color={colors.accent} />
                <Text style={styles.geoConfigTitle}>Venue Geofence Setup</Text>
              </View>

              <Pressable
                style={styles.gpsButton}
                onPress={handleGetGPS}
                disabled={fetchingGPS}
              >
                {fetchingGPS ? (
                  <ActivityIndicator size="small" color={colors.onAccent} />
                ) : (
                  <>
                    <Ionicons name="locate" size={16} color={colors.onAccent} />
                    <Text style={styles.gpsButtonText}>
                      Use Current GPS Location
                    </Text>
                  </>
                )}
              </Pressable>

              <View style={styles.coordRow}>
                <View style={styles.coordField}>
                  <Text style={styles.inputMiniLabel}>Latitude</Text>
                  <TextInput
                    style={styles.coordInput}
                    placeholder="e.g. 33.5731"
                    placeholderTextColor={colors.muted}
                    value={latitude}
                    onChangeText={setLatitude}
                    keyboardType="numeric"
                  />
                </View>
                <View style={styles.coordField}>
                  <Text style={styles.inputMiniLabel}>Longitude</Text>
                  <TextInput
                    style={styles.coordInput}
                    placeholder="e.g. -7.5898"
                    placeholderTextColor={colors.muted}
                    value={longitude}
                    onChangeText={setLongitude}
                    keyboardType="numeric"
                  />
                </View>
              </View>

              <Text style={styles.inputMiniLabel}>Voting Radius</Text>
              <View style={styles.chipRow}>
                {RADIUS_OPTIONS.map((item) => (
                  <Pressable
                    key={item.value}
                    style={[
                      styles.chip,
                      radiusKm === item.value && styles.chipSelected,
                    ]}
                    onPress={() => setRadiusKm(item.value)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        radiusKm === item.value && styles.chipTextSelected,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.inputMiniLabel}>Voting Time Window (From → To)</Text>
              <View style={styles.coordRow}>
                <View style={styles.coordField}>
                  <View style={styles.timeLabelRow}>
                    <Text style={styles.timeFieldLabel}>Starts At</Text>
                    <Pressable
                      onPress={() => setStartTime(formatHHMM(new Date()))}
                      hitSlop={4}
                    >
                      <Text style={styles.nowBtnText}>Now</Text>
                    </Pressable>
                  </View>
                  <View style={styles.timeInputWrapper}>
                    <Ionicons name="time-outline" size={16} color={colors.accent} />
                    <TextInput
                      style={styles.timeTextInput}
                      placeholder="HH:MM"
                      placeholderTextColor={colors.muted}
                      value={startTime}
                      onChangeText={setStartTime}
                      maxLength={5}
                      keyboardType="numbers-and-punctuation"
                    />
                  </View>
                </View>

                <View style={styles.coordField}>
                  <View style={styles.timeLabelRow}>
                    <Text style={styles.timeFieldLabel}>Ends At</Text>
                    <Pressable
                      onPress={() => setEndTime('23:59')}
                      hitSlop={4}
                    >
                      <Text style={styles.nowBtnText}>Midnight</Text>
                    </Pressable>
                  </View>
                  <View style={styles.timeInputWrapper}>
                    <Ionicons name="time-outline" size={16} color={colors.accent} />
                    <TextInput
                      style={styles.timeTextInput}
                      placeholder="HH:MM"
                      placeholderTextColor={colors.muted}
                      value={endTime}
                      onChangeText={setEndTime}
                      maxLength={5}
                      keyboardType="numbers-and-punctuation"
                    />
                  </View>
                </View>
              </View>

              <View style={styles.presetRow}>
                <Text style={styles.presetLabel}>Quick Add:</Text>
                <Pressable
                  style={styles.quickPresetChip}
                  onPress={() => addHoursFromStart(2)}
                >
                  <Text style={styles.quickPresetChipText}>+2h</Text>
                </Pressable>
                <Pressable
                  style={styles.quickPresetChip}
                  onPress={() => addHoursFromStart(4)}
                >
                  <Text style={styles.quickPresetChipText}>+4h</Text>
                </Pressable>
                <Pressable
                  style={styles.quickPresetChip}
                  onPress={() => addHoursFromStart(6)}
                >
                  <Text style={styles.quickPresetChipText}>+6h</Text>
                </Pressable>
                <Pressable
                  style={styles.quickPresetChip}
                  onPress={() => addHoursFromStart(8)}
                >
                  <Text style={styles.quickPresetChipText}>+8h</Text>
                </Pressable>
              </View>

              <View style={styles.timeSummaryBox}>
                <Ionicons name="information-circle-outline" size={15} color={colors.accent} />
                <Text style={styles.timeSummaryText}>{getTimeSummary()}</Text>
              </View>
            </View>
          )}

          <View style={styles.submitContainer}>
            <Button
              label="Create Room"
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
  geoConfigCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surface2,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  geoConfigHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: 4,
  },
  geoConfigTitle: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  gpsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.accent,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
  },
  gpsButtonText: {
    color: colors.onAccent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.bold,
  },
  coordRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  coordField: {
    flex: 1,
  },
  inputMiniLabel: {
    fontSize: fontSize.xs,
    color: colors.muted,
    marginBottom: 4,
    fontWeight: fontWeight.medium,
  },
  coordInput: {
    backgroundColor: colors.surface2,
    color: colors.text,
    fontSize: fontSize.sm,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 4,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.xs,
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
  timeLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  timeFieldLabel: {
    fontSize: fontSize.xs,
    color: colors.muted,
    fontWeight: fontWeight.medium,
  },
  nowBtnText: {
    fontSize: fontSize.xs,
    color: colors.accent,
    fontWeight: fontWeight.bold,
  },
  timeInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface2,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    gap: 6,
  },
  timeTextInput: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.sm,
    paddingVertical: spacing.xs + 4,
  },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: 2,
  },
  presetLabel: {
    fontSize: fontSize.xs,
    color: colors.muted,
    marginRight: 2,
  },
  quickPresetChip: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
  },
  quickPresetChipText: {
    fontSize: fontSize.xs,
    color: colors.text,
    fontWeight: fontWeight.medium,
  },
  timeSummaryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 176, 32, 0.08)',
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    marginTop: 4,
  },
  timeSummaryText: {
    fontSize: fontSize.xs,
    color: colors.accent,
    fontWeight: fontWeight.medium,
  },
});

