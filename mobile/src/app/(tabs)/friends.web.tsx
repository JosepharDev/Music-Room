import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { acceptFriendRequest, declineOrCancelRequest, getFriends, removeFriend, searchPeople, sendFriendRequest, type FriendItem, type FriendRequestItem, type SearchUserItem } from '@/api/friends';
import { Avatar } from '@/components/Avatar';
import { colors } from '@/constants/theme';

type Tab = 'friends' | 'requests' | 'search';
type ActionTone = 'primary' | 'secondary' | 'danger';

function Action({ label, onPress, tone = 'secondary', disabled = false }: { label: string; onPress: () => void; tone?: ActionTone; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ hovered, pressed }) => [styles.action, tone === 'primary' && styles.actionPrimary, tone === 'danger' && styles.actionDanger, hovered && styles.actionHover, pressed && styles.pressed, disabled && styles.disabled]}><Text style={[styles.actionText, tone === 'primary' && styles.actionTextPrimary, tone === 'danger' && styles.actionTextDanger]}>{label}</Text></Pressable>;
}

function Person({ name, detail, children }: { name: string | null; detail: string; children: React.ReactNode }) {
  return <View style={styles.person}><Avatar name={name} size={48} /><View style={styles.personInfo}><Text numberOfLines={1} style={styles.personName}>@{name || 'user'}</Text><Text style={styles.personDetail}>{detail}</Text></View><View style={styles.personActions}>{children}</View></View>;
}

function Empty({ icon, title, description, children }: { icon: keyof typeof Ionicons.glyphMap; title: string; description: string; children?: React.ReactNode }) {
  return <View style={styles.empty}><View style={styles.emptyIcon}><Ionicons name={icon} size={25} color={colors.accent} /></View><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyText}>{description}</Text>{children}</View>;
}

export default function FriendsWeb() {
  const { width } = useWindowDimensions();
  const compact = width < 720;
  const [tab, setTab] = useState<Tab>('friends');
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [incoming, setIncoming] = useState<FriendRequestItem[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchUserItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedFriend, setSelectedFriend] = useState<FriendItem | null>(null);

  const refresh = useCallback(async () => {
    const data = await getFriends();
    setFriends(data.friends || []);
    setIncoming(data.incomingRequests || []);
    setOutgoing(data.outgoingRequests || []);
    setLoadError(null);
  }, []);

  const retry = async () => {
    setLoading(true);
    try { await refresh(); }
    catch (cause) { setLoadError(cause instanceof Error ? cause.message : 'Could not load friends.'); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    let mounted = true;
    getFriends().then((data) => {
      if (!mounted) return;
      setFriends(data.friends || []);
      setIncoming(data.incomingRequests || []);
      setOutgoing(data.outgoingRequests || []);
    }).catch((cause: unknown) => {
      if (mounted) setLoadError(cause instanceof Error ? cause.message : 'Could not load friends.');
    }).finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      setSearching(true);
      setSearchError(null);
      searchPeople(trimmed).then((data) => { if (active) setResults(data); })
        .catch((cause: unknown) => { if (active) setSearchError(cause instanceof Error ? cause.message : 'Could not search for people.'); })
        .finally(() => { if (active) setSearching(false); });
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [query]);

  const updateQuery = (value: string) => {
    setQuery(value);
    setResults([]);
    setSearchError(null);
    setSearching(value.trim().length >= 2);
  };

  const perform = async (userId: string, operation: () => Promise<unknown>) => {
    setBusyId(userId);
    setActionError(null);
    try {
      await operation();
      await refresh();
      setSelectedFriend(null);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Could not complete the action. Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const relation = (id: string) => {
    if (friends.some((friend) => friend.id === id)) return 'friend';
    if (incoming.some((request) => request.user.id === id)) return 'incoming';
    if (outgoing.some((request) => request.user.id === id)) return 'outgoing';
    return 'none';
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: 'friends', label: `Friends (${friends.length})` },
    { key: 'requests', label: incoming.length ? `Requests (${incoming.length})` : 'Requests' },
    { key: 'search', label: 'Find People' },
  ];

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={[styles.page, compact && styles.pageCompact]} keyboardShouldPersistTaps="handled">
        <View style={styles.header}><Text style={styles.eyebrow}>BETTER WITH FRIENDS</Text><Text style={styles.title}>Friends</Text><Text style={styles.subtitle}>Connect, share music, and collaborate in rooms</Text></View>
        <View style={styles.tabs}>{tabs.map((item) => <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: tab === item.key }} onPress={() => { setTab(item.key); setActionError(null); }} style={({ hovered }) => [styles.tab, tab === item.key && styles.tabActive, hovered && tab !== item.key && styles.tabHover]}><Text style={[styles.tabText, tab === item.key && styles.tabTextActive]}>{item.label}</Text></Pressable>)}</View>

        {actionError ? <View accessibilityRole="alert" style={styles.errorBanner}><Ionicons name="alert-circle-outline" size={18} color={colors.danger} /><Text style={styles.errorText}>{actionError}</Text></View> : null}

        {loading ? <View style={styles.state}><ActivityIndicator size="large" color={colors.accent} /><Text style={styles.stateText}>Loading friends...</Text></View> : loadError ? <Empty icon="alert-circle-outline" title="Could not load friends" description={loadError}><Action label="Retry" onPress={() => void retry()} /></Empty> : tab === 'friends' ? <>
          <View style={styles.sectionHeading}><View style={styles.headingRow}><Ionicons name="people-outline" size={20} color={colors.accent} /><Text style={styles.sectionTitle}>Your friends</Text></View><Text style={styles.count}>{friends.length} {friends.length === 1 ? 'friend' : 'friends'}</Text></View>
          {friends.length ? <View style={styles.list}>{friends.map((friend) => <Person key={friend.id} name={friend.username} detail={`Friends since ${new Date(friend.since).toLocaleDateString()}`}><Action label="Remove" tone="danger" disabled={busyId !== null} onPress={() => setSelectedFriend(friend)} /></Person>)}</View> : <Empty icon="people-outline" title="No friends yet" description="Search for classmates and music lovers to start voting together!"><Action label="Find Friends" tone="primary" onPress={() => setTab('search')} /></Empty>}
        </> : tab === 'requests' ? <>
          <View style={styles.sectionHeading}><View style={styles.headingRow}><Ionicons name="mail-outline" size={20} color={colors.accent} /><Text style={styles.sectionTitle}>Friend requests</Text></View></View>
          {!incoming.length && !outgoing.length ? <Empty icon="mail-unread-outline" title="No pending requests" description="You do not have any incoming or outgoing friend requests right now." /> : <View style={styles.requestSections}>
            {incoming.length ? <View style={styles.list}><Text style={styles.groupTitle}>Incoming ({incoming.length})</Text>{incoming.map((request) => <Person key={request.id} name={request.user.username} detail="Wants to be friends"><Action label="Accept" tone="primary" disabled={busyId !== null} onPress={() => void perform(request.user.id, () => acceptFriendRequest(request.user.id))} /><Action label="Decline" disabled={busyId !== null} onPress={() => void perform(request.user.id, () => declineOrCancelRequest(request.user.id))} /></Person>)}</View> : null}
            {outgoing.length ? <View style={styles.list}><Text style={styles.groupTitle}>Outgoing Pending ({outgoing.length})</Text>{outgoing.map((request) => <Person key={request.id} name={request.user.username} detail="Request sent"><Action label="Cancel" disabled={busyId !== null} onPress={() => void perform(request.user.id, () => declineOrCancelRequest(request.user.id))} /></Person>)}</View> : null}
          </View>}
        </> : <>
          <View style={styles.sectionHeading}><View style={styles.headingRow}><Ionicons name="search-outline" size={20} color={colors.accent} /><Text style={styles.sectionTitle}>Find People</Text></View></View>
          <View style={styles.searchBox}><Ionicons name="search" size={19} color={colors.muted} /><TextInput accessibilityLabel="Search by username" style={styles.searchInput} value={query} onChangeText={updateQuery} placeholder="Search by username (min 2 characters)" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} />{query ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => updateQuery('')}><Ionicons name="close-circle" size={19} color={colors.muted} /></Pressable> : null}</View>
          {query.trim().length < 2 ? <Empty icon="people-circle-outline" title="Find classmates & friends" description="Type at least 2 characters to search by username." /> : searching ? <View style={styles.state}><ActivityIndicator color={colors.accent} /><Text style={styles.stateText}>Searching...</Text></View> : searchError ? <Empty icon="alert-circle-outline" title="Could not search" description={searchError} /> : !results.length ? <Empty icon="search-outline" title="No users found" description={`No users matched @${query.trim()}. Make sure their profile is public.`} /> : <View style={styles.list}>{results.map((person) => { const status = relation(person.id); return <Person key={person.id} name={person.username} detail="Music Room member">{status === 'friend' ? <Text style={styles.friendStatus}>Friends</Text> : status === 'outgoing' ? <Text style={styles.pendingStatus}>Pending</Text> : status === 'incoming' ? <Action label="Respond" tone="primary" onPress={() => setTab('requests')} /> : <Action label={busyId === person.id ? 'Adding...' : 'Add'} tone="primary" disabled={busyId !== null} onPress={() => void perform(person.id, () => sendFriendRequest(person.id))} />}</Person>; })}</View>}
        </>}
      </ScrollView>

      <Modal visible={selectedFriend !== null} transparent animationType="fade" onRequestClose={() => { if (!busyId) setSelectedFriend(null); }}>
        <View style={styles.backdrop}><View style={styles.dialog}><View style={styles.dialogIcon}><Ionicons name="person-remove-outline" size={23} color={colors.danger} /></View><Text style={styles.dialogTitle}>Remove friend?</Text><Text style={styles.dialogText}>Are you sure you want to remove @{selectedFriend?.username || 'this user'} from your friends?</Text>{actionError ? <Text accessibilityRole="alert" style={styles.dialogError}>{actionError}</Text> : null}<View style={styles.dialogActions}><Action label="Cancel" disabled={busyId !== null} onPress={() => { setSelectedFriend(null); setActionError(null); }} /><Action label={busyId ? 'Removing...' : 'Remove'} tone="danger" disabled={busyId !== null} onPress={() => { if (selectedFriend) void perform(selectedFriend.id, () => removeFriend(selectedFriend.id)); }} /></View></View></View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { width: '100%', maxWidth: 1288, alignSelf: 'center', paddingHorizontal: 24, paddingTop: 42, paddingBottom: 64 },
  pageCompact: { paddingHorizontal: 18, paddingTop: 28 },
  header: { gap: 6 },
  eyebrow: { color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.text, fontSize: 32, fontWeight: '700' },
  subtitle: { color: colors.muted, fontSize: 15 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 32 },
  tab: { borderRadius: 999, backgroundColor: colors.surface2, paddingHorizontal: 17, paddingVertical: 10 },
  tabActive: { backgroundColor: colors.accent },
  tabHover: { backgroundColor: '#393939' },
  tabText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: colors.onAccent, fontWeight: '700' },
  sectionHeading: { marginTop: 36, marginBottom: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sectionTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  count: { color: colors.muted, fontSize: 13 },
  list: { gap: 10 },
  requestSections: { gap: 24 },
  groupTitle: { color: colors.muted, fontSize: 13, fontWeight: '700', marginBottom: 3 },
  person: { minHeight: 80, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.surface2, backgroundColor: '#161616' },
  personInfo: { flex: 1, minWidth: 100, gap: 5 },
  personName: { color: colors.text, fontSize: 15, fontWeight: '700' },
  personDetail: { color: colors.muted, fontSize: 12 },
  personActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  action: { minHeight: 36, justifyContent: 'center', alignItems: 'center', borderRadius: 999, borderWidth: 1, borderColor: colors.surface2, backgroundColor: colors.surface, paddingHorizontal: 15 },
  actionPrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
  actionDanger: { backgroundColor: 'rgba(255,107,107,0.08)', borderColor: 'rgba(255,107,107,0.25)' },
  actionHover: { opacity: 0.85 },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  actionText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  actionTextPrimary: { color: colors.onAccent },
  actionTextDanger: { color: colors.danger },
  friendStatus: { color: colors.success, fontSize: 12, fontWeight: '700' },
  pendingStatus: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  empty: { minHeight: 240, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, borderWidth: 1, borderColor: colors.surface2, borderRadius: 16, backgroundColor: '#161616' },
  emptyIcon: { width: 54, height: 54, borderRadius: 17, backgroundColor: 'rgba(255,176,32,0.1)', alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', maxWidth: 430 },
  state: { minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 12 },
  stateText: { color: colors.muted, fontSize: 14 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20, padding: 13, backgroundColor: 'rgba(255,107,107,0.08)', borderRadius: 12 },
  errorText: { flex: 1, color: colors.danger, fontSize: 13 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: colors.surface2, backgroundColor: '#1b1b1b', paddingHorizontal: 15, marginBottom: 16 },
  searchInput: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 12 },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.74)', padding: 20 },
  dialog: { width: '100%', maxWidth: 410, alignItems: 'center', borderWidth: 1, borderColor: colors.surface2, borderRadius: 18, backgroundColor: '#171716', padding: 26 },
  dialogIcon: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,107,107,0.1)', marginBottom: 14 },
  dialogTitle: { color: colors.text, fontSize: 21, fontWeight: '700' },
  dialogText: { color: colors.muted, fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 8, marginBottom: 22 },
  dialogError: { color: colors.danger, fontSize: 12, textAlign: 'center', marginBottom: 14 },
  dialogActions: { flexDirection: 'row', gap: 9 },
});
