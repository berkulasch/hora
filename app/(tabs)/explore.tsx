import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Dimensions, FlatList, StyleSheet, Text, View } from 'react-native';
import { Aperture } from '@/components/Aperture';
import { EmptyState } from '@/components/EmptyState';
import { FeaturedCarousel } from '@/components/FeaturedCarousel';
import { Icon } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SkeletonGrid } from '@/components/Skeleton';
import { Avatar } from '@/components/ui/Avatar';
import { Chip } from '@/components/ui/Chip';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { SearchField } from '@/components/ui/SearchField';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useToast } from '@/components/ui/Toast';
import { WatchCard } from '@/components/WatchCard';
import { useAuth } from '@/hooks/useAuth';
import { useCollection } from '@/hooks/useCollection';
import { useFollowing } from '@/hooks/useFollowing';
import { useWishlist } from '@/hooks/useWishlist';
import { removeFromCollectionByWatchId } from '@/services/collection';
import {
  fetchPopularCollectors,
  followUser,
  PopularCollector,
  searchUsers,
  unfollowUser,
} from '@/services/follow';
import { fetchAllWatches } from '@/services/watches';
import { addToWishlist, removeFromWishlistByWatchId } from '@/services/wishlist';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { UserProfile, Watch } from '@/types';

const SCREEN_WIDTH = Dimensions.get('window').width;
const CARD_WIDTH = (SCREEN_WIDTH - spacing.lg * 2 - spacing.md) / 2;

type Mode = 'watches' | 'collectors';
type SortMode = 'default' | 'newly' | 'best';
type GridRow = { id: string; items: Watch[] };

export default function ExploreScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { items: wishlistItems } = useWishlist();
  const { items: collectionItems } = useCollection();
  const params = useLocalSearchParams<{ mode?: string }>();
  const toast = useToast();

  const [mode, setMode] = useState<Mode>(params.mode === 'collectors' ? 'collectors' : 'watches');
  const [search, setSearch] = useState('');
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  // Optimistic wishlist state: the heart flips on tap, before the insert and
  // the realtime refetch come back. An override holds while its write is in
  // flight and until the next wishlist refetch lands (`base` is the list it
  // was made against); after that the server list is the truth again.
  const [wishOverrides, setWishOverrides] = useState<
    Record<string, { on: boolean; base: typeof wishlistItems }>
  >({});

  // Watches state
  const [watches, setWatches] = useState<Watch[]>([]);
  const [watchesLoading, setWatchesLoading] = useState(true);
  const [sortMode, setSortMode] = useState<SortMode>('default');

  // Collectors state
  const [popular, setPopular] = useState<PopularCollector[]>([]);
  const [popularLoaded, setPopularLoaded] = useState(false);
  // Search results tagged with the term they answer; loading is derived.
  const [searchState, setSearchState] = useState<{ term: string; results: UserProfile[] } | null>(null);
  // "Newly added" cutoff is captured when the filter is chosen (not in render).
  const [newlyCutoff, setNewlyCutoff] = useState(0);
  // Follow state comes from the live following list, so a follow made on a
  // profile screen shows here too. Overrides flip the button on tap and hold
  // until the list refetches (`base` is the list they were made against).
  const { followingIds } = useFollowing(user?.uid);
  const [followOverrides, setFollowOverrides] = useState<
    Record<string, { on: boolean; base: string[] }>
  >({});
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const followingSet = useMemo(() => {
    const ids = new Set(followingIds);
    for (const [id, o] of Object.entries(followOverrides)) {
      if (busyUid !== id && o.base !== followingIds) continue;
      if (o.on) ids.add(id);
      else ids.delete(id);
    }
    return ids;
  }, [followingIds, followOverrides, busyUid]);

  // Refetch on focus: removing a watch from the shelf (or adding one) changes
  // the catalog previews and can remove a watch you created, so coming back
  // here must show that rather than the list from the first visit.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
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
    }, []),
  );

  // Only fetch popular collectors when the Collectors segment is opened —
  // no reason to hit the users endpoint if the user only cares about watches.
  useEffect(() => {
    if (mode !== 'collectors' || popularLoaded) return;
    let cancelled = false;
    fetchPopularCollectors(50, user?.uid)
      .then((list) => {
        if (!cancelled) setPopular(list);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setPopularLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, popularLoaded, user?.uid]);

  // Collectors search — debounced, min 2 chars, only when in Collectors mode.
  useEffect(() => {
    if (mode !== 'collectors' || !user) return;
    const term = search.trim();
    if (term.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const results = await searchUsers(term, user.uid);
        if (cancelled) return;
        setSearchState({ term, results });
      } catch {
        if (!cancelled) setSearchState({ term, results: [] });
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode, search, user]);

  const serverWishlistedIds = useMemo(
    () => new Set(wishlistItems.map((i) => i.watchId)),
    [wishlistItems],
  );
  const wishlistedIds = useMemo(() => {
    const ids = new Set(serverWishlistedIds);
    for (const [id, o] of Object.entries(wishOverrides)) {
      if (!pendingIds.has(id) && o.base !== wishlistItems) continue;
      if (o.on) ids.add(id);
      else ids.delete(id);
    }
    return ids;
  }, [serverWishlistedIds, wishOverrides, pendingIds, wishlistItems]);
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
      result = result.filter((w) => w.createdAt >= newlyCutoff);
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
  }, [watches, search, sortMode, newlyCutoff]);

  const gridData = useMemo<GridRow[]>(() => {
    const rows: GridRow[] = [];
    for (let i = 0; i < filteredWatches.length; i += 2) {
      rows.push({ id: filteredWatches[i].id, items: filteredWatches.slice(i, i + 2) });
    }
    return rows;
  }, [filteredWatches]);

  const searchTerm = search.trim();
  const isSearchingCollectors = searchTerm.length >= 2;
  const searchFresh = searchState?.term === searchTerm;
  const collectorsList: UserProfile[] = isSearchingCollectors
    ? searchFresh
      ? searchState.results
      : []
    : popular;
  const collectorsLoading = isSearchingCollectors ? !searchFresh : mode === 'collectors' && !popularLoaded;

  const hasActiveWatchFilter = sortMode !== 'default' || search.trim().length > 0;

  function clearFilters() {
    setSearch('');
    setSortMode('default');
  }

  async function toggleWishlist(watch: Watch) {
    if (!user || pendingIds.has(watch.id)) return;
    const wasWishlisted = wishlistedIds.has(watch.id);
    setPendingIds((prev) => new Set([...prev, watch.id]));
    setWishOverrides((prev) => ({ ...prev, [watch.id]: { on: !wasWishlisted, base: wishlistItems } }));
    try {
      if (wasWishlisted) {
        await removeFromWishlistByWatchId(user.uid, watch.id);
      } else {
        await addToWishlist(user.uid, watch.id);
      }
    } catch {
      setWishOverrides((prev) => {
        const next = { ...prev };
        delete next[watch.id];
        return next;
      });
      toast.error('Could not update wishlist');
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
      // Your photo (and a catalog entry only you used) leave with it.
      fetchAllWatches().then(setWatches).catch(() => {});
    } catch {
      toast.error('Could not update your shelf');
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
    const wasFollowing = followingSet.has(target.uid);
    setBusyUid(target.uid);
    setFollowOverrides((prev) => ({ ...prev, [target.uid]: { on: !wasFollowing, base: followingIds } }));
    try {
      if (wasFollowing) {
        await unfollowUser(user.uid, target.uid);
      } else {
        await followUser(user.uid, target);
      }
    } catch {
      setFollowOverrides((prev) => {
        const next = { ...prev };
        delete next[target.uid];
        return next;
      });
      toast.error('Could not update follow');
    } finally {
      setBusyUid(null);
    }
  }

  function toggleSort(next: Exclude<SortMode, 'default'>) {
    if (next === 'newly') setNewlyCutoff(Date.now() - 24 * 60 * 60 * 1000);
    setSortMode((prev) => (prev === next ? 'default' : next));
  }

  function switchMode(next: Mode) {
    if (next === mode) return;
    setMode(next);
    setSearch('');
  }

  // Editor's picks: photographed, well-regarded references. Hidden while the
  // user is searching or filtering so results start at the top.
  const featured = useMemo(
    () =>
      watches
        .filter((w) => !!w.community.communityPhotoUrl)
        .slice()
        .sort(
          (a, b) =>
            b.community.ratingAverage * 10 + b.community.collectorsCount -
            (a.community.ratingAverage * 10 + a.community.collectorsCount),
        )
        .slice(0, 6),
    [watches],
  );

  const watchSectionLabel =
    sortMode === 'newly' ? 'Newly added · 24h' : sortMode === 'best' ? 'Best rated' : 'The catalogue';

  const watchesHeader = (
    <View style={styles.listHeader}>
      {!hasActiveWatchFilter && featured.length > 0 ? (
        <FeaturedCarousel watches={featured} onOpen={(w) => router.push(`/watch/${w.id}`)} />
      ) : null}

      <View style={styles.chipsRow}>
        <Chip
          icon={<Icon name="sparkles-outline" size={13} color={sortMode === 'newly' ? colors.goldLight : colors.textMuted} />}
          label="Newly added"
          selected={sortMode === 'newly'}
          onPress={() => toggleSort('newly')}
        />
        <Chip
          icon={<Icon name="star-outline" size={13} color={sortMode === 'best' ? colors.goldLight : colors.textMuted} />}
          label="Best rated"
          selected={sortMode === 'best'}
          onPress={() => toggleSort('best')}
        />
      </View>

      <View style={styles.sectionRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionEyebrow}>
            {filteredWatches.length > 0 ? `${filteredWatches.length} references` : 'Browse'}
          </Text>
          <Text style={styles.sectionTitle}>{watchSectionLabel}</Text>
        </View>
        {hasActiveWatchFilter ? (
          <PressableScale onPress={clearFilters} hitSlop={8} accessibilityRole="button">
            <Text style={styles.clearText}>Clear</Text>
          </PressableScale>
        ) : null}
      </View>
    </View>
  );

  const collectorsHeader = (
    <View style={styles.listHeader}>
      <View style={styles.sectionRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionEyebrow}>
            {collectorsList.length > 0 ? `${collectorsList.length} people` : 'Community'}
          </Text>
          <Text style={styles.sectionTitle}>
            {isSearchingCollectors ? 'Search results' : 'Notable collectors'}
          </Text>
        </View>
      </View>
    </View>
  );

  return (
    <Screen padded={false}>
      <ScreenHeader
        eyebrow="Discover"
        title="Explore"
        actions={[
          {
            icon: 'scan-outline',
            onPress: () => router.push('/collection/add'),
            variant: 'primary',
            accessibilityLabel: 'Identify a watch',
          },
        ]}
      />

      <View style={styles.controls}>
        <SegmentedControl
          options={MODE_OPTIONS}
          value={mode}
          onChange={switchMode}
        />
        <SearchField
          placeholder={mode === 'watches' ? 'Brand, model or reference' : 'Search collectors by username'}
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={mode === 'watches'}
          returnKeyType="search"
        />
      </View>

      {mode === 'watches' ? (
        <FlatList<GridRow>
          data={gridData}
          keyExtractor={(row) => row.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={watchesHeader}
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          renderItem={({ item: row, index }) => (
            <FadeInView index={index} style={styles.gridRow}>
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
            </FadeInView>
          )}
          ListEmptyComponent={
            watchesLoading ? (
              <SkeletonGrid count={4} />
            ) : hasActiveWatchFilter ? (
              <EmptyState
                icon="search-outline"
                title="No matches"
                description="Try a different search or remove the active filter."
                action={<PrimaryButton label="Clear filters" variant="secondary" onPress={clearFilters} />}
              />
            ) : (
              <EmptyState
                icon="watch-outline"
                title="The catalogue awaits"
                description="Photograph a watch to identify it and add the very first reference."
              />
            )
          }
        />
      ) : (
        <FlatList<UserProfile>
          data={collectorsList}
          keyExtractor={(u) => u.uid}
          contentContainerStyle={styles.list}
          ListHeaderComponent={collectorsHeader}
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          renderItem={({ item, index }) => (
            <FadeInView index={index}>
              <CollectorRow
                user={item}
                isFollowing={followingSet.has(item.uid)}
                busy={busyUid === item.uid}
                onOpen={() => router.push(`/users/${item.uid}`)}
                onToggleFollow={() => toggleFollow(item)}
                showFollowButton={!!user && user.uid !== item.uid}
              />
            </FadeInView>
          )}
          ItemSeparatorComponent={() => <View style={styles.rowSeparator} />}
          ListEmptyComponent={
            collectorsLoading ? (
              <View style={styles.loadingWrap}>
                <Aperture size={36} motion="loading" />
              </View>
            ) : (
              <EmptyState
                icon="people-outline"
                title={isSearchingCollectors ? 'No collectors match' : 'No collectors yet'}
                description={
                  isSearchingCollectors ? 'Try a different username.' : 'Once other people join, they’ll show up here.'
                }
              />
            )
          }
        />
      )}
    </Screen>
  );
}

const MODE_OPTIONS = [
  { value: 'watches', label: 'Watches' },
  { value: 'collectors', label: 'Collectors' },
] as const;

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
    <PressableScale onPress={onOpen} scaleTo={0.98} style={styles.collectorRow} accessibilityRole="button">
      <Avatar uri={user.photoURL} name={user.displayName} size={48} ring />
      <View style={styles.collectorMeta}>
        <Text style={styles.collectorName} numberOfLines={1}>
          {user.displayName}
        </Text>
        <Text style={styles.collectorHandle} numberOfLines={1}>
          @{user.username}
        </Text>
      </View>
      {showFollowButton ? (
        <PrimaryButton
          label={isFollowing ? 'Following' : 'Follow'}
          variant={isFollowing ? 'secondary' : 'primary'}
          size="sm"
          loading={busy}
          onPress={onToggleFollow}
          style={styles.followBtn}
        />
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  controls: { paddingHorizontal: spacing.lg, gap: spacing.md, paddingBottom: spacing.md },

  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, paddingTop: spacing.sm },
  gridRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },

  listHeader: { gap: spacing.lg, paddingBottom: spacing.lg },
  chipsRow: { flexDirection: 'row', gap: spacing.sm },

  sectionRow: { flexDirection: 'row', alignItems: 'flex-end' },
  sectionEyebrow: { ...typography.eyebrow, marginBottom: 4 },
  sectionTitle: { ...typography.title, color: colors.textPrimary },
  clearText: { ...typography.label, color: colors.gold, marginBottom: 6 },

  rowSeparator: { height: spacing.sm },
  collectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
  },
  collectorMeta: { flex: 1, gap: 1 },
  collectorName: { fontFamily: fonts.displaySemiBold, fontSize: 20, lineHeight: 24, color: colors.textPrimary },
  collectorHandle: { ...typography.caption, color: colors.textMuted },
  followBtn: { minWidth: 96 },

  loadingWrap: { paddingTop: spacing.xxl, alignItems: 'center' },
});
