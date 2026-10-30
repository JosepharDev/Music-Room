import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { type MusicEvent, type VotingLicense, updateRoom } from '@/api/events';
import { type Playlist, type PlaylistEditLicense, updatePlaylist } from '@/api/playlists';
import { colors } from '@/constants/theme';

type Props = {
  visible: boolean;
  resource: { type: 'room'; value: MusicEvent } | { type: 'playlist'; value: Playlist };
  onClose: () => void;
  onSaved: () => void;
};

export function ResourceSettingsModal({ visible, resource, onClose, onSaved }: Props) {
  const [visibility, setVisibility] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');
  const [license, setLicense] = useState<string>('OPEN');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radius, setRadius] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (!visible) { wasOpen.current = false; return; }
    if (wasOpen.current) return;
    wasOpen.current = true;
    setVisibility(resource.value.visibility);
    if (resource.type === 'room') {
      setLicense(resource.value.votingLicense);
      setLatitude(resource.value.latitude?.toString() ?? '');
      setLongitude(resource.value.longitude?.toString() ?? '');
      setRadius(resource.value.radiusKm?.toString() ?? '0.5');
      setStartsAt(resource.value.votingStartsAt ?? '');
      setEndsAt(resource.value.votingEndsAt ?? '');
    } else setLicense(resource.value.editLicense);
    setError(null);
  }, [visible, resource]);

  const save = async () => {
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      if (resource.type === 'playlist') {
        await updatePlaylist(resource.value.id, { visibility, editLicense: license as PlaylistEditLicense });
      } else {
        let geo = {};
        if (license === 'GEO_TEMPORAL') {
          const lat = Number(latitude), lon = Number(longitude), distance = Number(radius);
          const start = new Date(startsAt), end = new Date(endsAt);
          if (!latitude.trim() || !longitude.trim() || !radius.trim() || !Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180 || !Number.isFinite(distance) || distance < 0.01 || !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start >= end) {
            setError('Enter valid coordinates, a radius of at least 0.01 km, and a start before the end. Use ISO date and time with a timezone.');
            return;
          }
          geo = { latitude: lat, longitude: lon, radiusKm: distance, votingStartsAt: start.toISOString(), votingEndsAt: end.toISOString() };
        }
        await updateRoom(resource.value.id, { visibility, votingLicense: license as VotingLicense, ...geo });
      }
      onSaved();
      onClose();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save settings.'); }
    finally { setSaving(false); }
  };

  const choices = resource.type === 'room'
    ? [{ value: 'OPEN', label: 'Everyone' }, { value: 'INVITED_ONLY', label: 'Invited only' }, { value: 'GEO_TEMPORAL', label: 'Location and time' }]
    : [{ value: 'OPEN', label: 'Everyone' }, { value: 'INVITED_ONLY', label: 'Invited collaborators' }];

  return <Modal visible={visible} transparent animationType="fade" onRequestClose={() => { if (!saving) onClose(); }}>
    <View style={styles.backdrop}><View style={styles.dialog}>
      <View style={styles.header}><Text style={styles.title}>{resource.type === 'room' ? 'Room settings' : 'Playlist settings'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close settings" disabled={saving} onPress={onClose}><Ionicons name="close" size={24} color={colors.text} /></Pressable></View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Visibility</Text><View style={styles.options}>{(['PUBLIC', 'PRIVATE'] as const).map((option) => <Pressable key={option} accessibilityRole="radio" accessibilityState={{ selected: visibility === option }} style={[styles.option, visibility === option && styles.selected]} onPress={() => setVisibility(option)}><Text style={[styles.optionText, visibility === option && styles.selectedText]}>{option === 'PUBLIC' ? 'Public' : 'Private'}</Text></Pressable>)}</View>
        <Text style={styles.label}>{resource.type === 'room' ? 'Who can vote?' : 'Who can edit?'}</Text><View style={styles.options}>{choices.map((choice) => <Pressable key={choice.value} accessibilityRole="radio" accessibilityState={{ selected: license === choice.value }} style={[styles.option, license === choice.value && styles.selected]} onPress={() => setLicense(choice.value)}><Text style={[styles.optionText, license === choice.value && styles.selectedText]}>{choice.label}</Text></Pressable>)}</View>
        {resource.type === 'room' && license === 'GEO_TEMPORAL' ? <View style={styles.geo}>
          <Text style={styles.hint}>Provide coordinates, radius in kilometres and times with a timezone (for example 2026-10-30T18:00:00Z).</Text>
          {[{ label: 'Latitude', value: latitude, setter: setLatitude }, { label: 'Longitude', value: longitude, setter: setLongitude }, { label: 'Radius (km)', value: radius, setter: setRadius }, { label: 'Starts at', value: startsAt, setter: setStartsAt }, { label: 'Ends at', value: endsAt, setter: setEndsAt }].map((field) => <View key={field.label} style={styles.field}><Text style={styles.label}>{field.label}</Text><TextInput accessibilityLabel={field.label} style={styles.input} value={field.value} onChangeText={field.setter} autoCapitalize="none" placeholderTextColor={colors.muted} /></View>)}
        </View> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      </ScrollView>
      <View style={styles.footer}><Pressable accessibilityRole="button" disabled={saving} onPress={onClose} style={styles.cancel}><Text style={styles.cancelText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" disabled={saving} onPress={() => void save()} style={styles.save}>{saving ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.saveText}>Save changes</Text>}</Pressable></View>
    </View></View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  dialog: { width: '100%', maxWidth: 560, maxHeight: '90%', backgroundColor: '#171716', borderWidth: 1, borderColor: colors.surface2, borderRadius: 18, overflow: 'hidden' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderColor: colors.surface2 },
  title: { color: colors.text, fontSize: 19, fontWeight: '700' },
  body: { padding: 20, gap: 12 },
  label: { color: colors.text, fontSize: 13, fontWeight: '700' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { paddingHorizontal: 13, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.surface2 },
  selected: { borderColor: colors.accent, backgroundColor: 'rgba(255,176,32,0.1)' },
  optionText: { color: colors.muted, fontSize: 13 },
  selectedText: { color: colors.accent, fontWeight: '700' },
  geo: { gap: 10 },
  field: { gap: 5 },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  input: { color: colors.text, backgroundColor: colors.surface2, borderRadius: 10, minHeight: 44, paddingHorizontal: 12 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18 },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, padding: 16, borderTopWidth: 1, borderColor: colors.surface2 },
  cancel: { padding: 12 },
  cancelText: { color: colors.muted, fontWeight: '600' },
  save: { minWidth: 130, padding: 12, alignItems: 'center', backgroundColor: colors.accent, borderRadius: 999 },
  saveText: { color: colors.onAccent, fontWeight: '700' },
});
