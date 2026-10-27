import React, { useEffect, useState, useCallback } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '@/components/Screen';
import { Avatar } from '@/components/Avatar';
import { colors, fontSize, fontWeight, radius, spacing } from '@/constants/theme';
import {
  getFriends,
  searchPeople,
  sendFriendRequest,
  acceptFriendRequest,
  declineOrCancelRequest,
  removeFriend,
  type FriendItem,
  type FriendRequestItem,
  type SearchUserItem,
} from '@/api/friends';

type TabSegment = 'friends' | 'requests' | 'search';

export default function FriendsScreen() {
  const [activeTab, setActiveTab] = useState<TabSegment>('friends');
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [incoming, setIncoming] = useState<FriendRequestItem[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchUserItem[]>([]);
  const [searching, setSearching] = useState(false);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const data = await getFriends();
      setFriends(data.friends || []);
      setIncoming(data.incomingRequests || []);
      setOutgoing(data.outgoingRequests || []);
    } catch (err: any) {
      console.warn('Failed to load friends:', err?.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSearch = async (text: string) => {
    setSearchQuery(text);
    const trimmed = text.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }

    setSearching(true);
    try {
      const results = await searchPeople(trimmed);
      setSearchResults(results);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleSendRequest = async (targetUser: SearchUserItem) => {
    setActionLoadingId(targetUser.id);
    try {
      await sendFriendRequest(targetUser.id);
      Alert.alert('Request Sent', `Friend request sent to @${targetUser.username}!`);
      await loadData();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not send friend request.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAccept = async (req: FriendRequestItem) => {
    setActionLoadingId(req.user.id);
    try {
      await acceptFriendRequest(req.user.id);
      await loadData();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not accept request.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDecline = async (req: FriendRequestItem) => {
    setActionLoadingId(req.user.id);
    try {
      await declineOrCancelRequest(req.user.id);
      await loadData();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not decline request.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleCancelOutgoing = async (req: FriendRequestItem) => {
    setActionLoadingId(req.user.id);
    try {
      await declineOrCancelRequest(req.user.id);
      await loadData();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not cancel request.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRemoveFriend = (friend: FriendItem) => {
    Alert.alert(
      'Remove Friend',
      `Are you sure you want to remove @${friend.username || 'this user'} from your friends?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setActionLoadingId(friend.id);
            try {
              await removeFriend(friend.id);
              await loadData();
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Could not remove friend.');
            } finally {
              setActionLoadingId(null);
            }
          },
        },
      ],
    );
  };

  const getRelationStatus = (userId: string) => {
    if (friends.some((f) => f.id === userId)) return 'FRIEND';
    if (incoming.some((r) => r.user.id === userId)) return 'INCOMING';
    if (outgoing.some((r) => r.user.id === userId)) return 'OUTGOING';
    return 'NONE';
  };

  return (
    <Screen>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Friends</Text>
          <Text style={styles.headerSubtitle}>
            Connect, share music, and collaborate in rooms
          </Text>
        </View>

        <View style={styles.segmentContainer}>
          <Pressable
            style={[styles.segment, activeTab === 'friends' && styles.segmentActive]}
            onPress={() => setActiveTab('friends')}
          >
            <Text
              style={[
                styles.segmentText,
                activeTab === 'friends' && styles.segmentTextActive,
              ]}
            >
              Friends ({friends.length})
            </Text>
          </Pressable>

          <Pressable
            style={[styles.segment, activeTab === 'requests' && styles.segmentActive]}
            onPress={() => setActiveTab('requests')}
          >
            <Text
              style={[
                styles.segmentText,
                activeTab === 'requests' && styles.segmentTextActive,
              ]}
            >
              Requests
            </Text>
            {incoming.length > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{incoming.length}</Text>
              </View>
            )}
          </Pressable>

          <Pressable
            style={[styles.segment, activeTab === 'search' && styles.segmentActive]}
            onPress={() => setActiveTab('search')}
          >
            <Ionicons
              name="search"
              size={14}
              color={activeTab === 'search' ? colors.onAccent : colors.muted}
              style={{ marginRight: 4 }}
            />
            <Text
              style={[
                styles.segmentText,
                activeTab === 'search' && styles.segmentTextActive,
              ]}
            >
              Find People
            </Text>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        ) : activeTab === 'friends' ? (
          <FlatList
            data={friends}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadData(true)}
                tintColor={colors.accent}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="people-outline" size={54} color={colors.muted} />
                <Text style={styles.emptyTitle}>No friends yet</Text>
                <Text style={styles.emptySubtitle}>
                  Search for classmates and music lovers to start voting together!
                </Text>
                <Pressable
                  style={styles.findButton}
                  onPress={() => setActiveTab('search')}
                >
                  <Text style={styles.findButtonText}>Find Friends</Text>
                </Pressable>
              </View>
            }
            renderItem={({ item }) => (
              <View style={styles.personCard}>
                <Avatar name={item.username} size={46} />
                <View style={styles.personInfo}>
                  <Text style={styles.personUsername}>@{item.username || 'user'}</Text>
                  <Text style={styles.personMeta}>
                    Friends since {new Date(item.since).toLocaleDateString()}
                  </Text>
                </View>
                <Pressable
                  style={styles.removeButton}
                  onPress={() => handleRemoveFriend(item)}
                  disabled={actionLoadingId === item.id}
                >
                  {actionLoadingId === item.id ? (
                    <ActivityIndicator size="small" color={colors.danger} />
                  ) : (
                    <Ionicons name="person-remove-outline" size={18} color={colors.danger} />
                  )}
                </Pressable>
              </View>
            )}
          />
        ) : activeTab === 'requests' ? (
          <FlatList
            data={[
              ...(incoming.length > 0
                ? [{ type: 'header', title: `Incoming (${incoming.length})` }]
                : []),
              ...incoming.map((r) => ({ type: 'incoming', data: r })),
              ...(outgoing.length > 0
                ? [{ type: 'header', title: `Outgoing Pending (${outgoing.length})` }]
                : []),
              ...outgoing.map((r) => ({ type: 'outgoing', data: r })),
            ]}
            keyExtractor={(item, index) =>
              item.type === 'header'
                ? `header-${index}`
                : `${item.type}-${(item as any).data.id}`
            }
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadData(true)}
                tintColor={colors.accent}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="mail-unread-outline" size={54} color={colors.muted} />
                <Text style={styles.emptyTitle}>No pending requests</Text>
                <Text style={styles.emptySubtitle}>
                  You do not have any incoming or outgoing friend requests right now.
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              if (item.type === 'header') {
                return (
                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionHeaderText}>{(item as any).title}</Text>
                  </View>
                );
              }

              const req = (item as any).data as FriendRequestItem;
              const isIncoming = item.type === 'incoming';

              return (
                <View style={styles.personCard}>
                  <Avatar name={req.user.username} size={46} />
                  <View style={styles.personInfo}>
                    <Text style={styles.personUsername}>@{req.user.username || 'user'}</Text>
                    <Text style={styles.personMeta}>
                      {isIncoming ? 'Wants to be friends' : 'Request sent'}
                    </Text>
                  </View>

                  {isIncoming ? (
                    <View style={styles.actionRow}>
                      <Pressable
                        style={[styles.smallBtn, styles.acceptBtn]}
                        onPress={() => handleAccept(req)}
                        disabled={actionLoadingId === req.user.id}
                      >
                        {actionLoadingId === req.user.id ? (
                          <ActivityIndicator size="small" color={colors.onAccent} />
                        ) : (
                          <Ionicons name="checkmark" size={18} color={colors.onAccent} />
                        )}
                      </Pressable>

                      <Pressable
                        style={[styles.smallBtn, styles.declineBtn]}
                        onPress={() => handleDecline(req)}
                        disabled={actionLoadingId === req.user.id}
                      >
                        <Ionicons name="close" size={18} color={colors.text} />
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      style={styles.cancelBtn}
                      onPress={() => handleCancelOutgoing(req)}
                      disabled={actionLoadingId === req.user.id}
                    >
                      {actionLoadingId === req.user.id ? (
                        <ActivityIndicator size="small" color={colors.muted} />
                      ) : (
                        <Text style={styles.cancelBtnText}>Cancel</Text>
                      )}
                    </Pressable>
                  )}
                </View>
              );
            }}
          />
        ) : (
          <View style={styles.searchSection}>
            <View style={styles.searchBar}>
              <Ionicons name="search" size={20} color={colors.muted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search by username (min 2 chars)..."
                placeholderTextColor={colors.muted}
                value={searchQuery}
                onChangeText={handleSearch}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {searchQuery.length > 0 && (
                <Pressable onPress={() => handleSearch('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color={colors.muted} />
                </Pressable>
              )}
            </View>

            {searching ? (
              <View style={styles.centerContainer}>
                <ActivityIndicator size="small" color={colors.accent} />
              </View>
            ) : searchQuery.trim().length >= 2 && searchResults.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="search-outline" size={48} color={colors.muted} />
                <Text style={styles.emptyTitle}>No users found</Text>
                <Text style={styles.emptySubtitle}>
                  No users matched "@{searchQuery.trim()}". Make sure their profile is public.
                </Text>
              </View>
            ) : (
              <FlatList
                data={searchResults}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                ListEmptyComponent={
                  searchQuery.trim().length < 2 ? (
                    <View style={styles.emptyContainer}>
                      <Ionicons name="people-circle-outline" size={54} color={colors.muted} />
                      <Text style={styles.emptyTitle}>Find classmates & friends</Text>
                      <Text style={styles.emptySubtitle}>
                        Type at least 2 characters to search by username.
                      </Text>
                    </View>
                  ) : null
                }
                renderItem={({ item }) => {
                  const relation = getRelationStatus(item.id);
                  const isBusy = actionLoadingId === item.id;

                  return (
                    <View style={styles.personCard}>
                      <Avatar name={item.username} size={46} />
                      <View style={styles.personInfo}>
                        <Text style={styles.personUsername}>@{item.username}</Text>
                        <Text style={styles.personMeta}>Music-Room Member</Text>
                      </View>

                      {relation === 'FRIEND' ? (
                        <View style={styles.statusPill}>
                          <Ionicons name="checkmark-circle" size={14} color={colors.success} />
                          <Text style={styles.statusPillText}>Friends</Text>
                        </View>
                      ) : relation === 'OUTGOING' ? (
                        <View style={styles.statusPill}>
                          <Ionicons name="time-outline" size={14} color={colors.accent} />
                          <Text style={styles.statusPillText}>Pending</Text>
                        </View>
                      ) : relation === 'INCOMING' ? (
                        <Pressable
                          style={[styles.smallBtn, styles.acceptBtn, { paddingHorizontal: 12 }]}
                          onPress={() => setActiveTab('requests')}
                        >
                          <Text style={styles.acceptBtnText}>Respond</Text>
                        </Pressable>
                      ) : (
                        <Pressable
                          style={styles.addBtn}
                          onPress={() => handleSendRequest(item)}
                          disabled={isBusy}
                        >
                          {isBusy ? (
                            <ActivityIndicator size="small" color={colors.onAccent} />
                          ) : (
                            <>
                              <Ionicons name="person-add" size={14} color={colors.onAccent} />
                              <Text style={styles.addBtnText}>Add</Text>
                            </>
                          )}
                        </Pressable>
                      )}
                    </View>
                  );
                }}
              />
            )}
          </View>
        )}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  headerTitle: {
    fontSize: fontSize.xxl,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  headerSubtitle: {
    fontSize: fontSize.sm,
    color: colors.muted,
    marginTop: spacing.xs,
  },
  segmentContainer: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  segment: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  segmentActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  segmentText: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
    color: colors.muted,
  },
  segmentTextActive: {
    color: colors.onAccent,
    fontWeight: fontWeight.bold,
  },
  badge: {
    backgroundColor: colors.danger,
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginLeft: spacing.xs,
  },
  badgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: fontWeight.bold,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    paddingTop: spacing.xs,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl * 1.5,
    paddingHorizontal: spacing.lg,
  },
  emptyTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.text,
    marginTop: spacing.md,
  },
  emptySubtitle: {
    fontSize: fontSize.sm,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.xs,
    lineHeight: 20,
  },
  findButton: {
    marginTop: spacing.lg,
    backgroundColor: colors.surface2,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  findButtonText: {
    color: colors.accent,
    fontWeight: fontWeight.semibold,
    fontSize: fontSize.sm,
  },
  personCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radius.lg,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  personInfo: {
    flex: 1,
    marginLeft: spacing.md,
  },
  personUsername: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: colors.text,
  },
  personMeta: {
    fontSize: fontSize.xs,
    color: colors.muted,
    marginTop: 2,
  },
  removeButton: {
    padding: spacing.sm,
    borderRadius: radius.sm,
  },
  sectionHeader: {
    paddingVertical: spacing.sm,
    marginTop: spacing.xs,
  },
  sectionHeaderText: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.bold,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  smallBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptBtn: {
    backgroundColor: colors.accent,
  },
  acceptBtnText: {
    color: colors.onAccent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.bold,
  },
  declineBtn: {
    backgroundColor: colors.surface2,
  },
  cancelBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.surface2,
    borderRadius: radius.pill,
  },
  cancelBtnText: {
    color: colors.muted,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
  },
  searchSection: {
    flex: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
    height: 46,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.sm,
    marginLeft: spacing.sm,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
    gap: 4,
  },
  addBtnText: {
    color: colors.onAccent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.bold,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    gap: 4,
  },
  statusPillText: {
    color: colors.muted,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
  },
});
