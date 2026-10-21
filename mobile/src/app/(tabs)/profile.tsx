import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Chip } from '@/components/Chip';
import { Avatar } from '@/components/Avatar';
import { useAuth } from '@/store/auth';
import {
  getMyProfile,
  updateMyProfile,
  ProfileVisibility,
  UserProfile,
  VisibilitySettings,
  UpdateProfileDto,
} from '@/api/profiles';
import { ApiError } from '@/api/errors';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';

const GENRE_SUGGESTIONS = [
  'Rock',
  'Hip-hop',
  'Electronic',
  'Jazz',
  'Pop',
  'R&B',
  'Indie',
  'Classical',
  'Metal',
  'Lo-Fi',
  'Reggae',
  'Techno',
  'House',
  'Ambient',
];

const VISIBILITY_OPTIONS: { value: ProfileVisibility; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'PUBLIC', label: 'Public', icon: 'globe-outline' },
  { value: 'FRIENDS', label: 'Friends', icon: 'people-outline' },
  { value: 'PRIVATE', label: 'Private', icon: 'lock-closed-outline' },
];

function VisibilityBadge({ visibility }: { visibility: ProfileVisibility }) {
  const meta = VISIBILITY_OPTIONS.find((o) => o.value === visibility) ?? VISIBILITY_OPTIONS[2];
  const isPublic = visibility === 'PUBLIC';
  const isFriends = visibility === 'FRIENDS';

  return (
    <View
      style={[
        styles.badge,
        isPublic && styles.badgePublic,
        isFriends && styles.badgeFriends,
        !isPublic && !isFriends && styles.badgePrivate,
      ]}
    >
      <Ionicons
        name={meta.icon}
        size={12}
        color={isPublic ? colors.accent : isFriends ? '#a78bfa' : colors.muted}
      />
      <Text
        style={[
          styles.badgeText,
          isPublic && styles.badgeTextPublic,
          isFriends && styles.badgeTextFriends,
          !isPublic && !isFriends && styles.badgeTextPrivate,
        ]}
      >
        {meta.label}
      </Text>
    </View>
  );
}

export default function ProfileScreen() {
  const user = useAuth((s) => s.user);
  const signOut = useAuth((s) => s.signOut);
  const updateUser = useAuth((s) => s.updateUser);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Edit Modal State
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [activeTab, setActiveTab] = useState<'info' | 'privacy'>('info');
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Form Fields
  const [usernameInput, setUsernameInput] = useState('');
  const [cityInput, setCityInput] = useState('');
  const [countryInput, setCountryInput] = useState('');
  const [ageInput, setAgeInput] = useState('');
  const [preferences, setPreferences] = useState<string[]>([]);
  const [customGenre, setCustomGenre] = useState('');
  const [visibilitySettings, setVisibilitySettings] = useState<VisibilitySettings>({
    username: 'PUBLIC',
    email: 'PRIVATE',
    city: 'PRIVATE',
    country: 'PRIVATE',
    age: 'PRIVATE',
    musicalPreferences: 'PRIVATE',
  });

  const fetchProfileData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMessage(null);

    try {
      const data = await getMyProfile();
      setProfile(data);
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : 'Unable to load profile.';
      setErrorMessage(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    getMyProfile()
      .then((data) => {
        if (isMounted) {
          setProfile(data);
          setErrorMessage(null);
        }
      })
      .catch((err: any) => {
        if (isMounted) {
          const msg = err instanceof ApiError ? err.message : 'Unable to load profile.';
          setErrorMessage(msg);
        }
      })
      .finally(() => {
        if (isMounted) {
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const openEditModal = () => {
    if (!profile) return;
    setUsernameInput(profile.username);
    setCityInput(profile.city ?? '');
    setCountryInput(profile.country ?? '');
    setAgeInput(profile.age !== null ? String(profile.age) : '');
    setPreferences([...profile.musicalPreferences]);
    setVisibilitySettings({ ...profile.visibility });
    setCustomGenre('');
    setEditError(null);
    setActiveTab('info');
    setEditModalVisible(true);
  };

  const handleAddCustomGenre = () => {
    const trimmed = customGenre.trim();
    if (!trimmed) return;
    if (trimmed.length > 50) {
      setEditError('Preference names must be under 50 characters.');
      return;
    }
    if (preferences.length >= 50) {
      setEditError('You can have at most 50 music preferences.');
      return;
    }
    if (preferences.some((p) => p.toLowerCase() === trimmed.toLowerCase())) {
      setCustomGenre('');
      return;
    }
    setPreferences((prev) => [...prev, trimmed]);
    setCustomGenre('');
    setEditError(null);
  };

  const toggleGenreSuggestion = (genre: string) => {
    if (preferences.some((p) => p.toLowerCase() === genre.toLowerCase())) {
      setPreferences((prev) => prev.filter((p) => p.toLowerCase() !== genre.toLowerCase()));
    } else {
      if (preferences.length >= 50) {
        setEditError('You can have at most 50 music preferences.');
        return;
      }
      setPreferences((prev) => [...prev, genre]);
      setEditError(null);
    }
  };

  const removeGenre = (genre: string) => {
    setPreferences((prev) => prev.filter((p) => p !== genre));
  };

  const updateVisibilityField = (field: keyof VisibilitySettings, value: ProfileVisibility) => {
    setVisibilitySettings((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSaveProfile = async () => {
    if (!profile) return;
    setEditError(null);

    const trimmedUsername = usernameInput.trim();
    if (!trimmedUsername) {
      setEditError('Username cannot be empty.');
      return;
    }
    if (trimmedUsername.length > 50) {
      setEditError('Username must not exceed 50 characters.');
      return;
    }

    let parsedAge: number | null = null;
    if (ageInput.trim() !== '') {
      const n = Number(ageInput.trim());
      if (isNaN(n) || !Number.isInteger(n) || n < 0 || n > 150) {
        setEditError('Age must be a valid integer between 0 and 150.');
        return;
      }
      parsedAge = n;
    }

    // Build update payload - only send changed fields
    const payload: UpdateProfileDto = {};
    let hasChanges = false;

    if (trimmedUsername !== profile.username) {
      payload.username = trimmedUsername;
      hasChanges = true;
    }

    const normalizedCity = cityInput.trim() === '' ? null : cityInput.trim();
    if (normalizedCity !== (profile.city ?? null)) {
      payload.city = normalizedCity;
      hasChanges = true;
    }

    const normalizedCountry = countryInput.trim() === '' ? null : countryInput.trim();
    if (normalizedCountry !== (profile.country ?? null)) {
      payload.country = normalizedCountry;
      hasChanges = true;
    }

    if (parsedAge !== profile.age) {
      payload.age = parsedAge;
      hasChanges = true;
    }

    // Preferences check
    const currentPrefs = profile.musicalPreferences;
    const prefsChanged =
      preferences.length !== currentPrefs.length ||
      preferences.some((p, i) => p !== currentPrefs[i]);
    if (prefsChanged) {
      payload.musicalPreferences = preferences;
      hasChanges = true;
    }

    // Visibility check
    const changedVisibility: Partial<VisibilitySettings> = {};
    let visChanged = false;
    for (const key of Object.keys(visibilitySettings) as (keyof VisibilitySettings)[]) {
      if (visibilitySettings[key] !== profile.visibility[key]) {
        changedVisibility[key] = visibilitySettings[key];
        visChanged = true;
      }
    }
    if (visChanged) {
      payload.visibility = changedVisibility;
      hasChanges = true;
    }

    if (!hasChanges) {
      setEditModalVisible(false);
      return;
    }

    setSaving(true);
    try {
      const updated = await updateMyProfile(payload);
      setProfile(updated);
      if (payload.username && payload.username !== user?.username) {
        await updateUser({ username: payload.username, displayName: payload.username });
      }
      setEditModalVisible(false);
      setSuccessToast('Profile updated successfully!');
      setTimeout(() => setSuccessToast(null), 3000);
    } catch (err: any) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setEditError('This username is already taken. Please choose another.');
        } else {
          setEditError(err.message);
        }
      } else {
        setEditError('Failed to update profile. Please check your connection.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSignOutPrompt = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out of Music Room?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: signOut },
      ],
      { cancelable: true },
    );
  };

  if (loading) {
    return (
      <Screen>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
      </Screen>
    );
  }

  if (errorMessage && !profile) {
    return (
      <Screen>
        <View style={styles.centerContainer}>
          <Ionicons name="alert-circle-outline" size={48} color={colors.danger} />
          <Text style={styles.errorTitle}>Could not load profile</Text>
          <Text style={styles.errorDescription}>{errorMessage}</Text>
          <Button label="Try Again" onPress={() => fetchProfileData()} variant="primary" style={styles.retryBtn} />
          <Button label="Sign out" onPress={signOut} variant="ghost" />
        </View>
      </Screen>
    );
  }

  const displayName = profile?.username ?? user?.username ?? 'You';
  const emailDisplay = profile?.email ?? user?.email ?? 'No email available';
  const locationDisplay = [profile?.city, profile?.country].filter(Boolean).join(', ') || 'Not set';
  const ageDisplay = profile?.age !== null && profile?.age !== undefined ? `${profile.age} years old` : 'Not set';
  const musicList = profile?.musicalPreferences ?? [];

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchProfileData(true)}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
      >
        {/* ── Success Toast ──────────────────────────────────── */}
        {successToast ? (
          <View style={styles.toast}>
            <Ionicons name="checkmark-circle" size={18} color={colors.success} />
            <Text style={styles.toastText}>{successToast}</Text>
          </View>
        ) : null}

        {/* ── Avatar + Header Info ────────────────────────────── */}
        <View style={styles.avatarSection}>
          <Avatar name={displayName} size={96} />
          <View style={styles.nameRow}>
            <Text style={styles.name}>{displayName}</Text>
            {profile?.visibility?.username ? (
              <VisibilityBadge visibility={profile.visibility.username} />
            ) : null}
          </View>
          <Text style={styles.email}>{emailDisplay}</Text>
          <View style={styles.headerActionRow}>
            <Button
              label="Edit Profile & Privacy"
              onPress={openEditModal}
              variant="primary"
              style={styles.editBtn}
            />
          </View>
        </View>

        {/* ── Quick Stats Bar ─────────────────────────────────── */}
        <View style={styles.statsBar}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{profile?.age ?? '—'}</Text>
            <Text style={styles.statLabel}>Age</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{musicList.length}</Text>
            <Text style={styles.statLabel}>Genres</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statValue} numberOfLines={1}>
              {profile?.city || profile?.country ? (profile.city || profile.country) : '—'}
            </Text>
            <Text style={styles.statLabel}>Location</Text>
          </View>
        </View>

        {/* ── Personal Info Card ─────────────────────────────── */}
        <View style={styles.card}>
          <Text style={styles.cardHeader}>Personal Details</Text>

          <View style={styles.infoRow}>
            <View style={styles.infoLead}>
              <Ionicons name="person-outline" size={20} color={colors.accent} />
              <View>
                <Text style={styles.infoLabel}>Username</Text>
                <Text style={styles.infoValue}>@{displayName}</Text>
              </View>
            </View>
            {profile?.visibility?.username ? (
              <VisibilityBadge visibility={profile.visibility.username} />
            ) : null}
          </View>

          <View style={styles.infoRow}>
            <View style={styles.infoLead}>
              <Ionicons name="mail-outline" size={20} color={colors.accent} />
              <View>
                <Text style={styles.infoLabel}>Email</Text>
                <Text style={styles.infoValue}>{emailDisplay}</Text>
              </View>
            </View>
            {profile?.visibility?.email ? (
              <VisibilityBadge visibility={profile.visibility.email} />
            ) : null}
          </View>

          <View style={styles.infoRow}>
            <View style={styles.infoLead}>
              <Ionicons name="location-outline" size={20} color={colors.accent} />
              <View>
                <Text style={styles.infoLabel}>Location</Text>
                <Text style={styles.infoValue}>{locationDisplay}</Text>
              </View>
            </View>
            {profile?.visibility?.city || profile?.visibility?.country ? (
              <VisibilityBadge
                visibility={profile.visibility.city === profile.visibility.country ? profile.visibility.city : 'PRIVATE'}
              />
            ) : null}
          </View>

          <View style={styles.infoRowLast}>
            <View style={styles.infoLead}>
              <Ionicons name="calendar-outline" size={20} color={colors.accent} />
              <View>
                <Text style={styles.infoLabel}>Age</Text>
                <Text style={styles.infoValue}>{ageDisplay}</Text>
              </View>
            </View>
            {profile?.visibility?.age ? (
              <VisibilityBadge visibility={profile.visibility.age} />
            ) : null}
          </View>
        </View>

        {/* ── Music Preferences Section ──────────────────────── */}
        <View style={styles.card}>
          <View style={styles.prefHeader}>
            <View style={styles.prefTitleGroup}>
              <Ionicons name="musical-notes-outline" size={20} color={colors.accent} />
              <Text style={styles.cardHeader}>Music Preferences</Text>
            </View>
            {profile?.visibility?.musicalPreferences ? (
              <VisibilityBadge visibility={profile.visibility.musicalPreferences} />
            ) : null}
          </View>

          {musicList.length > 0 ? (
            <View style={styles.tagWrap}>
              {musicList.map((genre) => (
                <View key={genre} style={styles.tag}>
                  <Text style={styles.tagText}>{genre}</Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.emptyPrefBox}>
              <Text style={styles.emptyPrefText}>No music preferences selected yet.</Text>
              <Pressable onPress={openEditModal} style={styles.emptyAddBtn}>
                <Ionicons name="add" size={16} color={colors.accent} />
                <Text style={styles.emptyAddBtnText}>Add your favorite genres</Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* ── Privacy Info Banner ─────────────────────────────── */}
        <View style={styles.privacyNoticeCard}>
          <Ionicons name="shield-checkmark-outline" size={22} color={colors.accent} />
          <View style={styles.privacyNoticeTextGroup}>
            <Text style={styles.privacyNoticeTitle}>Privacy Transparency</Text>
            <Text style={styles.privacyNoticeBody}>
              Fields marked Public are seen by all members. Friends fields will be visible to your mutual connections once friend integration launches.
            </Text>
          </View>
        </View>

        {/* ── Sign Out ─────────────────────────────────────────── */}
        <View style={styles.signOutWrap}>
          <Button label="Sign out" onPress={handleSignOutPrompt} variant="ghost" />
        </View>
      </ScrollView>

      {/* ── Edit Profile & Privacy Modal ────────────────────── */}
      <Modal
        visible={editModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <Screen padded={false}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.modalFlex}
          >
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <Pressable
                onPress={() => setEditModalVisible(false)}
                style={styles.modalCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
              <Text style={styles.modalTitle}>Edit Profile</Text>
              <Button
                label="Save"
                onPress={handleSaveProfile}
                loading={saving}
                variant="primary"
                style={styles.modalSaveBtn}
              />
            </View>

            {/* Sub-tabs */}
            <View style={styles.tabBar}>
              <Pressable
                onPress={() => setActiveTab('info')}
                style={[styles.tabItem, activeTab === 'info' && styles.tabItemActive]}
              >
                <Ionicons
                  name="person-circle-outline"
                  size={18}
                  color={activeTab === 'info' ? colors.accent : colors.muted}
                />
                <Text style={[styles.tabLabel, activeTab === 'info' && styles.tabLabelActive]}>
                  Info & Taste
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setActiveTab('privacy')}
                style={[styles.tabItem, activeTab === 'privacy' && styles.tabItemActive]}
              >
                <Ionicons
                  name="shield-outline"
                  size={18}
                  color={activeTab === 'privacy' ? colors.accent : colors.muted}
                />
                <Text style={[styles.tabLabel, activeTab === 'privacy' && styles.tabLabelActive]}>
                  Privacy Controls
                </Text>
              </Pressable>
            </View>

            {editError ? (
              <View style={styles.modalErrorBanner}>
                <Ionicons name="warning-outline" size={18} color={colors.danger} />
                <Text style={styles.modalErrorText}>{editError}</Text>
              </View>
            ) : null}

            <ScrollView
              contentContainerStyle={styles.modalScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {activeTab === 'info' ? (
                <View style={styles.tabContentGroup}>
                  {/* Username */}
                  <Field
                    label="Username (unique handle)"
                    value={usernameInput}
                    onChangeText={(val) => {
                      setUsernameInput(val);
                      if (editError) setEditError(null);
                    }}
                    placeholder="Enter your username"
                    maxLength={50}
                  />

                  {/* City & Country */}
                  <View style={styles.rowFields}>
                    <View style={styles.flexOne}>
                      <Field
                        label="City"
                        value={cityInput}
                        onChangeText={setCityInput}
                        placeholder="e.g. Oujda"
                        maxLength={100}
                      />
                    </View>
                    <View style={styles.flexOne}>
                      <Field
                        label="Country"
                        value={countryInput}
                        onChangeText={setCountryInput}
                        placeholder="e.g. Morocco"
                        maxLength={100}
                      />
                    </View>
                  </View>

                  {/* Age */}
                  <Field
                    label="Age (0 - 150)"
                    value={ageInput}
                    onChangeText={setAgeInput}
                    placeholder="e.g. 25"
                    keyboardType="number-pad"
                    maxLength={3}
                  />

                  {/* Music Preferences Manager */}
                  <View style={styles.prefEditorBox}>
                    <View style={styles.prefEditorHeader}>
                      <Text style={styles.prefEditorTitle}>Music Preferences ({preferences.length}/50)</Text>
                      <Text style={styles.prefEditorSubtitle}>
                        Add artists, genres, or moods you enjoy listening to.
                      </Text>
                    </View>

                    {/* Current Preferences */}
                    {preferences.length > 0 ? (
                      <View style={styles.selectedTagsWrap}>
                        {preferences.map((p) => (
                          <Pressable
                            key={p}
                            onPress={() => removeGenre(p)}
                            style={styles.selectedTag}
                          >
                            <Text style={styles.selectedTagText}>{p}</Text>
                            <Ionicons name="close-circle" size={16} color={colors.onAccent} />
                          </Pressable>
                        ))}
                      </View>
                    ) : (
                      <Text style={styles.noTagsNotice}>No preferences selected yet.</Text>
                    )}

                    {/* Custom input */}
                    <View style={styles.customInputRow}>
                      <TextInput
                        style={styles.customTextInput}
                        value={customGenre}
                        onChangeText={setCustomGenre}
                        placeholder="Add custom genre or artist..."
                        placeholderTextColor={colors.muted}
                        maxLength={50}
                        onSubmitEditing={handleAddCustomGenre}
                        returnKeyType="done"
                      />
                      <Pressable
                        onPress={handleAddCustomGenre}
                        style={({ pressed }) => [
                          styles.addCustomBtn,
                          pressed && styles.pressed,
                          !customGenre.trim() && styles.disabledCustomBtn,
                        ]}
                        disabled={!customGenre.trim()}
                      >
                        <Ionicons name="add" size={20} color={colors.onAccent} />
                      </Pressable>
                    </View>

                    {/* Quick suggestion chips */}
                    <Text style={styles.quickLabel}>Popular Genres (Tap to toggle):</Text>
                    <View style={styles.suggestionGrid}>
                      {GENRE_SUGGESTIONS.map((item) => {
                        const isSelected = preferences.some(
                          (p) => p.toLowerCase() === item.toLowerCase(),
                        );
                        return (
                          <Chip
                            key={item}
                            label={item}
                            selected={isSelected}
                            onPress={() => toggleGenreSuggestion(item)}
                          />
                        );
                      })}
                    </View>
                  </View>
                </View>
              ) : (
                /* Privacy Controls Tab */
                <View style={styles.tabContentGroup}>
                  <View style={styles.privacyIntroBox}>
                    <Ionicons name="lock-closed-outline" size={20} color={colors.accent} />
                    <Text style={styles.privacyIntroText}>
                      Configure who can view each section of your profile. Omitted fields remain hidden to non-authenticated visitors.
                    </Text>
                  </View>

                  {/* Username Visibility */}
                  <View style={styles.privacyRowCard}>
                    <View style={styles.privacyRowHeader}>
                      <Text style={styles.privacyRowTitle}>Username Visibility</Text>
                      <VisibilityBadge visibility={visibilitySettings.username} />
                    </View>
                    <View style={styles.pillGroup}>
                      {VISIBILITY_OPTIONS.map((opt) => (
                        <Pressable
                          key={opt.value}
                          onPress={() => updateVisibilityField('username', opt.value)}
                          style={[
                            styles.visibilityOption,
                            visibilitySettings.username === opt.value && styles.visibilityOptionSelected,
                          ]}
                        >
                          <Ionicons
                            name={opt.icon}
                            size={14}
                            color={visibilitySettings.username === opt.value ? colors.onAccent : colors.muted}
                          />
                          <Text
                            style={[
                              styles.visibilityOptionText,
                              visibilitySettings.username === opt.value && styles.visibilityOptionTextSelected,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  {/* Email Visibility */}
                  <View style={styles.privacyRowCard}>
                    <View style={styles.privacyRowHeader}>
                      <View>
                        <Text style={styles.privacyRowTitle}>Email Visibility</Text>
                        <Text style={styles.privacyFieldNote}>Email address is managed via Auth settings.</Text>
                      </View>
                      <VisibilityBadge visibility={visibilitySettings.email} />
                    </View>
                    <View style={styles.pillGroup}>
                      {VISIBILITY_OPTIONS.map((opt) => (
                        <Pressable
                          key={opt.value}
                          onPress={() => updateVisibilityField('email', opt.value)}
                          style={[
                            styles.visibilityOption,
                            visibilitySettings.email === opt.value && styles.visibilityOptionSelected,
                          ]}
                        >
                          <Ionicons
                            name={opt.icon}
                            size={14}
                            color={visibilitySettings.email === opt.value ? colors.onAccent : colors.muted}
                          />
                          <Text
                            style={[
                              styles.visibilityOptionText,
                              visibilitySettings.email === opt.value && styles.visibilityOptionTextSelected,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  {/* City Visibility */}
                  <View style={styles.privacyRowCard}>
                    <View style={styles.privacyRowHeader}>
                      <Text style={styles.privacyRowTitle}>City Visibility</Text>
                      <VisibilityBadge visibility={visibilitySettings.city} />
                    </View>
                    <View style={styles.pillGroup}>
                      {VISIBILITY_OPTIONS.map((opt) => (
                        <Pressable
                          key={opt.value}
                          onPress={() => updateVisibilityField('city', opt.value)}
                          style={[
                            styles.visibilityOption,
                            visibilitySettings.city === opt.value && styles.visibilityOptionSelected,
                          ]}
                        >
                          <Ionicons
                            name={opt.icon}
                            size={14}
                            color={visibilitySettings.city === opt.value ? colors.onAccent : colors.muted}
                          />
                          <Text
                            style={[
                              styles.visibilityOptionText,
                              visibilitySettings.city === opt.value && styles.visibilityOptionTextSelected,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  {/* Country Visibility */}
                  <View style={styles.privacyRowCard}>
                    <View style={styles.privacyRowHeader}>
                      <Text style={styles.privacyRowTitle}>Country Visibility</Text>
                      <VisibilityBadge visibility={visibilitySettings.country} />
                    </View>
                    <View style={styles.pillGroup}>
                      {VISIBILITY_OPTIONS.map((opt) => (
                        <Pressable
                          key={opt.value}
                          onPress={() => updateVisibilityField('country', opt.value)}
                          style={[
                            styles.visibilityOption,
                            visibilitySettings.country === opt.value && styles.visibilityOptionSelected,
                          ]}
                        >
                          <Ionicons
                            name={opt.icon}
                            size={14}
                            color={visibilitySettings.country === opt.value ? colors.onAccent : colors.muted}
                          />
                          <Text
                            style={[
                              styles.visibilityOptionText,
                              visibilitySettings.country === opt.value && styles.visibilityOptionTextSelected,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  {/* Age Visibility */}
                  <View style={styles.privacyRowCard}>
                    <View style={styles.privacyRowHeader}>
                      <Text style={styles.privacyRowTitle}>Age Visibility</Text>
                      <VisibilityBadge visibility={visibilitySettings.age} />
                    </View>
                    <View style={styles.pillGroup}>
                      {VISIBILITY_OPTIONS.map((opt) => (
                        <Pressable
                          key={opt.value}
                          onPress={() => updateVisibilityField('age', opt.value)}
                          style={[
                            styles.visibilityOption,
                            visibilitySettings.age === opt.value && styles.visibilityOptionSelected,
                          ]}
                        >
                          <Ionicons
                            name={opt.icon}
                            size={14}
                            color={visibilitySettings.age === opt.value ? colors.onAccent : colors.muted}
                          />
                          <Text
                            style={[
                              styles.visibilityOptionText,
                              visibilitySettings.age === opt.value && styles.visibilityOptionTextSelected,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  {/* Musical Preferences Visibility */}
                  <View style={styles.privacyRowCard}>
                    <View style={styles.privacyRowHeader}>
                      <Text style={styles.privacyRowTitle}>Musical Preferences Visibility</Text>
                      <VisibilityBadge visibility={visibilitySettings.musicalPreferences} />
                    </View>
                    <View style={styles.pillGroup}>
                      {VISIBILITY_OPTIONS.map((opt) => (
                        <Pressable
                          key={opt.value}
                          onPress={() => updateVisibilityField('musicalPreferences', opt.value)}
                          style={[
                            styles.visibilityOption,
                            visibilitySettings.musicalPreferences === opt.value && styles.visibilityOptionSelected,
                          ]}
                        >
                          <Ionicons
                            name={opt.icon}
                            size={14}
                            color={visibilitySettings.musicalPreferences === opt.value ? colors.onAccent : colors.muted}
                          />
                          <Text
                            style={[
                              styles.visibilityOptionText,
                              visibilitySettings.musicalPreferences === opt.value && styles.visibilityOptionTextSelected,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                </View>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </Screen>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  loadingText: {
    color: colors.muted,
    fontSize: fontSize.md,
  },
  errorTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
  },
  errorDescription: {
    color: colors.muted,
    fontSize: fontSize.sm,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: spacing.md,
    minWidth: 160,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#064e3b',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    alignSelf: 'center',
    marginBottom: spacing.xs,
  },
  toastText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
  },
  avatarSection: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingTop: spacing.md,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  name: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
  },
  email: {
    color: colors.muted,
    fontSize: fontSize.sm,
  },
  headerActionRow: {
    marginTop: spacing.md,
    width: '100%',
    paddingHorizontal: spacing.md,
  },
  editBtn: {
    width: '100%',
  },
  statsBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  statValue: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
  },
  statLabel: {
    color: colors.muted,
    fontSize: fontSize.xs,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: colors.surface2,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  cardHeader: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface2,
  },
  infoRowLast: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
  },
  infoLead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
    marginRight: spacing.sm,
  },
  infoLabel: {
    color: colors.muted,
    fontSize: fontSize.xs,
  },
  infoValue: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
    marginTop: 2,
  },
  prefHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  prefTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tag: {
    backgroundColor: colors.surface2,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: 'rgba(255, 176, 32, 0.25)',
  },
  tagText: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
  },
  emptyPrefBox: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  emptyPrefText: {
    color: colors.muted,
    fontSize: fontSize.sm,
  },
  emptyAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
  },
  emptyAddBtnText: {
    color: colors.accent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },
  privacyNoticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    backgroundColor: 'rgba(255, 176, 32, 0.08)',
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 176, 32, 0.2)',
  },
  privacyNoticeTextGroup: {
    flex: 1,
    gap: 2,
  },
  privacyNoticeTitle: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
  },
  privacyNoticeBody: {
    color: colors.muted,
    fontSize: fontSize.xs,
    lineHeight: 18,
  },
  signOutWrap: {
    marginTop: spacing.md,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  badgePublic: {
    backgroundColor: 'rgba(255, 176, 32, 0.12)',
    borderColor: 'rgba(255, 176, 32, 0.3)',
  },
  badgeFriends: {
    backgroundColor: 'rgba(167, 139, 250, 0.12)',
    borderColor: 'rgba(167, 139, 250, 0.3)',
  },
  badgePrivate: {
    backgroundColor: colors.surface2,
    borderColor: colors.surface2,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: fontWeight.semibold,
  },
  badgeTextPublic: {
    color: colors.accent,
  },
  badgeTextFriends: {
    color: '#a78bfa',
  },
  badgeTextPrivate: {
    color: colors.muted,
  },
  modalFlex: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface2,
  },
  modalCloseBtn: {
    padding: spacing.xs,
  },
  modalTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
  },
  modalSaveBtn: {
    height: 38,
    paddingHorizontal: spacing.lg,
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.surface2,
    backgroundColor: colors.surface,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: {
    borderBottomColor: colors.accent,
  },
  tabLabel: {
    color: colors.muted,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
  },
  tabLabelActive: {
    color: colors.accent,
    fontWeight: fontWeight.bold,
  },
  modalErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(255, 107, 107, 0.15)',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 107, 107, 0.3)',
  },
  modalErrorText: {
    color: colors.danger,
    fontSize: fontSize.xs,
    flex: 1,
  },
  modalScrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  tabContentGroup: {
    gap: spacing.lg,
  },
  rowFields: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flexOne: {
    flex: 1,
  },
  prefEditorBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  prefEditorHeader: {
    gap: 2,
  },
  prefEditorTitle: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
  },
  prefEditorSubtitle: {
    color: colors.muted,
    fontSize: fontSize.xs,
  },
  selectedTagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginVertical: spacing.xs,
  },
  selectedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    paddingVertical: 5,
  },
  selectedTagText: {
    color: colors.onAccent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.bold,
  },
  noTagsNotice: {
    color: colors.muted,
    fontSize: fontSize.xs,
    fontStyle: 'italic',
    paddingVertical: spacing.xs,
  },
  customInputRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  customTextInput: {
    flex: 1,
    height: 44,
    backgroundColor: colors.surface2,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontSize: fontSize.sm,
  },
  addCustomBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledCustomBtn: {
    opacity: 0.5,
  },
  quickLabel: {
    color: colors.muted,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
    marginTop: spacing.xs,
  },
  suggestionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  privacyIntroBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  privacyIntroText: {
    color: colors.muted,
    fontSize: fontSize.xs,
    flex: 1,
    lineHeight: 18,
  },
  privacyRowCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  privacyRowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  privacyRowTitle: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
  },
  privacyFieldNote: {
    color: colors.muted,
    fontSize: fontSize.xs,
    marginTop: 2,
  },
  pillGroup: {
    flexDirection: 'row',
    backgroundColor: colors.surface2,
    borderRadius: radius.pill,
    padding: 3,
    gap: 3,
  },
  visibilityOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  visibilityOptionSelected: {
    backgroundColor: colors.accent,
  },
  visibilityOptionText: {
    color: colors.muted,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
  },
  visibilityOptionTextSelected: {
    color: colors.onAccent,
    fontWeight: fontWeight.bold,
  },
  pressed: {
    opacity: 0.8,
  },
});
