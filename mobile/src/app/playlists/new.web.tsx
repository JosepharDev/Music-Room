import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import { createPlaylist, type PlaylistEditLicense, type PlaylistVisibility } from '@/api/playlists';
import { colors } from '@/constants/theme';

type Option<T extends string> = { value: T; title: string; description: string; icon: keyof typeof Ionicons.glyphMap };

const VISIBILITY_OPTIONS: Option<PlaylistVisibility>[] = [
  { value: 'PUBLIC', title: 'Public', description: 'Anyone can discover, view, and listen to this playlist', icon: 'globe-outline' },
  { value: 'PRIVATE', title: 'Private', description: 'Only you and users you invite can view or access', icon: 'lock-closed-outline' },
];

const EDIT_OPTIONS: Option<PlaylistEditLicense>[] = [
  { value: 'OPEN', title: 'Open Editing', description: 'Anyone who can view can add, reorder, and remove tracks', icon: 'people-outline' },
  { value: 'INVITED_ONLY', title: 'Invited Collaborators Only', description: 'Only you and explicitly invited collaborators can edit tracks', icon: 'shield-checkmark-outline' },
];

function Choice({ title, description, icon, selected, onPress }: { title: string; description: string; icon: keyof typeof Ionicons.glyphMap; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={onPress} style={({ hovered }) => [styles.choice, selected && styles.choiceSelected, hovered && !selected && styles.choiceHover]}><View style={styles.choiceTop}><Ionicons name={icon} size={19} color={selected ? colors.accent : colors.muted} /><Text style={[styles.choiceTitle, selected && styles.choiceTitleSelected]}>{title}</Text><View style={[styles.radio, selected && styles.radioSelected]}>{selected ? <View style={styles.radioDot} /> : null}</View></View><Text style={styles.choiceDescription}>{description}</Text></Pressable>;
}

export default function NewPlaylistWeb() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const compact = width < 760;
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<PlaylistVisibility>('PUBLIC');
  const [editLicense, setEditLicense] = useState<PlaylistEditLicense>('OPEN');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/playlists');
  };

  const submit = async () => {
    if (saving) return;
    setError(null);
    if (!title.trim()) { setTitleError('Playlist title is required'); return; }
    setTitleError(null);
    setSaving(true);
    try {
      const playlist = await createPlaylist({ title: title.trim(), description: description.trim() || undefined, visibility, editLicense });
      router.replace({ pathname: '/playlists/[playlistId]', params: { playlistId: playlist.id } } as never);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to create playlist.');
    } finally { setSaving(false); }
  };

  return <ScrollView style={styles.root} contentContainerStyle={[styles.page, compact && styles.pageCompact]} keyboardShouldPersistTaps="handled">
    <View style={styles.topBar}><Pressable accessibilityRole="button" onPress={goBack} style={styles.back}><Ionicons name="arrow-back" size={18} color={colors.muted} /><Text style={styles.backText}>Back to playlists</Text></Pressable><View style={styles.brand}><View style={styles.brandIcon}><Ionicons name="musical-notes" size={18} color={colors.onAccent} /></View><Text style={styles.brandText}>Music Room</Text></View></View>
    <View style={styles.heading}><Text style={styles.eyebrow}>MAKE THE MUSIC YOURS</Text><Text style={styles.title}>Create Playlist</Text><Text style={styles.subtitle}>Create a playlist and choose how to share it.</Text></View>
    <View style={styles.form}>
      {error ? <View accessibilityRole="alert" style={styles.errorBox}><Ionicons name="alert-circle-outline" size={19} color={colors.danger} /><Text style={styles.errorText}>{error}</Text></View> : null}
      <View style={styles.section}><View><Text style={styles.sectionTitle}>Playlist details</Text><Text style={styles.sectionSubtitle}>Give your playlist a name.</Text></View><View style={styles.inputGroup}><Text style={styles.label}>Playlist Title</Text><TextInput accessibilityLabel="Playlist Title" value={title} onChangeText={(value) => { setTitle(value); setTitleError(null); }} placeholder="e.g. Late Night Coding Mix" placeholderTextColor={colors.muted} maxLength={120} style={styles.input} />{titleError ? <Text accessibilityRole="alert" style={styles.fieldError}>{titleError}</Text> : null}</View><View style={styles.inputGroup}><Text style={styles.label}>Description (Optional)</Text><TextInput accessibilityLabel="Description (Optional)" value={description} onChangeText={setDescription} placeholder="What's the vibe of this playlist?" placeholderTextColor={colors.muted} multiline maxLength={500} style={[styles.input, styles.multiline]} /></View></View>
      <View style={styles.divider} />
      <View style={styles.section}><View><Text style={styles.sectionTitle}>Visibility</Text><Text style={styles.sectionSubtitle}>Choose who can discover and listen to your playlist.</Text></View><View style={[styles.choiceRow, compact && styles.choiceColumn]}>{VISIBILITY_OPTIONS.map((option) => <Choice key={option.value} title={option.title} description={option.description} icon={option.icon} selected={visibility === option.value} onPress={() => setVisibility(option.value)} />)}</View></View>
      <View style={styles.divider} />
      <View style={styles.section}><View><Text style={styles.sectionTitle}>Editing Permissions</Text><Text style={styles.sectionSubtitle}>Choose who can add, reorder, and remove tracks.</Text></View><View style={[styles.choiceRow, compact && styles.choiceColumn]}>{EDIT_OPTIONS.map((option) => <Choice key={option.value} title={option.title} description={option.description} icon={option.icon} selected={editLicense === option.value} onPress={() => setEditLicense(option.value)} />)}</View></View>
      <View style={styles.formFooter}><Pressable accessibilityRole="button" onPress={goBack} disabled={saving} style={styles.cancel}><Text style={styles.cancelText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" onPress={() => void submit()} disabled={saving} style={({ pressed }) => [styles.submit, pressed && styles.pressed, saving && styles.disabled]}>{saving ? <ActivityIndicator size="small" color={colors.onAccent} /> : <><Text style={styles.submitText}>Create Playlist</Text><Ionicons name="arrow-forward" size={17} color={colors.onAccent} /></>}</Pressable></View>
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
  fieldError: { color: colors.danger, fontSize: 12 },
  choiceRow: { flexDirection: 'row', gap: 12 },
  choiceColumn: { flexDirection: 'column' },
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
