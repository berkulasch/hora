import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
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
import {
  fetchPopularCollectors,
  followUser,
  isFollowing,
  PopularCollector,
  searchUsers,
  unfollowUser,
} from '@/services/follow';
import { colors, radius, spacing, typography } from '@/theme';
import { UserProfile } from '@/types';

type Row = UserProfile & { followersCount?: number };

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function initials(name: string): string {
  return (
    name
      .split(/\s|@|_/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'W'
  );
}

export default function DiscoverScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [popular, setPopular] = useState<PopularCollector[]>([]);
  const [popularLoading, setPopularLoading] = useState(true);
  const [results, setResults] = useState<UserProfile[]>([]);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});
  const [searching, setSearching] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const hydrateFollowFlags = useCallback(
    async (users: Pick<UserProfile, 'uid'>[]) => {
      if (!user) return;
      const flags: Record<string, boolean> = {};
      await Promise.all(
        users.map(async (u) => {
          flags[u.uid] = await isFollowing(user.uid, u.uid);
        }),
      );
      setFollowingMap((prev) => ({ ...prev, ...flags }));
    },
    [user],
  );

  useEffect(() => {
    let cancelled = false;
    setPopularLoading(true);
    fetchPopularCollectors(50, user?.uid)
      .then(async (list) => {
        if (cancelled) return;
        setPopular(list);
        await hydrateFollowFlags(list);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setPopularLoading(false);
      });
    return () => { cancelled = true; };
  }, [user?.uid, hydrateFollowFlags]);

  const runSearch = useCallback(async (term: string) => {
    if (!user || term.trim().length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    try {
      const users = await searchUsers(term, user.uid);
      setResults(users);
      await hydrateFollowFlags(users);
    } finally {
      setSearching(false);
    }
  }, [user, hydrateFollowFlags]);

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

  const isSearching = query.trim().length >= 2;
  const data: Row[] = isSearching ? results : popular;
  const loading = isSearching ? searching : popularLoading;

  return (
    <Screen padded={false}>
      <View style={styles.headerBlock}>
        <Text style={styles.headerTitle}>Explore Collectors</Text>
        <Text style={styles.headerSub}>
          {isSearching
            ? 'Search results'
            : 'Ranked by followers and recent activity'}
        </Text>
      </View>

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

      {loading ? (
        <ActivityIndicator color={colors.gold} style={styles.loader} />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(u) => u.uid}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            isSearching ? (
              <EmptyState title="No matches" description="Try a different username." />
            ) : (
              <EmptyState
                title="No collectors yet"
                description="Once other people join, they'll show up here."
              />
            )
          }
          renderItem={({ item }) => {
            const following = followingMap[item.uid];
            const busy = busyUid === item.uid;
            const followers = item.followersCount ?? 0;

            return (
              <Pressable
                onPress={() => router.push(`/users/${item.uid}`)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initials(item.displayName)}</Text>
                </View>
                <View style={styles.meta}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.displayName}
                  </Text>
                  <Text style={styles.handle} numberOfLines={1}>
                    @{item.username}
                  </Text>
                  {!isSearching || followers > 0 ? (
                    <View style={styles.statsRow}>
                      <Ionicons name="people" size={11} color={colors.goldMuted} />
                      <Text style={styles.statsText}>
                        {formatCount(followers)} {followers === 1 ? 'follower' : 'followers'}
                      </Text>
                    </View>
                  ) : null}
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
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerBlock: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    gap: 2,
  },
  headerTitle: { ...typography.title, color: colors.textPrimary },
  headerSub: { ...typography.caption, color: colors.goldMuted },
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
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  statsText: {
    fontFamily: 'Montserrat_600SemiBold',
    fontSize: 11,
    color: colors.goldMuted,
    letterSpacing: 0.2,
  },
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
