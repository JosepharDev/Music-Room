import React, { useCallback, useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ApiError } from '@/api/errors';
import {
  getMyProfile,
  ProfileVisibility,
  updateMyProfile,
  UpdateProfileDto,
  UserProfile,
  VisibilitySettings,
} from '@/api/profiles';
import { Avatar } from '@/components/Avatar';
import { colors } from '@/constants/theme';
import { useAuth } from '@/store/auth';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

const GENRES = [
  'Rock', 'Hip-hop', 'Electronic', 'Jazz', 'Pop', 'R&B', 'Indie',
  'Classical', 'Metal', 'Lo-Fi', 'Reggae', 'Techno', 'House', 'Ambient',
];

const VISIBILITY: { value: ProfileVisibility; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'PUBLIC', label: 'Public', icon: 'globe-outline' },
  { value: 'FRIENDS', label: 'Friends', icon: 'people-outline' },
  { value: 'PRIVATE', label: 'Private', icon: 'lock-closed-outline' },
];

const PRIVACY_FIELDS: { key: keyof VisibilitySettings; label: string; note?: string }[] = [
  { key: 'username', label: 'Username' },
  { key: 'email', label: 'Email', note: 'Your sign-in address is managed by account security.' },
  { key: 'city', label: 'City' },
  { key: 'country', label: 'Country' },
  { key: 'age', label: 'Age' },
  { key: 'musicalPreferences', label: 'Music preferences' },
];

const defaultVisibility: VisibilitySettings = {
  username: 'PUBLIC', email: 'PRIVATE', city: 'PRIVATE', country: 'PRIVATE',
  age: 'PRIVATE', musicalPreferences: 'PRIVATE',
};

function VisibilityBadge({ value }: { value: ProfileVisibility }) {
  const option = VISIBILITY.find(({ value: candidate }) => candidate === value) ?? VISIBILITY[2];
  return (
    <View style={[styles.badge, value === 'FRIENDS' && styles.badgeFriends, value === 'PRIVATE' && styles.badgePrivate]}>
      <Ionicons name={option.icon} size={13} color={value === 'FRIENDS' ? '#c4b5fd' : value === 'PRIVATE' ? colors.muted : colors.accent} />
      <Text style={[styles.badgeText, value === 'FRIENDS' && styles.badgeTextFriends, value === 'PRIVATE' && styles.badgeTextPrivate]}>{option.label}</Text>
    </View>
  );
}

function ActionButton({
  label, icon, onPress, secondary = false, disabled = false,
}: { label: string; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ hovered, pressed }) => [styles.actionButton, secondary && styles.actionButtonSecondary, hovered && styles.actionButtonHover, pressed && styles.pressed, disabled && styles.disabled]}
    >
      {icon ? <Ionicons name={icon} size={17} color={secondary ? colors.text : colors.onAccent} /> : null}
      <Text style={[styles.actionButtonText, secondary && styles.actionButtonTextSecondary]}>{label}</Text>
    </Pressable>
  );
}

function VisibilityPicker({
  value, onChange,
}: { value: ProfileVisibility; onChange: (value: ProfileVisibility) => void }) {
  return (
    <View style={styles.visibilityPicker}>
      {VISIBILITY.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={({ hovered }) => [styles.visibilityChoice, selected && styles.visibilityChoiceSelected, hovered && !selected && styles.visibilityChoiceHover]}
          >
            <Text style={[styles.visibilityChoiceText, selected && styles.visibilityChoiceTextSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function ProfileWeb() {
  const user = useAuth((state) => state.user);
  const signOut = useAuth((state) => state.signOut);
  const updateUser = useAuth((state) => state.updateUser);
  const { width } = useWindowDimensions();
  const compact = width < 760;

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [tab, setTab] = useState<'info' | 'privacy'>('info');
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [age, setAge] = useState('');
  const [genres, setGenres] = useState<string[]>([]);
  const [customGenre, setCustomGenre] = useState('');
  const [visibility, setVisibility] = useState<VisibilitySettings>(defaultVisibility);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setProfile(await getMyProfile());
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Unable to load your profile. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    getMyProfile()
      .then((data) => {
        if (mounted) {
          setProfile(data);
          setError(null);
        }
      })
      .catch((cause) => {
        if (mounted) setError(cause instanceof ApiError ? cause.message : 'Unable to load your profile. Check your connection and try again.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => { mounted = false; };
  }, []);

  const openEditor = () => {
    if (!profile) return;
    setUsername(profile.username);
    setCity(profile.city ?? '');
    setCountry(profile.country ?? '');
    setAge(profile.age === null ? '' : String(profile.age));
    setGenres([...profile.musicalPreferences]);
    setVisibility({ ...profile.visibility });
    setEditError(null);
    setTab('info');
    setEditing(true);
  };

  const addGenre = () => {
    const next = customGenre.trim();
    if (!next) return;
    if (next.length > 50) return setEditError('Preference names must be under 50 characters.');
    if (genres.length >= 50) return setEditError('You can have at most 50 music preferences.');
    if (!genres.some((genre) => genre.toLowerCase() === next.toLowerCase())) setGenres((items) => [...items, next]);
    setCustomGenre('');
    setEditError(null);
  };

  const toggleGenre = (genre: string) => {
    const exists = genres.some((item) => item.toLowerCase() === genre.toLowerCase());
    if (exists) setGenres((items) => items.filter((item) => item.toLowerCase() !== genre.toLowerCase()));
    else if (genres.length >= 50) setEditError('You can have at most 50 music preferences.');
    else setGenres((items) => [...items, genre]);
  };

  const saveProfile = async () => {
    if (!profile) return;
    setEditError(null);
    const nextUsername = username.trim();
    if (!nextUsername) return setEditError('Username cannot be empty.');
    if (nextUsername.length > 50) return setEditError('Username must not exceed 50 characters.');
    let parsedAge: number | null = null;
    if (age.trim()) {
      const value = Number(age);
      if (!Number.isInteger(value) || value < 0 || value > 150) return setEditError('Age must be a whole number between 0 and 150.');
      parsedAge = value;
    }
    const payload: UpdateProfileDto = {};
    if (nextUsername !== profile.username) payload.username = nextUsername;
    const nextCity = city.trim() || null;
    const nextCountry = country.trim() || null;
    if (nextCity !== (profile.city ?? null)) payload.city = nextCity;
    if (nextCountry !== (profile.country ?? null)) payload.country = nextCountry;
    if (parsedAge !== profile.age) payload.age = parsedAge;
    if (genres.length !== profile.musicalPreferences.length || genres.some((item, index) => item !== profile.musicalPreferences[index])) payload.musicalPreferences = genres;
    const changedVisibility: Partial<VisibilitySettings> = {};
    (Object.keys(visibility) as (keyof VisibilitySettings)[]).forEach((key) => {
      if (visibility[key] !== profile.visibility[key]) changedVisibility[key] = visibility[key];
    });
    if (Object.keys(changedVisibility).length) payload.visibility = changedVisibility;
    if (!Object.keys(payload).length) return setEditing(false);

    setSaving(true);
    try {
      const updated = await updateMyProfile(payload);
      setProfile(updated);
      if (payload.username && payload.username !== user?.username) await updateUser({ username: payload.username, displayName: payload.username });
      setEditing(false);
      setToast('Profile updated successfully.');
      setTimeout(() => setToast(null), 3000);
    } catch (cause) {
      setEditError(cause instanceof ApiError ? (cause.status === 409 ? 'That username is already taken.' : cause.message) : 'Could not save your changes. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const displayName = profile?.username ?? user?.username ?? 'You';
  const location = [profile?.city, profile?.country].filter(Boolean).join(', ') || 'Not set';
  const fields: { label: string; value: string; icon: keyof typeof Ionicons.glyphMap; visibility?: ProfileVisibility }[] = [
    { label: 'Username', value: `@${displayName}`, icon: 'person-outline', visibility: profile?.visibility.username },
    { label: 'Email', value: profile?.email ?? user?.email ?? 'No email available', icon: 'mail-outline', visibility: profile?.visibility.email },
    { label: 'Location', value: location, icon: 'location-outline', visibility: profile?.visibility.city === profile?.visibility.country ? profile?.visibility.city : 'PRIVATE' },
    { label: 'Age', value: profile?.age == null ? 'Not set' : `${profile.age} years old`, icon: 'calendar-outline', visibility: profile?.visibility.age },
  ];

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={colors.accent} /><Text style={styles.muted}>Loading your profile…</Text></View>;
  if (error && !profile) return (
    <View style={styles.center}>
      <View style={styles.stateIcon}><Ionicons name="cloud-offline-outline" size={25} color={colors.accent} /></View>
      <Text style={styles.stateTitle}>Your profile isn’t available</Text>
      <Text style={styles.stateBody}>{error}</Text>
      <ActionButton label="Try again" icon="refresh-outline" onPress={() => void loadProfile()} />
      <Pressable onPress={() => setConfirmSignOut(true)}><Text style={styles.signOutText}>Sign out</Text></Pressable>
      <ConfirmDialog visible={confirmSignOut} onClose={() => setConfirmSignOut(false)} onConfirm={() => void signOut()} />
    </View>
  );

  return (
    <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
      <View style={styles.pageHeader}>
        <View>
          <Text style={styles.eyebrow}>YOUR SPACE</Text>
          <Text style={styles.pageTitle}>Profile</Text>
          <Text style={styles.pageSubtitle}>Your details and the music you like to share.</Text>
        </View>
        <ActionButton label="Edit profile" icon="create-outline" onPress={openEditor} />
      </View>

      {toast ? <View style={styles.toast}><Ionicons name="checkmark-circle" size={18} color="#4ade80" /><Text style={styles.toastText}>{toast}</Text></View> : null}

      <View style={[styles.topGrid, compact && styles.topGridCompact]}>
        <View style={styles.heroCard}>
          <View style={styles.heroAccent} />
          <View style={styles.heroContent}>
            <Avatar name={displayName} size={82} />
            <View style={styles.heroIdentity}>
              <Text style={styles.heroOverline}>MUSIC ROOM MEMBER</Text>
              <View style={styles.heroNameLine}>
                <Text style={styles.heroName}>{displayName}</Text>
                {profile?.visibility.username ? <VisibilityBadge value={profile.visibility.username} /> : null}
              </View>
              <Text style={styles.heroEmail}>{profile?.email ?? user?.email ?? 'No email available'}</Text>
            </View>
          </View>
          <View style={styles.heroFooter}>
            <Ionicons name="musical-notes-outline" size={16} color={colors.accent} />
            <Text style={styles.heroFooterText}>A little more room for your taste.</Text>
          </View>
        </View>
        <View style={styles.statsCard}>
          <Text style={styles.cardEyebrow}>YOUR PROFILE</Text>
          <View style={styles.statRow}>
            <View style={styles.statIcon}><Ionicons name="musical-notes-outline" size={17} color={colors.accent} /></View>
            <View style={styles.statCopy}><Text style={styles.statValue}>{profile?.musicalPreferences.length ?? 0}</Text><Text style={styles.statLabel}>music preferences</Text></View>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statRow}>
            <View style={styles.statIcon}><Ionicons name="location-outline" size={17} color={colors.accent} /></View>
            <View style={styles.statCopy}><Text numberOfLines={1} style={styles.statValue}>{profile?.city || profile?.country || '—'}</Text><Text style={styles.statLabel}>location</Text></View>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statRow}>
            <View style={styles.statIcon}><Ionicons name="calendar-outline" size={17} color={colors.accent} /></View>
            <View style={styles.statCopy}><Text style={styles.statValue}>{profile?.age ?? '—'}</Text><Text style={styles.statLabel}>age</Text></View>
          </View>
        </View>
      </View>

      <View style={[styles.detailsGrid, compact && styles.detailsGridCompact]}>
        <View style={styles.card}>
          <View style={styles.sectionHeading}><View><Text style={styles.sectionTitle}>Personal details</Text><Text style={styles.sectionSubtitle}>Information on your profile</Text></View><Ionicons name="person-circle-outline" size={22} color={colors.accent} /></View>
          <View style={styles.detailList}>
            {fields.map((field, index) => (
              <View key={field.label} style={[styles.detailRow, index === fields.length - 1 && styles.detailRowLast]}>
                <View style={styles.detailIcon}><Ionicons name={field.icon} size={18} color={colors.accent} /></View>
                <View style={styles.detailCopy}><Text style={styles.detailLabel}>{field.label}</Text><Text selectable style={styles.detailValue}>{field.value}</Text></View>
                {field.visibility ? <VisibilityBadge value={field.visibility} /> : null}
              </View>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.sectionHeading}><View><Text style={styles.sectionTitle}>Music preferences</Text><Text style={styles.sectionSubtitle}>Genres, artists, and sounds you enjoy</Text></View><Ionicons name="headset-outline" size={21} color={colors.accent} /></View>
          {profile?.musicalPreferences.length ? (
            <View style={styles.genreWrap}>{profile.musicalPreferences.map((genre) => <View key={genre} style={styles.genreChip}><Text style={styles.genreText}>{genre}</Text></View>)}</View>
          ) : (
            <View style={styles.emptyMusic}><View style={styles.emptyMusicIcon}><Ionicons name="musical-notes-outline" size={21} color={colors.accent} /></View><Text style={styles.emptyMusicTitle}>Your taste starts here</Text><Text style={styles.emptyMusicBody}>Add a few genres or artists to make your profile feel like yours.</Text><Pressable onPress={openEditor} style={styles.textAction}><Text style={styles.textActionLabel}>Add music preferences</Text><Ionicons name="arrow-forward" size={14} color={colors.accent} /></Pressable></View>
          )}
          {profile?.musicalPreferences.length ? <View style={styles.privacyLine}><Ionicons name="eye-outline" size={15} color={colors.muted} /><Text style={styles.privacyLineText}>Visible to</Text><VisibilityBadge value={profile.visibility.musicalPreferences} /></View> : null}
        </View>
      </View>

      <View style={[styles.privacyNotice, compact && styles.privacyNoticeCompact]}>
        <View style={styles.privacyNoticeIcon}><Ionicons name="shield-checkmark-outline" size={20} color={colors.accent} /></View>
        <View style={styles.privacyNoticeCopy}><Text style={styles.privacyNoticeTitle}>You’re in control of your privacy</Text><Text style={styles.privacyNoticeBody}>Choose what other members can see. “Friends” visibility will apply once friend connections are available.</Text></View>
        <Pressable onPress={() => { openEditor(); setTab('privacy'); }} style={styles.privacyManage}><Text style={styles.privacyManageText}>Manage privacy</Text><Ionicons name="arrow-forward" size={14} color={colors.accent} /></Pressable>
      </View>

      <View style={styles.accountFooter}>
        <View><Text style={styles.accountFooterTitle}>Account</Text><Text style={styles.accountFooterBody}>Sign out of Music Room on this device.</Text></View>
        <Pressable onPress={() => setConfirmSignOut(true)} style={({ hovered, pressed }) => [styles.signOutButton, hovered && styles.signOutHover, pressed && styles.pressed]}><Ionicons name="log-out-outline" size={17} color="#ff8a80" /><Text style={styles.signOutButtonText}>Sign out</Text></Pressable>
      </View>

      <EditDialog
        visible={editing} compact={compact} tab={tab} setTab={setTab} onClose={() => setEditing(false)} onSave={() => void saveProfile()}
        saving={saving} error={editError} username={username} setUsername={setUsername} city={city} setCity={setCity}
        country={country} setCountry={setCountry} age={age} setAge={setAge} genres={genres} customGenre={customGenre}
        setCustomGenre={setCustomGenre} addGenre={addGenre} toggleGenre={toggleGenre} removeGenre={(genre) => setGenres((items) => items.filter((item) => item !== genre))}
        visibility={visibility} setVisibility={(key, value) => setVisibility((current) => ({ ...current, [key]: value }))}
      />
      <ConfirmDialog visible={confirmSignOut} onClose={() => setConfirmSignOut(false)} onConfirm={() => void signOut()} />
    </ScrollView>
  );
}

function InputField({ label, value, onChangeText, placeholder, maxLength, numeric = false }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; maxLength?: number; numeric?: boolean }) {
  return <View style={styles.inputGroup}><Text style={styles.inputLabel}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.muted} maxLength={maxLength} keyboardType={numeric ? 'number-pad' : 'default'} style={styles.input} /></View>;
}

function EditDialog(props: {
  visible: boolean; compact: boolean; tab: 'info' | 'privacy'; setTab: (tab: 'info' | 'privacy') => void; onClose: () => void; onSave: () => void;
  saving: boolean; error: string | null; username: string; setUsername: (value: string) => void; city: string; setCity: (value: string) => void;
  country: string; setCountry: (value: string) => void; age: string; setAge: (value: string) => void; genres: string[];
  customGenre: string; setCustomGenre: (value: string) => void; addGenre: () => void; toggleGenre: (genre: string) => void; removeGenre: (genre: string) => void;
  visibility: VisibilitySettings; setVisibility: (key: keyof VisibilitySettings, value: ProfileVisibility) => void;
}) {
  return (
    <Modal visible={props.visible} transparent animationType="fade" onRequestClose={props.onClose}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.dialog, props.compact && styles.dialogCompact]}>
          <View style={styles.dialogHeader}>
            <View><Text style={styles.dialogEyebrow}>PROFILE SETTINGS</Text><Text style={styles.dialogTitle}>Edit your profile</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close edit profile" onPress={props.onClose} style={styles.closeButton}><Ionicons name="close" size={21} color={colors.text} /></Pressable>
          </View>
          <View style={styles.dialogTabs}>
            {(['info', 'privacy'] as const).map((tab) => <Pressable key={tab} onPress={() => props.setTab(tab)} style={[styles.dialogTab, props.tab === tab && styles.dialogTabActive]}><Ionicons name={tab === 'info' ? 'person-circle-outline' : 'shield-outline'} size={16} color={props.tab === tab ? colors.accent : colors.muted} /><Text style={[styles.dialogTabText, props.tab === tab && styles.dialogTabTextActive]}>{tab === 'info' ? 'Info & taste' : 'Privacy controls'}</Text></Pressable>)}
          </View>
          {props.error ? <View style={styles.editError}><Ionicons name="alert-circle-outline" size={17} color={colors.danger} /><Text style={styles.editErrorText}>{props.error}</Text></View> : null}
          <ScrollView style={styles.dialogScroll} contentContainerStyle={styles.dialogBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {props.tab === 'info' ? <>
              <InputField label="Username" value={props.username} onChangeText={props.setUsername} placeholder="Your username" maxLength={50} />
              <View style={[styles.inputRow, props.compact && styles.inputRowCompact]}><View style={styles.inputHalf}><InputField label="City" value={props.city} onChangeText={props.setCity} placeholder="e.g. Oujda" maxLength={100} /></View><View style={styles.inputHalf}><InputField label="Country" value={props.country} onChangeText={props.setCountry} placeholder="e.g. Morocco" maxLength={100} /></View></View>
              <InputField label="Age" value={props.age} onChangeText={props.setAge} placeholder="Optional" maxLength={3} numeric />
              <View style={styles.genreEditor}>
                <View><Text style={styles.editorSectionTitle}>Music preferences <Text style={styles.genreCount}>{props.genres.length}/50</Text></Text><Text style={styles.editorHint}>Pick genres or add artists and moods you enjoy.</Text></View>
                {props.genres.length ? <View style={styles.selectedGenreWrap}>{props.genres.map((genre) => <Pressable key={genre} onPress={() => props.removeGenre(genre)} style={styles.selectedGenre}><Text style={styles.selectedGenreText}>{genre}</Text><Ionicons name="close-circle" size={15} color={colors.onAccent} /></Pressable>)}</View> : <Text style={styles.noGenre}>No preferences selected yet.</Text>}
                <View style={styles.addGenreRow}><TextInput value={props.customGenre} onChangeText={props.setCustomGenre} onSubmitEditing={props.addGenre} placeholder="Add a genre, artist, or mood" placeholderTextColor={colors.muted} maxLength={50} style={styles.genreInput} /><Pressable accessibilityRole="button" accessibilityLabel="Add custom preference" onPress={props.addGenre} style={[styles.addGenreButton, !props.customGenre.trim() && styles.disabled]}><Ionicons name="add" size={19} color={colors.onAccent} /></Pressable></View>
                <Text style={styles.popularLabel}>POPULAR GENRES</Text>
                <View style={styles.genreSuggestionWrap}>{GENRES.map((genre) => { const selected = props.genres.some((item) => item.toLowerCase() === genre.toLowerCase()); return <Pressable key={genre} onPress={() => props.toggleGenre(genre)} style={[styles.genreSuggestion, selected && styles.genreSuggestionSelected]}><Text style={[styles.genreSuggestionText, selected && styles.genreSuggestionTextSelected]}>{genre}</Text></Pressable>; })}</View>
              </View>
            </> : <>
              <View style={styles.privacyIntro}><Ionicons name="information-circle-outline" size={19} color={colors.accent} /><Text style={styles.privacyIntroText}>Set who can see each part of your profile. Private information stays hidden from other members.</Text></View>
              {PRIVACY_FIELDS.map(({ key, label, note }) => <View key={key} style={styles.privacySetting}><View style={styles.privacySettingHeader}><View style={styles.privacySettingCopy}><Text style={styles.privacySettingTitle}>{label}</Text>{note ? <Text style={styles.privacySettingNote}>{note}</Text> : null}</View><VisibilityBadge value={props.visibility[key]} /></View><VisibilityPicker value={props.visibility[key]} onChange={(value) => props.setVisibility(key, value)} /></View>)}
            </>}
          </ScrollView>
          <View style={styles.dialogFooter}><Pressable onPress={props.onClose} style={styles.cancelButton}><Text style={styles.cancelButtonText}>Cancel</Text></Pressable><Pressable onPress={props.onSave} disabled={props.saving} style={({ pressed }) => [styles.saveButton, pressed && styles.pressed, props.saving && styles.disabled]}>{props.saving ? <ActivityIndicator color={colors.onAccent} size="small" /> : <><Text style={styles.saveButtonText}>Save changes</Text><Ionicons name="arrow-forward" size={16} color={colors.onAccent} /></>}</Pressable></View>
        </View>
      </View>
    </Modal>
  );
}

function ConfirmDialog({ visible, onClose, onConfirm }: { visible: boolean; onClose: () => void; onConfirm: () => void }) {
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}><View style={styles.modalBackdrop}><View style={styles.confirmDialog}><View style={styles.confirmIcon}><Ionicons name="log-out-outline" size={22} color="#ff8a80" /></View><Text style={styles.dialogTitle}>Sign out?</Text><Text style={styles.confirmText}>Are you sure you want to sign out of Music Room?</Text><View style={styles.confirmActions}><Pressable onPress={onClose} style={styles.cancelButton}><Text style={styles.cancelButtonText}>Stay signed in</Text></Pressable><Pressable onPress={onConfirm} style={styles.confirmSignOut}><Text style={styles.confirmSignOutText}>Sign out</Text></Pressable></View></View></View></Modal>;
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 28, paddingTop: 38, paddingBottom: 64, gap: 22 },
  center: { minHeight: 520, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 },
  muted: { color: colors.muted, fontSize: 14 },
  pageHeader: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 20, marginBottom: 4 },
  eyebrow: { color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 1.6, marginBottom: 8 },
  pageTitle: { color: colors.text, fontSize: 34, fontWeight: '800', letterSpacing: -0.7 },
  pageSubtitle: { color: colors.muted, fontSize: 15, marginTop: 7 },
  actionButton: { minHeight: 44, paddingHorizontal: 17, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, backgroundColor: colors.accent, borderWidth: 1, borderColor: colors.accent },
  actionButtonSecondary: { backgroundColor: colors.surface, borderColor: colors.surface2 },
  actionButtonHover: { opacity: 0.88 },
  actionButtonText: { color: colors.onAccent, fontSize: 14, fontWeight: '700' },
  actionButtonTextSecondary: { color: colors.text },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.5 },
  toast: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 8, borderWidth: 1, borderColor: 'rgba(74,222,128,0.2)', backgroundColor: '#10251b', paddingVertical: 10, paddingHorizontal: 15, borderRadius: 12 },
  toastText: { color: '#bbf7d0', fontSize: 13, fontWeight: '600' },
  topGrid: { flexDirection: 'row', gap: 16 },
  topGridCompact: { flexDirection: 'column' },
  heroCard: { flex: 1.6, minHeight: 222, justifyContent: 'space-between', overflow: 'hidden', borderWidth: 1, borderColor: '#393329', borderRadius: 20, backgroundColor: '#191815', padding: 26 },
  heroAccent: { position: 'absolute', top: -96, right: -10, width: 250, height: 250, borderRadius: 130, borderWidth: 1, borderColor: 'rgba(255,176,32,0.08)', backgroundColor: 'rgba(255,176,32,0.035)' },
  heroContent: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  heroIdentity: { flex: 1, gap: 6 },
  heroOverline: { color: colors.accent, fontSize: 10, fontWeight: '700', letterSpacing: 1.4 },
  heroNameLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  heroName: { color: colors.text, fontSize: 27, fontWeight: '800' },
  heroEmail: { color: colors.muted, fontSize: 14 },
  heroFooter: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 15, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.07)' },
  heroFooterText: { color: '#c3bfb6', fontSize: 13 },
  statsCard: { flex: 1, minWidth: 230, borderWidth: 1, borderColor: colors.surface2, borderRadius: 20, backgroundColor: '#151515', paddingHorizontal: 22, paddingVertical: 20, gap: 14 },
  cardEyebrow: { color: colors.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1.3 },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: 'rgba(255,176,32,0.1)', alignItems: 'center', justifyContent: 'center' },
  statCopy: { flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  statValue: { color: colors.text, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  statLabel: { color: colors.muted, fontSize: 12 },
  statDivider: { height: 1, backgroundColor: colors.surface2, marginLeft: 46 },
  detailsGrid: { flexDirection: 'row', alignItems: 'stretch', gap: 16 },
  detailsGridCompact: { flexDirection: 'column' },
  card: { flex: 1, minWidth: 0, borderWidth: 1, borderColor: colors.surface2, borderRadius: 18, backgroundColor: '#151515', padding: 22, gap: 20 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  sectionSubtitle: { color: colors.muted, fontSize: 12, marginTop: 5 },
  detailList: { gap: 0 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#292929' },
  detailRowLast: { borderBottomWidth: 0, paddingBottom: 0 },
  detailIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: 'rgba(255,176,32,0.08)' },
  detailCopy: { flex: 1, minWidth: 0, gap: 3 },
  detailLabel: { color: colors.muted, fontSize: 11 },
  detailValue: { color: colors.text, fontSize: 14, fontWeight: '600' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,176,32,0.25)', backgroundColor: 'rgba(255,176,32,0.1)', paddingHorizontal: 9, paddingVertical: 5 },
  badgeFriends: { borderColor: 'rgba(196,181,253,0.22)', backgroundColor: 'rgba(167,139,250,0.1)' },
  badgePrivate: { borderColor: colors.surface2, backgroundColor: '#222' },
  badgeText: { color: colors.accent, fontSize: 10, fontWeight: '700' },
  badgeTextFriends: { color: '#c4b5fd' },
  badgeTextPrivate: { color: colors.muted },
  genreWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  genreChip: { borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,176,32,0.2)', backgroundColor: 'rgba(255,176,32,0.07)', paddingHorizontal: 12, paddingVertical: 7 },
  genreText: { color: '#ffd27a', fontSize: 12, fontWeight: '600' },
  emptyMusic: { alignItems: 'center', justifyContent: 'center', flex: 1, minHeight: 190, padding: 15, gap: 9 },
  emptyMusicIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: 'rgba(255,176,32,0.1)' },
  emptyMusicTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  emptyMusicBody: { color: colors.muted, fontSize: 12, textAlign: 'center', lineHeight: 18, maxWidth: 270 },
  textAction: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8 },
  textActionLabel: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  privacyLine: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: colors.surface2, paddingTop: 14 },
  privacyLineText: { color: colors.muted, fontSize: 12, flex: 1 },
  privacyNotice: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderColor: 'rgba(255,176,32,0.17)', borderRadius: 15, backgroundColor: 'rgba(255,176,32,0.055)', padding: 17 },
  privacyNoticeCompact: { alignItems: 'flex-start', flexWrap: 'wrap' },
  privacyNoticeIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,176,32,0.1)' },
  privacyNoticeCopy: { flex: 1, minWidth: 180, gap: 4 },
  privacyNoticeTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  privacyNoticeBody: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  privacyManage: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 8 },
  privacyManageText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  accountFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 15, borderTopWidth: 1, borderTopColor: '#292929', paddingTop: 20, marginTop: 2 },
  accountFooterTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  accountFooterBody: { color: colors.muted, fontSize: 12, marginTop: 4 },
  signOutButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: 'rgba(255,138,128,0.24)', backgroundColor: 'rgba(255,138,128,0.06)', borderRadius: 11, paddingHorizontal: 13 },
  signOutHover: { backgroundColor: 'rgba(255,138,128,0.12)' },
  signOutButtonText: { color: '#ffaaa2', fontSize: 12, fontWeight: '700' },
  signOutText: { color: colors.accent, marginTop: 4, fontSize: 13 },
  stateIcon: { width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,176,32,0.1)' },
  stateTitle: { color: colors.text, fontSize: 20, fontWeight: '700', marginTop: 4 },
  stateBody: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', maxWidth: 440, marginBottom: 5 },
  modalBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.74)' },
  dialog: { width: '100%', maxWidth: 700, maxHeight: '90%', borderWidth: 1, borderColor: '#403a31', borderRadius: 20, backgroundColor: '#141413', overflow: 'hidden' },
  dialogCompact: { maxHeight: '96%' },
  dialogHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingVertical: 18 },
  dialogEyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.3, marginBottom: 5 },
  dialogTitle: { color: colors.text, fontSize: 21, fontWeight: '800' },
  closeButton: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  dialogTabs: { flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.surface2, backgroundColor: '#191918' },
  dialogTab: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  dialogTabActive: { borderBottomColor: colors.accent },
  dialogTabText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  dialogTabTextActive: { color: colors.accent },
  editError: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 22, paddingVertical: 11, backgroundColor: 'rgba(255,107,107,0.08)' },
  editErrorText: { color: colors.danger, flex: 1, fontSize: 12 },
  dialogScroll: { flexGrow: 0, flexShrink: 1 },
  dialogBody: { padding: 22, gap: 17 },
  inputGroup: { gap: 7 },
  inputLabel: { color: '#d2cec5', fontSize: 12, fontWeight: '600' },
  input: { height: 45, borderWidth: 1, borderColor: '#39362f', borderRadius: 10, backgroundColor: '#201f1c', paddingHorizontal: 13, color: colors.text, fontSize: 14 },
  inputRow: { flexDirection: 'row', gap: 13 },
  inputRowCompact: { flexDirection: 'column' },
  inputHalf: { flex: 1 },
  genreEditor: { gap: 13, borderWidth: 1, borderColor: colors.surface2, borderRadius: 13, backgroundColor: '#191918', padding: 15 },
  editorSectionTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  genreCount: { color: colors.muted, fontSize: 11, fontWeight: '500' },
  editorHint: { color: colors.muted, fontSize: 11, marginTop: 4 },
  selectedGenreWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  selectedGenre: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: colors.accent, paddingVertical: 6, paddingLeft: 11, paddingRight: 8 },
  selectedGenreText: { color: colors.onAccent, fontSize: 11, fontWeight: '700' },
  noGenre: { color: colors.muted, fontSize: 12 },
  addGenreRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  genreInput: { flex: 1, height: 41, borderWidth: 1, borderColor: colors.surface2, borderRadius: 9, backgroundColor: '#20201e', color: colors.text, paddingHorizontal: 11, fontSize: 12 },
  addGenreButton: { width: 41, height: 41, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: colors.accent },
  popularLabel: { color: colors.muted, fontSize: 9, fontWeight: '700', letterSpacing: 1.1 },
  genreSuggestionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  genreSuggestion: { borderWidth: 1, borderColor: colors.surface2, borderRadius: 999, backgroundColor: '#20201e', paddingHorizontal: 11, paddingVertical: 7 },
  genreSuggestionSelected: { borderColor: colors.accent, backgroundColor: colors.accent },
  genreSuggestionText: { color: '#d1cec7', fontSize: 11, fontWeight: '600' },
  genreSuggestionTextSelected: { color: colors.onAccent },
  privacyIntro: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderWidth: 1, borderColor: 'rgba(255,176,32,0.16)', borderRadius: 12, backgroundColor: 'rgba(255,176,32,0.05)', padding: 13 },
  privacyIntroText: { color: colors.muted, flex: 1, fontSize: 12, lineHeight: 18 },
  privacySetting: { gap: 11, borderWidth: 1, borderColor: colors.surface2, borderRadius: 12, backgroundColor: '#191918', padding: 14 },
  privacySettingHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  privacySettingCopy: { flex: 1 },
  privacySettingTitle: { color: colors.text, fontSize: 12, fontWeight: '700' },
  privacySettingNote: { color: colors.muted, fontSize: 10, marginTop: 3 },
  visibilityPicker: { flexDirection: 'row', borderRadius: 10, backgroundColor: '#242321', padding: 3, gap: 3 },
  visibilityChoice: { flex: 1, minHeight: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  visibilityChoiceSelected: { backgroundColor: colors.accent },
  visibilityChoiceHover: { backgroundColor: '#34322e' },
  visibilityChoiceText: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  visibilityChoiceTextSelected: { color: colors.onAccent, fontWeight: '700' },
  dialogFooter: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, borderTopWidth: 1, borderTopColor: colors.surface2, padding: 16 },
  cancelButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: colors.surface2 },
  cancelButtonText: { color: '#d1cec7', fontSize: 12, fontWeight: '600' },
  saveButton: { minWidth: 144, minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderRadius: 10, backgroundColor: colors.accent, paddingHorizontal: 14 },
  saveButtonText: { color: colors.onAccent, fontSize: 12, fontWeight: '700' },
  confirmDialog: { width: '100%', maxWidth: 410, alignItems: 'center', borderWidth: 1, borderColor: '#403a31', borderRadius: 18, backgroundColor: '#171716', padding: 26 },
  confirmIcon: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,138,128,0.1)', marginBottom: 14 },
  confirmText: { color: colors.muted, fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 8, marginBottom: 22 },
  confirmActions: { flexDirection: 'row', justifyContent: 'center', gap: 9 },
  confirmSignOut: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1, borderColor: 'rgba(255,138,128,0.28)', borderRadius: 10, backgroundColor: 'rgba(255,138,128,0.1)' },
  confirmSignOutText: { color: '#ffaaa2', fontSize: 12, fontWeight: '700' },
});
