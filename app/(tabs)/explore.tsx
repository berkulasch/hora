import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { WatchCard } from '@/components/WatchCard';
import { useAuth } from '@/hooks/useAuth';
import { useCollection } from '@/hooks/useCollection';
import { useWishlist } from '@/hooks/useWishlist';
import { removeFromCollectionByWatchId } from '@/services/collection';
import {
  fetchPopularCollectors,
  followUser,
  isFollowing,
  PopularCollector,
  searchUsers,
  unfollowUser,
} from '@/services/follow';
import { fetchAllWatches } from '@/services/watches';
import { addToWishlist, removeFromWishlistByWatchId } from '@/services/wishlist';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { UserProfile, Watch } from '@/types';

const SCREEN_WIDTH = Dimensions.get('window').width;
const CARD_WIDTH = (SCREEN_WIDTH - spacing.lg * 2 - spacing.md) / 2;

type Mode = 'watches' | 'collectors';
type SortMode = 'default' | 'newly' | 'best';
type GridRow = { id: string; items: Watch[] };

function collectorInitials(name: string): string {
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

export default function ExploreScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { items: wishlistItems } = useWishlist();
  const { items: collectionItems } = useCollection();
  const params = useLocalSearchParams<{ mode?: string }>();

  const [mode, setMode] = useState<Mode>(params.mode === 'collectors' ? 'collectors' : 'watches');
  const [search, setSearch] = useState('');
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());

  // Watches state
  const [watches, setWatches] = useState<Watch[]>([]);
  const [watchesLoading, setWatchesLoading] = useState(true);
  const [sortMode, setSortMode] = useState<SortMode>('default');

  // Collectors state
  const [popular, setPopular] = useState<PopularCollector[]>([]);
  const [popularLoading, setPopularLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  const [collectorsSearching, setCollectorsSearching] = useState(false);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});
  const [busyUid, setBusyUid] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setWatchesLoading(true);
    fetchAllWatches()
      .then((list) => {
        if (!cancelled) {
          setWatches(list);
          setWatchesLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setWatchesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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

  // Only fetch popular collectors when the Collectors segment is opened —
  // no reason to hit the users endpoint if the user only cares about watches.
  useEffect(() => {
    if (mode !== 'collectors' || popular.length > 0) return;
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
    return () => {
      cancelled = true;
    };
  }, [mode, popular.length, user?.uid, hydrateFollowFlags]);

  // Collectors search — debounced, min 2 chars, only when in Collectors mode.
  useEffect(() => {
    if (mode !== 'collectors' || !user) return;
    const term = search.trim();
    if (term.length < 2) {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    setCollectorsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchUsers(term, user.uid);
        if (cancelled) return;
        setSearchResults(results);
        await hydrateFollowFlags(results);
      } finally {
        if (!cancelled) setCollectorsSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode, search, user, hydrateFollowFlags]);

  const wishlistedIds = useMemo(
    () => new Set(wishlistItems.map((i) => i.watchId)),
    [wishlistItems],
  );
  const collectedIds = useMemo(
    () => new Set(collectionItems.map((i) => i.watchId)),
    [collectionItems],
  );

  const filteredWatches = useMemo(() => {
    let result = watches;
    const q = search.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (w) =>
          w.brand.toLowerCase().includes(q) ||
          (w.collection ?? '').toLowerCase().includes(q) ||
          w.model.toLowerCase().includes(q) ||
          w.reference.toLowerCase().includes(q),
      );
    }
    if (sortMode === 'newly') {
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      result = result.filter((w) => w.createdAt >= cutoff);
    } else if (sortMode === 'best') {
      result = result
        .filter((w) => (w.community.ratingCount ?? 0) > 0)
        .slice()
        .sort((a, b) => {
          const diff = b.community.ratingAverage - a.community.ratingAverage;
          if (diff !== 0) return diff;
          return b.community.ratingCount - a.community.ratingCount;
        });
    }
    return result;
  }, [watches, search, sortMode]);

  const gridData = useMemo<GridRow[]>(() => {
    const rows: GridRow[] = [];
    for (let i = 0; i < filteredWatches.length; i += 2) {
      rows.push({ id: filteredWatches[i].id, items: filteredWatches.slice(i, i + 2) });
    }
    return rows;
  }, [filteredWatches]);

  const isSearchingCollectors = search.trim().length >= 2;
  const collectorsList: UserProfile[] = isSearchingCollectors ? searchResults : popular;
  const collectorsLoading = isSearchingCollectors ? collectorsSearching : popularLoading;

  const hasActiveWatchFilter = sortMode !== 'default' || search.trim().length > 0;

  function clearFilters() {
    setSearch('');
    setSortMode('default');
  }

  async function toggleWishlist(watch: Watch) {
    if (!user || pendingIds.has(watch.id)) return;
    setPendingIds((prev) => new Set([...prev, watch.id]));
    try {
      if (wishlistedIds.has(watch.id)) {
        await removeFromWishlistByWatchId(user.uid, watch.id);
      } else {
        await addToWishlist(user.uid, watch.id);
      }
    } catch {
      Alert.alert('Error', 'Could not update wishlist.');
    } finally {
      setPendingIds((prev) => {
        const n = new Set(prev);
        n.delete(watch.id);
        return n;
      });
    }
  }

  async function toggleCollection(watch: Watch) {
    if (!user || pendingIds.has(watch.id)) return;
    // First adds always go through identification, never the known-watchId
    // shortcut. If we trusted the tapped catalog row, a user photographing a
    // different watch would silently attach their photo to the wrong entry.
    // The identify flow either confirms the same watch or shows the actual
    // one, so the catalog and the photo can never diverge.
    if (!collectedIds.has(watch.id)) {
      router.push('/collection/add');
      return;
    }
    setPendingIds((prev) => new Set([...prev, watch.id]));
    try {
      await removeFromCollectionByWatchId(user.uid, watch.id);
    } catch {
      Alert.alert('Error', 'Could not update collection.');
    } finally {
      setPendingIds((prev) => {
        const n = new Set(prev);
        n.delete(watch.id);
        return n;
      });
    }
  }

  async function toggleFollow(target: UserProfile) {
    if (!user || busyUid) return;
    setBusyUid(target.uid);
    try {
      if (followingMap[target.uid]) {
        await unfollowUser(user.uid, target.uid);
        setFollowingMap((prev) => ({ ...prev, [target.uid]: false }));
      } else {
        await followUser(user.uid, target);
        setFollowingMap((prev) => ({ ...prev, [target.uid]: true }));
      }
    } catch {
      Alert.alert('Error', 'Could not update follow.');
    } finally {
      setBusyUid(null);
    }
  }

  function toggleSort(next: Exclude<SortMode, 'default'>) {
    setSortMode((prev) => (prev === next ? 'default' : next));
  }

  function switchMode(next: Mode) {
    if (next === mode) return;
    setMode(next);
    setSearch('');
  }

  const watchSectionLabel =
    sortMode === 'newly' ? 'Newly Added · 24h' : sortMode === 'best' ? 'Best Rated' : 'All Watches';

  const watchesHeader = (
    <View style={styles.listHeader}>
      <View style={styles.chipsRow}>
        <FilterChip
          icon="sparkles-outline"
          label="Newly Added"
          active={sortMode === 'newly'}
          onPress={() => toggleSort('newly')}
        />
        <FilterChip
          icon="star-outline"
          label="Best Rated"
          active={sortMode === 'best'}
          onPress={() => toggleSort('best')}
        />
      </View>

      <View style={styles.sectionRow}>
        <Text style={styles.sectionLabel}>
          {watchSectionLabel}
          {filteredWatches.length > 0 ? `  ·  ${filteredWatches.length}` : ''}
        </Text>
        {hasActiveWatchFilter && (
          <Pressable onPress={clearFilters} hitSlop={8}>
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        )}
      </View>
    </View>
  );

  const collectorsHeader = (
    <View style={styles.listHeader}>
      <View style={styles.sectionRow}>
        <Text style={styles.sectionLabel}>
          {isSearchingCollectors ? 'Search Results' : 'Popular Collectors'}
          {collectorsList.length > 0 ? `  ·  ${collectorsList.length}` : ''}
        </Text>
      </View>
    </View>
  );

  return (
    <Screen padded={false}>
      <ScreenHeader
        title="Explore"
        actions={[
          { icon: 'camera-outline', onPress: () => router.push('/collection/add') },
        ]}
      />

      <View style={styles.segmentWrap}>
        <SegmentButton
          label="Watches"
          active={mode === 'watches'}
          onPress={() => switchMode('watches')}
        />
        <SegmentButton
          label="Collectors"
          active={mode === 'collectors'}
          onPress={() => switchMode('collectors')}
        />
      </View>

      <View style={styles.searchRow}>
        <View style={styles.searchWrap}>
          <Icon name="search-outline" size={16} color={colors.goldMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder={
              mode === 'watches'
                ? 'Search brand, model, reference...'
                : 'Search collectors by username'
            }
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
            autoCorrect={mode === 'watches'}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
      </View>

      {mode === 'watches' ? (
        <FlatList<GridRow>
          data={gridData}
          keyExtractor={(row) => row.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={watchesHeader}
          renderItem={({ item: row }) => (
            <View style={styles.gridRow}>
              {row.items.map((watch) => (
                <WatchCard
                  key={watch.id}
                  watch={watch}
                  cardWidth={CARD_WIDTH}
                  wishlisted={wishlistedIds.has(watch.id)}
                  collected={collectedIds.has(watch.id)}
                  pending={pendingIds.has(watch.id)}
                  onPress={() => router.push(`/watch/${watch.id}`)}
                  onToggleWishlist={() => toggleWishlist(watch)}
                  onAddToCollection={() => toggleCollection(watch)}
                />
              ))}
              {row.items.length === 1 && <View style={{ width: CARD_WIDTH }} />}
            </View>
          )}
          ListEmptyComponent={
            watchesLoading ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator color={colors.gold} size="large" />
              </View>
            ) : (
              <WatchesEmptyState hasFilter={hasActiveWatchFilter} onClear={clearFilters} />
            )
          }
        />
      ) : (
        <FlatList<UserProfile>
          data={collectorsList}
          keyExtractor={(u) => u.uid}
          contentContainerStyle={styles.list}
          ListHeaderComponent={collectorsHeader}
          renderItem={({ item }) => (
            <CollectorRow
              user={item}
              isFollowing={!!followingMap[item.uid]}
              busy={busyUid === item.uid}
              onOpen={() => router.push(`/users/${item.uid}`)}
              onToggleFollow={() => toggleFollow(item)}
              showFollowButton={!!user && user.uid !== item.uid}
            />
          )}
          ItemSeparatorComponent={() => <View style={styles.rowSeparator} />}
          ListEmptyComponent={
            collectorsLoading ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator color={colors.gold} size="large" />
              </View>
            ) : (
              <CollectorsEmptyState isSearching={isSearchingCollectors} />
            )
          }
        />
      )}
    </Screen>
  );
}

function SegmentButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.segment,
        active && styles.segmentActive,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{label}</Text>
    </Pressable>
  );
}

function FilterChip({
  icon,
  label,
  active,
  onPress,
}: {
  icon: 'sparkles-outline' | 'star-outline';
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active && styles.chipActive,
        pressed && styles.pressed,
      ]}
    >
      <Icon
        name={icon}
        size={13}
        color={active ? colors.textInverse : colors.textMuted}
      />
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function CollectorRow({
  user,
  isFollowing,
  busy,
  onOpen,
  onToggleFollow,
  showFollowButton,
}: {
  user: UserProfile;
  isFollowing: boolean;
  busy: boolean;
  onOpen: () => void;
  onToggleFollow: () => void;
  showFollowButton: boolean;
}) {
  return (
    <Pressable
      onPress={onOpen}
      style={({ pressed }) => [styles.collectorRow, pressed && styles.pressed]}
    >
      <View style={styles.collectorAvatar}>
        <Text style={styles.collectorAvatarText}>{collectorInitials(user.displayName)}</Text>
      </View>
      <View style={styles.collectorMeta}>
        <Text style={styles.collectorName} numberOfLines={1}>
          {user.displayName}
        </Text>
        <Text style={styles.collectorHandle} numberOfLines={1}>
          @{user.username}
        </Text>
      </View>
      {showFollowButton ? (
        <Pressable
          onPress={onToggleFollow}
          disabled={busy}
          style={({ pressed }) => [
            styles.followBtn,
            isFollowing && styles.followingBtn,
            pressed && styles.pressed,
            busy && styles.disabled,
          ]}
        >
          {busy ? (
            <ActivityIndicator
              size="small"
              color={isFollowing ? colors.textPrimary : colors.textInverse}
            />
          ) : (
            <Text style={[styles.followText, isFollowing && styles.followingText]}>
              {isFollowing ? 'Following' : 'Follow'}
            </Text>
          )}
        </Pressable>
      ) : null}
    </Pressable>
  );
}

function WatchesEmptyState({ hasFilter, onClear }: { hasFilter: boolean; onClear: () => void }) {
  if (hasFilter) {
    return (
      <View style={styles.gridEmpty}>
        <Icon name="search-outline" size={32} color={colors.textMuted} />
        <Text style={styles.gridEmptyTitle}>No matches</Text>
        <Text style={styles.gridEmptyDesc}>
          Try a different search or remove the active filter.
        </Text>
        <Pressable
          onPress={onClear}
          style={({ pressed }) => [styles.gridEmptyBtn, pressed && styles.pressed]}
        >
          <Text style={styles.gridEmptyBtnText}>Clear filters</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={styles.gridEmpty}>
      <Icon name="watch-outline" size={32} color={colors.border} />
      <Text style={styles.gridEmptyTitle}>No watches in catalog yet</Text>
      <Text style={styles.gridEmptyDesc}>
        Add the first one — photograph a watch to identify it.
      </Text>
    </View>
  );
}

function CollectorsEmptyState({ isSearching }: { isSearching: boolean }) {
  return (
    <View style={styles.gridEmpty}>
      <Icon name="people-outline" size={32} color={colors.border} />
      <Text style={styles.gridEmptyTitle}>
        {isSearching ? 'No collectors match' : 'No collectors yet'}
      </Text>
      <Text style={styles.gridEmptyDesc}>
        {isSearching
          ? 'Try a different username.'
          : 'Once other people join, they’ll show up here.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerAccent: {
    width: 3,
    height: 24,
    borderRadius: 2,
    backgroundColor: colors.gold,
  },
  headerTitle: { ...typography.title, color: colors.textPrimary },
  scanBtn: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },

  segmentWrap: {
    flexDirection: 'row',
    alignSelf: 'center',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  segment: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  segmentActive: { backgroundColor: colors.gold },
  segmentText: {
    ...typography.caption,
    color: colors.textMuted,
    fontFamily: 'Geist_600SemiBold',
    letterSpacing: 0.3,
  },
  segmentTextActive: { color: colors.textInverse },

  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    paddingHorizontal: spacing.md,
    height: 44,
    ...shadows.sm,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
    height: 42,
  },

  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },
  gridRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },

  listHeader: { gap: spacing.md, paddingBottom: spacing.sm },
  chipsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  chipActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  chipText: { ...typography.caption, color: colors.textMuted },
  chipTextActive: { color: colors.textInverse, fontFamily: 'Geist_600SemiBold' },

  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
  },
  sectionLabel: {
    ...typography.micro,
    color: colors.goldMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  clearText: { ...typography.caption, color: colors.gold },

  rowSeparator: { height: spacing.sm },
  collectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    ...shadows.sm,
  },
  collectorAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectorAvatarText: {
    ...typography.caption,
    color: colors.gold,
    fontWeight: '700',
  },
  collectorMeta: { flex: 1, gap: 2 },
  collectorName: { ...typography.bodyStrong, color: colors.textPrimary },
  collectorHandle: { ...typography.caption, color: colors.textMuted },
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
  followText: {
    ...typography.caption,
    color: colors.textInverse,
    fontWeight: '700',
  },
  followingText: { color: colors.textPrimary },
  disabled: { opacity: 0.6 },

  loadingWrap: { paddingTop: spacing.xxl, alignItems: 'center' },

  gridEmpty: {
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.xl,
  },
  gridEmptyTitle: { ...typography.bodyStrong, color: colors.textPrimary, textAlign: 'center' },
  gridEmptyDesc: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  gridEmptyBtn: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: spacing.sm,
  },
  gridEmptyBtnText: { ...typography.bodyStrong, color: colors.textPrimary },

  pressed: { opacity: 0.75 },
});
