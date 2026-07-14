import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { useAuth } from '@/hooks/useAuth';
import { followUser, isFollowing, searchUsers, unfollowUser } from '@/services/follow';
import { colors, radius, spacing, typography } from '@/theme';
import { UserProfile } from '@/types';

export default function DiscoverScreen() {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserProfile[]>([]);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});
  const [searching, setSearching] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const runSearch = useCallback(async (term: string) => {
    if (!user || term.trim().length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    try {
      const users = await searchUsers(term, user.uid);
      setResults(users);
      const flags: Record<string, boolean> = {};
      await Promise.all(
        users.map(async (u) => {
          flags[u.uid] = await isFollowing(user.uid, u.uid);
        }),
      );
      setFollowingMap(flags);
    } finally {
      setSearching(false);
    }
  }, [user]);

  useEffect(() => {
    const timer = setTimeout(() => runSearch(query), 300);
    return () => clearTimeout(timer);
  }, [query, runSearch]);

  async function toggleFollow(target: UserProfile) {
    if (!user) return;
    setBusyUid(target.uid);
    try {
      if (followingMap[target.uid]) {
        await unfollowUser(user.uid, target.uid);
        setFollowingMap((prev) => ({ ...prev, [target.uid]: false }));
      } else {
        await followUser(user.uid, target);
        setFollowingMap((prev) => ({ ...prev, [target.uid]: true }));
      }
    } finally {
      setBusyUid(null);
    }
  }

  return (
    <Screen padded={false}>
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={colors.textMuted} style={styles.searchIcon} />
        <TextInput
          placeholder="Search by username"
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={setQuery}
          style={styles.search}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>

      {searching ? (
        <ActivityIndicator color={colors.gold} style={styles.loader} />
      ) : (
        <FlatList
          data={results}
          keyExtractor={(u) => u.uid}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            query.trim().length < 2 ? (
              <EmptyState
                title="Find collectors"
                description="Search by username to follow people and see their watch ideas in your feed."
              />
            ) : (
              <EmptyState title="No matches" description="Try a different username." />
            )
          }
          renderItem={({ item }) => {
            const following = followingMap[item.uid];
            const busy = busyUid === item.uid;
            const initials = item.displayName
              .split(/\s|@|_/)
              .map((p) => p[0])
              .filter(Boolean)
              .slice(0, 2)
              .join('')
              .toUpperCase();

            return (
              <View style={styles.row}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initials || 'W'}</Text>
                </View>
                <View style={styles.meta}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.displayName}
                  </Text>
                  <Text style={styles.handle} numberOfLines={1}>
                    @{item.username}
                  </Text>
                </View>
                <Pressable
                  onPress={() => toggleFollow(item)}
                  disabled={busy}
                  style={({ pressed }) => [
                    styles.followBtn,
                    following && styles.followingBtn,
                    pressed && styles.pressed,
                    busy && styles.disabled,
                  ]}
                >
                  {busy ? (
                    <ActivityIndicator
                      size="small"
                      color={following ? colors.textPrimary : colors.textInverse}
                    />
                  ) : (
                    <Text style={[styles.followText, following && styles.followingText]}>
                      {following ? 'Following' : 'Follow'}
                    </Text>
                  )}
                </Pressable>
              </View>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
  },
  searchIcon: { marginRight: spacing.sm },
  search: { flex: 1, ...typography.body, color: colors.textPrimary, paddingVertical: spacing.md },
  loader: { marginTop: spacing.xl },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { ...typography.caption, color: colors.gold, fontWeight: '700' },
  meta: { flex: 1, gap: 2 },
  name: { ...typography.bodyStrong, color: colors.textPrimary },
  handle: { ...typography.caption, color: colors.textMuted },
  followBtn: {
    minWidth: 88,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  followingBtn: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  followText: { ...typography.caption, color: colors.textInverse, fontWeight: '700' },
  followingText: { color: colors.textPrimary },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.6 },
});
