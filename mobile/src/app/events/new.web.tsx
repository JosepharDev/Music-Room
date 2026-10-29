import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import { createRoom, type CreateRoomInput, type RoomVisibility, type VotingLicense } from '@/api/events';
import { colors } from '@/constants/theme';
import { getUserLocation } from '@/lib/location';

const VISIBILITY_OPTIONS: { value: RoomVisibility; title: string; description: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'PUBLIC', title: 'Public', description: 'Anyone can discover and join this room', icon: 'globe-outline' },
  { value: 'PRIVATE', title: 'Private', description: 'Only users you invite can access', icon: 'lock-closed-outline' },
];

const VOTING_OPTIONS: { value: VotingLicense; title: string; description: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'OPEN', title: 'Open Voting', description: 'Everyone in the room can vote on tracks', icon: 'people-outline' },
  { value: 'INVITED_ONLY', title: 'Invited Only', description: 'Only invited guests can cast votes', icon: 'shield-checkmark-outline' },
  { value: 'GEO_TEMPORAL', title: 'Geo & Time Perimeter', description: 'Only guests inside the venue during active hours can vote', icon: 'navigate-circle-outline' },
];

const RADII = [{ label: '100 m', value: 0.1 }, { label: '500 m', value: 0.5 }, { label: '1 km', value: 1 }, { label: '5 km', value: 5 }];
const TIME_PATTERN = /^([0-1]?[0-9]|2[0-3]):([0-5][0-9])$/;

function formatTime(date: Date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function getTimeWindow(startValue: string, endValue: string) {
  const startMatch = TIME_PATTERN.exec(startValue.trim());
  const endMatch = TIME_PATTERN.exec(endValue.trim());
  if (!startMatch || !endMatch) return null;
  const start = new Date();
  start.setHours(Number(startMatch[1]), Number(startMatch[2]), 0, 0);
  const end = new Date(start);
  end.setHours(Number(endMatch[1]), Number(endMatch[2]), 0, 0);
  const nextDay = end <= start;
  if (nextDay) end.setDate(end.getDate() + 1);
  return { start, end, nextDay };
}

function Input({ label, value, onChange, placeholder, multiline = false, maxLength }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; multiline?: boolean; maxLength?: number }) {
  return <View style={styles.inputGroup}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.muted} multiline={multiline} maxLength={maxLength} style={[styles.input, multiline && styles.multiline]} /></View>;
}

function Choice({ title, description, icon, selected, onPress }: { title: string; description: string; icon: keyof typeof Ionicons.glyphMap; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={onPress} style={({ hovered }) => [styles.choice, selected && styles.choiceSelected, hovered && !selected && styles.choiceHover]}><View style={styles.choiceTop}><Ionicons name={icon} size={19} color={selected ? colors.accent : colors.muted} /><Text style={[styles.choiceTitle, selected && styles.choiceTitleSelected]}>{title}</Text><View style={[styles.radio, selected && styles.radioSelected]}>{selected ? <View style={styles.radioDot} /> : null}</View></View><Text style={styles.choiceDescription}>{description}</Text></Pressable>;
}

export default function NewRoomWeb() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const compact = width < 760;
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<RoomVisibility>('PUBLIC');
  const [voting, setVoting] = useState<VotingLicense>('OPEN');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radius, setRadius] = useState(0.5);
  const [startTime, setStartTime] = useState(() => formatTime(new Date()));
  const [endTime, setEndTime] = useState(() => formatTime(new Date(Date.now() + 4 * 3600 * 1000)));
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const window = getTimeWindow(startTime, endTime);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/events');
  };

  const locate = async () => {
    setLocating(true);
    setError(null);
    try {
      const coordinates = await getUserLocation();
      if (!coordinates) setError('Could not read your location. Check browser location permissions or enter coordinates manually.');
      else { setLatitude(coordinates.latitude.toFixed(6)); setLongitude(coordinates.longitude.toFixed(6)); }
    } catch {
      setError('Could not read your location. Check browser location permissions or enter coordinates manually.');
    } finally { setLocating(false); }
  };

  const addHours = (hours: number) => {
    const match = TIME_PATTERN.exec(startTime.trim());
    const start = new Date();
    if (match) start.setHours(Number(match[1]), Number(match[2]), 0, 0);
    setEndTime(formatTime(new Date(start.getTime() + hours * 3600000)));
  };

  const submit = async () => {
    if (saving) return;
    setError(null);
    if (title.trim().length < 2) { setTitleError('Room name must be at least 2 characters'); return; }
    setTitleError(null);
    const payload: CreateRoomInput = { title: title.trim(), description: description.trim() || undefined, visibility, votingLicense: voting };
    if (voting === 'GEO_TEMPORAL') {
      const lat = Number(latitude.trim());
      const lon = Number(longitude.trim());
      if (!latitude.trim() || !longitude.trim() || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        setError('Please provide valid latitude (-90 to 90) and longitude (-180 to 180) coordinates.');
        return;
      }
      if (!window) { setError('Please enter valid start and end times in HH:MM format.'); return; }
      Object.assign(payload, { latitude: lat, longitude: lon, radiusKm: radius, votingStartsAt: window.start.toISOString(), votingEndsAt: window.end.toISOString() });
    }
    setSaving(true);
    try {
      const room = await createRoom(payload);
      router.replace({ pathname: '/events/[eventId]', params: { eventId: room.id } } as never);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to create room.');
    } finally { setSaving(false); }
  };

  return <ScrollView style={styles.root} contentContainerStyle={[styles.page, compact && styles.pageCompact]} keyboardShouldPersistTaps="handled">
    <View style={styles.topBar}><Pressable accessibilityRole="button" onPress={goBack} style={styles.back}><Ionicons name="arrow-back" size={18} color={colors.muted} /><Text style={styles.backText}>Back to rooms</Text></Pressable><View style={styles.brand}><View style={styles.brandIcon}><Ionicons name="musical-notes" size={18} color={colors.onAccent} /></View><Text style={styles.brandText}>Music Room</Text></View></View>
    <View style={styles.heading}><Text style={styles.eyebrow}>LISTEN TOGETHER</Text><Text style={styles.title}>Create Music Room</Text><Text style={styles.subtitle}>Set the vibe and decide how everyone can join in.</Text></View>
    <View style={styles.form}>
      {error ? <View accessibilityRole="alert" style={styles.errorBox}><Ionicons name="alert-circle-outline" size={19} color={colors.danger} /><Text style={styles.errorText}>{error}</Text></View> : null}
      <View style={styles.section}><View><Text style={styles.sectionTitle}>Room details</Text><Text style={styles.sectionSubtitle}>Give your listening room a name.</Text></View><Input label="Room Name" value={title} onChange={(value) => { setTitle(value); setTitleError(null); }} placeholder="e.g. Friday Rooftop Jam" />{titleError ? <Text accessibilityRole="alert" style={styles.fieldError}>{titleError}</Text> : null}<Input label="Description (Optional)" value={description} onChange={setDescription} placeholder="What's the vibe of this room?" multiline /></View>
      <View style={styles.divider} />
      <View style={styles.section}><View><Text style={styles.sectionTitle}>Room Visibility</Text><Text style={styles.sectionSubtitle}>Choose who can discover and access your room.</Text></View><View style={[styles.choiceRow, compact && styles.choiceColumn]}>{VISIBILITY_OPTIONS.map((option) => <Choice key={option.value} title={option.title} description={option.description} icon={option.icon} selected={visibility === option.value} onPress={() => setVisibility(option.value)} />)}</View></View>
      <View style={styles.divider} />
      <View style={styles.section}><View><Text style={styles.sectionTitle}>Voting License</Text><Text style={styles.sectionSubtitle}>Choose who can vote on tracks.</Text></View><View style={styles.votingList}>{VOTING_OPTIONS.map((option) => <Choice key={option.value} title={option.title} description={option.description} icon={option.icon} selected={voting === option.value} onPress={() => { setVoting(option.value); setError(null); }} />)}</View>
        {voting === 'GEO_TEMPORAL' ? <View style={styles.geoCard}><View style={styles.geoHeader}><Ionicons name="location-outline" size={19} color={colors.accent} /><Text style={styles.geoTitle}>Venue Geofence Setup</Text></View><Text style={styles.geoDescription}>Set the venue location and when voting is available.</Text><Pressable accessibilityRole="button" disabled={locating} onPress={() => void locate()} style={[styles.locationButton, locating && styles.disabled]}>{locating ? <ActivityIndicator size="small" color={colors.accent} /> : <Ionicons name="locate-outline" size={17} color={colors.accent} />}<Text style={styles.locationButtonText}>{locating ? 'Getting location...' : 'Use Current GPS Location'}</Text></Pressable><View style={[styles.inputRow, compact && styles.inputColumn]}><View style={styles.inputHalf}><Input label="Latitude" value={latitude} onChange={setLatitude} placeholder="e.g. 33.5731" /></View><View style={styles.inputHalf}><Input label="Longitude" value={longitude} onChange={setLongitude} placeholder="e.g. -7.5898" /></View></View><View style={styles.inputGroup}><Text style={styles.label}>Voting Radius</Text><View style={styles.chips}>{RADII.map((item) => <Pressable key={item.value} accessibilityRole="radio" accessibilityState={{ selected: radius === item.value }} onPress={() => setRadius(item.value)} style={[styles.chip, radius === item.value && styles.chipSelected]}><Text style={[styles.chipText, radius === item.value && styles.chipTextSelected]}>{item.label}</Text></Pressable>)}</View></View><View style={styles.inputGroup}><Text style={styles.label}>Voting Time Window</Text><View style={[styles.inputRow, compact && styles.inputColumn]}><View style={styles.inputHalf}><Input label="Starts At" value={startTime} onChange={setStartTime} placeholder="HH:MM" maxLength={5} /><Pressable onPress={() => setStartTime(formatTime(new Date()))}><Text style={styles.quickText}>Now</Text></Pressable></View><View style={styles.inputHalf}><Input label="Ends At" value={endTime} onChange={setEndTime} placeholder="HH:MM" maxLength={5} /><Pressable onPress={() => setEndTime('23:59')}><Text style={styles.quickText}>23:59</Text></Pressable></View></View></View><View style={styles.quickRow}><Text style={styles.quickLabel}>Quick Add:</Text>{[2, 4, 6, 8].map((hours) => <Pressable key={hours} onPress={() => addHours(hours)} style={styles.quickChip}><Text style={styles.quickChipText}>+{hours}h</Text></Pressable>)}</View><View style={styles.summary}><Ionicons name="information-circle-outline" size={16} color={colors.accent} /><Text style={styles.summaryText}>{window ? `Active from ${startTime} to ${endTime}${window.nextDay ? ' (tomorrow)' : ''} — ${((window.end.getTime() - window.start.getTime()) / 3600000).toFixed(1)}h window` : 'Enter times in HH:MM format'}</Text></View></View> : null}
      </View>
      <View style={styles.formFooter}><Pressable accessibilityRole="button" onPress={goBack} disabled={saving} style={styles.cancel}><Text style={styles.cancelText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" onPress={() => void submit()} disabled={saving} style={({ pressed }) => [styles.submit, pressed && styles.pressed, saving && styles.disabled]}>{saving ? <ActivityIndicator size="small" color={colors.onAccent} /> : <><Text style={styles.submitText}>Create Room</Text><Ionicons name="arrow-forward" size={17} color={colors.onAccent} /></>}</Pressable></View>
    </View>
  </ScrollView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { width: '100%', maxWidth: 1050, alignSelf: 'center', paddingHorizontal: 24, paddingBottom: 70 },
  pageCompact: { paddingHorizontal: 18 },
  topBar: { minHeight: 86, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: '#292929', gap: 12 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8 },
  backText: { color: colors.muted, fontSize: 13 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: colors.accent },
  brandText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  heading: { paddingTop: 38, paddingBottom: 26, gap: 7 },
  eyebrow: { color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.text, fontSize: 32, fontWeight: '700' },
  subtitle: { color: colors.muted, fontSize: 15 },
  form: { borderRadius: 20, borderWidth: 1, borderColor: colors.surface2, backgroundColor: '#161616', padding: 24, gap: 24 },
  section: { gap: 16 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  sectionSubtitle: { color: colors.muted, fontSize: 13, marginTop: 5, lineHeight: 19 },
  divider: { height: 1, backgroundColor: colors.surface2 },
  inputGroup: { gap: 7 },
  label: { color: '#dedbd4', fontSize: 13, fontWeight: '600' },
  input: { minHeight: 48, borderWidth: 1, borderColor: '#39362f', borderRadius: 11, backgroundColor: '#201f1c', paddingHorizontal: 14, paddingVertical: 12, color: colors.text, fontSize: 14 },
  multiline: { minHeight: 85, textAlignVertical: 'top' },
  fieldError: { color: colors.danger, fontSize: 12, marginTop: -10 },
  choiceRow: { flexDirection: 'row', gap: 12 },
  choiceColumn: { flexDirection: 'column' },
  votingList: { gap: 10 },
  choice: { flex: 1, borderRadius: 13, borderWidth: 1, borderColor: '#37342e', backgroundColor: '#1c1b19', padding: 15, gap: 8 },
  choiceSelected: { borderColor: colors.accent, backgroundColor: 'rgba(255,176,32,0.06)' },
  choiceHover: { borderColor: '#6b6253' },
  choiceTop: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  choiceTitle: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '700' },
  choiceTitleSelected: { color: colors.accent },
  choiceDescription: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  radio: { width: 17, height: 17, borderRadius: 9, borderWidth: 1, borderColor: '#77736c', alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: colors.accent },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent },
  geoCard: { gap: 15, padding: 18, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,176,32,0.2)', backgroundColor: 'rgba(255,176,32,0.035)' },
  geoHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  geoTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  geoDescription: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  locationButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 13, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,176,32,0.3)' },
  locationButtonText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  inputRow: { flexDirection: 'row', gap: 12 },
  inputColumn: { flexDirection: 'column' },
  inputHalf: { flex: 1, gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: colors.surface2, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999 },
  chipSelected: { backgroundColor: colors.accent },
  chipText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  chipTextSelected: { color: colors.onAccent },
  quickText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  quickLabel: { color: colors.muted, fontSize: 12 },
  quickChip: { backgroundColor: colors.surface2, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 11 },
  quickChipText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 9, padding: 10, backgroundColor: 'rgba(255,176,32,0.08)' },
  summaryText: { flex: 1, color: colors.accent, fontSize: 12 },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 13, borderRadius: 10, backgroundColor: 'rgba(255,107,107,0.1)' },
  errorText: { color: colors.danger, flex: 1, fontSize: 13, lineHeight: 19 },
  formFooter: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.surface2, paddingTop: 20 },
  cancel: { paddingVertical: 13, paddingHorizontal: 18 },
  cancelText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  submit: { minWidth: 160, minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderRadius: 999, backgroundColor: colors.accent, paddingHorizontal: 19 },
  submitText: { color: colors.onAccent, fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.5 },
});
