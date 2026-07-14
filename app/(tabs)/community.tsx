import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyState } from '@/components/EmptyState';
import { GroupPostCard } from '@/components/GroupPostCard';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { Skeleton } from '@/components/Skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useCommunityFeed } from '@/hooks/useCommunityFeed';
import { useGroups } from '@/hooks/useGroups';
import { useMyGroups } from '@/hooks/useMyGroups';
import { colors, radius, spacing, typography } from '@/theme';
import { GroupPost } from '@/types';

type FeedFilter = 'forYou' | 'trending' | 'new' | 'nearby';

const FILTERS: { key: FeedFilter; label: string }[] = [
  { key: 'forYou', label: 'For You' },
  { key: 'trending', label: 'Trending' },
  { key: 'new', label: 'New' },
  { key: 'nearby', label: 'Nearby' },
];

export default function CommunityScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { groups: allGroups } = useGroups();
  const { groups: myGroups } = useMyGroups(user?.uid);
  const { posts, loading: feedLoading } = useCommunityFeed();
  const [filter, setFilter] = useState<FeedFilter>('forYou');

  const myGroupIds = useMemo(() => new Set(myGroups.map((g) => g.id)), [myGroups]);
  const groupNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const g of allGroups) map[g.id] = g.name;
    return map;
  }, [allGroups]);

  const sortedPosts = useMemo(() => {
    const list = [...posts];
    switch (filter) {
      case 'trending':
        return list.sort(
          (a, b) =>
            (b.likesCount ?? 0) + (b.commentsCount ?? 0) - ((a.likesCount ?? 0) + (a.commentsCount ?? 0)),
        );
      case 'new':
        return list.sort((a, b) => b.createdAt - a.createdAt);
      case 'forYou':
      case 'nearby':
      default:
        return list.sort((a, b) => {
          const aMine = myGroupIds.has(a.groupId) ? 1 : 0;
          const bMine = myGroupIds.has(b.groupId) ? 1 : 0;
          if (aMine !== bMine) return bMine - aMine;
          return b.createdAt - a.createdAt;
        });
    }
  }, [posts, filter, myGroupIds]);

  function goToGroup(groupId: string) {
    router.push({ pathname: '/community/[groupId]', params: { groupId } });
  }

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Community</Text>
          <Text style={styles.subtitle}>Groups and discussions for watch enthusiasts</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => router.push('/collection/add?mode=community')}
            style={({ pressed }) => [styles.iconBtn, styles.cameraBtn, pressed && styles.pressed]}
            hitSlop={8}
          >
            <Ionicons name="camera-outline" size={20} color={colors.goldMuted} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/home/discover')}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            hitSlop={8}
          >
            <Ionicons name="people-outline" size={20} color={colors.textPrimary} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/community/browse')}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            hitSlop={8}
          >
            <Ionicons name="search-outline" size={20} color={colors.textPrimary} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/community/create')}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            hitSlop={8}
          >
            <Ionicons name="add" size={20} color={colors.textPrimary} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {FILTERS.map((f) => (
          <Pressable
            key={f.key}
            onPress={() => setFilter(f.key)}
            style={({ pressed }) => [
              styles.filterChip,
              filter === f.key && styles.filterChipActive,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.filterChipLabel, filter === f.key && styles.filterChipLabelActive]}>
              {f.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {feedLoading ? (
        <View style={styles.skeletonWrap}>
          <Skeleton height={140} />
          <Skeleton height={140} />
        </View>
      ) : (
        <FlatList<GroupPost>
          style={styles.feed}
          data={sortedPosts}
          keyExtractor={(p) => `${p.groupId}:${p.id}`}
          contentContainerStyle={sortedPosts.length === 0 ? styles.emptyListContent : styles.feedList}
          renderItem={({ item }) => (
            <GroupPostCard
              post={item}
              currentUserId={user?.uid ?? ''}
              groupName={groupNameById[item.groupId]}
              onPressGroup={() => goToGroup(item.groupId)}
            />
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <EmptyState
                icon="people-outline"
                title="No community posts yet"
                description="Join a group and share the first post, or create your own community."
              />
              <PrimaryButton
                label="Discover Groups"
                onPress={() => router.push('/community/browse')}
                style={styles.discoverBtn}
              />
            </View>
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  headerText: { flex: 1, gap: 2 },
  headerActions: { flexDirection: 'row', gap: spacing.xs },
  title: { ...typography.title, color: colors.textPrimary },
  subtitle: { ...typography.caption, color: colors.textMuted },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBtn: { borderColor: colors.goldBorder, backgroundColor: colors.goldWash },
  pressed: { opacity: 0.85 },
  filterRow: { paddingHorizontal: spacing.lg, gap: spacing.sm, paddingBottom: spacing.md },
  filterChip: {
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  filterChipLabel: { ...typography.caption, color: colors.textSecondary, fontWeight: '600' },
  filterChipLabelActive: { color: colors.textInverse, fontFamily: 'Montserrat_600SemiBold' },
  skeletonWrap: { paddingHorizontal: spacing.lg, gap: spacing.md },
  feed: { flex: 1 },
  feedList: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  emptyListContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: 140,
  },
  empty: { alignItems: 'stretch', gap: spacing.xl },
  discoverBtn: { alignSelf: 'stretch' },
});
