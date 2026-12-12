import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Dimensions, FlatList, StyleSheet, Text, View } from 'react-native';
import { Aperture } from '@/components/Aperture';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SkeletonGrid } from '@/components/Skeleton';
import { RankItem, RankList } from '@/features/explore/RankList';
import { STAT_ICONS } from '@/components/watch/WatchStats';
import { useSendToRoom } from '@/features/rooms/SendToRoom';
import { ArrivalItem, ShelfArrivals } from '@/features/explore/ShelfArrivals';
import { Avatar } from '@/components/ui/Avatar';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { SearchField } from '@/components/ui/SearchField';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useToast } from '@/components/ui/Toast';
import { WatchCard, watchCardTitle } from '@/components/WatchCard';
import { useAuth } from '@/hooks/useAuth';
import { useCollection } from '@/hooks/useCollection';
import { useFollowing } from '@/hooks/useFollowing';
import { useUnreadNotificationCount } from '@/hooks/useNotifications';
import { useWishlist } from '@/hooks/useWishlist';
import { removeFromCollectionByWatchId } from '@/services/collection';
import {
  fetchPopularCollectors,
  followUser,
  PopularCollector,
  searchUsers,
  unfollowUser,
} from '@/services/follow';
import { fetchHighlights, Highlights } from '@/services/highlights';
import { fetchShelfArrivals, ShelfArrival } from '@/services/recentShelves';
import { fetchAllWatches } from '@/services/watches';
import { fetchWatchOwners, WatchOwner } from '@/services/watchOwners';
import { addToWishlist, removeFromWishlistByWatchId } from '@/services/wishlist';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { UserProfile, Watch } from '@/types';
import { formatRating } from '@/utils/format';

const SCREEN_WIDTH = Dimensions.get('window').width;
const CARD_WIDTH = (SCREEN_WIDTH - spacing.lg * 2 - spacing.md) / 2;

type Mode = 'watches' | 'collectors';

function windowSuffix(days: number): string {
  if (days <= 7) return 'this week';
  if (days <= 31) return 'this month';
  return 'this year';
}

/** Explore leads with new shelf arrivals only once there are a few. */
const MIN_ARRIVALS = 3;

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
type GridRow = { id: string; items: Watch[] };

export default function ExploreScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { sendToRoom } = useSendToRoom();
  const { items: wishlistItems } = useWishlist();
  const { items: collectionItems } = useCollection();
  const params = useLocalSearchParams<{ mode?: string }>();
  const toast = useToast();
  const unreadCount = useUnreadNotificationCount(user?.uid);
  const [highlights, setHighlights] = useState<Highlights | null>(null);
  const [arrivals, setArrivals] = useState<ShelfArrival[]>([]);
  const [owners, setOwners] = useState<Record<string, WatchOwner>>({});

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

  // Collectors state
  const [popular, setPopular] = useState<PopularCollector[]>([]);
  const [popularLoaded, setPopularLoaded] = useState(false);
  // Search results tagged with the term they answer; loading is derived.
  const [searchState, setSearchState] = useState<{ term: string; results: UserProfile[] } | null>(null);
  // "Newly added" cutoff is captured when the filter is chosen (not in render).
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
          return fetchWatchOwners(list.map((w) => String(w.id)));
        })
        .then((o) => {
          if (!cancelled && o) setOwners(o);
        })
        .catch(() => {
          if (!cancelled) setWatchesLoading(false);
        });
      fetchHighlights()
        .then((h) => {
          if (!cancelled) setHighlights(h);
        })
        .catch(() => {});
      fetchShelfArrivals().then((a) => {
        if (!cancelled) setArrivals(a);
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
    return result;
  }, [watches, search]);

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

  const hasActiveWatchFilter = search.trim().length > 0;

  function clearFilters() {
    setSearch('');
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

  function switchMode(next: Mode) {
    if (next === mode) return;
    setMode(next);
    setSearch('');
  }

  // ─── Lead: new on shelves, then ranked lists ────────────────────────────
  // Hidden while searching or filtering so results start at the top.
  const byId = useMemo(() => new Map(watches.map((w) => [w.id, w])), [watches]);

  const arrivalItems = useMemo<ArrivalItem[]>(
    () =>
      arrivals
        .filter((a) => byId.has(a.watchId) && a.photoUri)
        .map((a) => ({ ...a, watch: byId.get(a.watchId)! })),
    [arrivals, byId],
  );
  const showArrivals = arrivalItems.length >= MIN_ARRIVALS;

  const ranks = useMemo(() => {
    const rows = (highlights?.rows ?? []).filter((r) => byId.has(r.watchId));
    const wanted: RankItem[] = rows
      .filter((r) => r.wishlistAdds > 0)
      .sort((a, b) => b.wishlistAdds - a.wishlistAdds || b.hype - a.hype)
      .slice(0, 5)
      .map((r) => ({ watch: byId.get(r.watchId)!, metric: String(r.wishlistAdds), icon: STAT_ICONS.wishlists, label: plural(r.wishlistAdds, 'wishlist', 'wishlists') }));

    // Top rated: this window's ratings, else the catalogue's best overall.
    const ratedRows = rows
      .filter((r) => r.ratingCount > 0 && r.ratingAvg != null)
      .sort((a, b) => (b.ratingAvg ?? 0) - (a.ratingAvg ?? 0) || b.ratingCount - a.ratingCount);
    const ratedAllTime = ratedRows.length < 2;
    const rated: RankItem[] = !ratedAllTime
      ? ratedRows.slice(0, 5).map((r) => ({ watch: byId.get(r.watchId)!, metric: formatRating(r.ratingAvg ?? 0), icon: STAT_ICONS.rating, label: `rated ${formatRating(r.ratingAvg ?? 0)} out of 10` }))
      : watches
          .filter((w) => w.community.ratingCount > 0)
          .sort((a, b) => b.community.ratingAverage - a.community.ratingAverage || b.community.ratingCount - a.community.ratingCount)
          .slice(0, 5)
          .map((w) => ({ watch: w, metric: formatRating(w.community.ratingAverage), icon: STAT_ICONS.rating, label: `rated ${formatRating(w.community.ratingAverage)} out of 10` }));

    const suffix = windowSuffix(highlights?.days ?? 7);
    return {
      wanted: wanted.length >= 2 ? wanted : [],
      rated: rated.length >= 2 ? rated : [],
      wantedTitle: `Most wanted ${suffix}`,
      ratedTitle: ratedAllTime ? 'Top rated' : `Top rated ${suffix}`,
    };
  }, [watches, highlights, byId]);

  const watchSectionLabel = search.trim() ? 'Results' : 'All watches';

  const watchesHeader = (
    <View style={styles.listHeader}>
      {!hasActiveWatchFilter && (showArrivals || ranks.wanted.length > 0 || ranks.rated.length > 0) ? (
        <View style={styles.leadBlock}>
          {showArrivals ? (
            <ShelfArrivals
              items={arrivalItems}
              onOpenWatch={(w) => router.push(`/watch/${w.id}`)}
              onOpenOwner={(uid) => router.push({ pathname: '/users/[uid]', params: { uid } })}
              onLongPressItem={(it) => {
                if (!it.photoUri) return;
                sendToRoom({
                  photoUrl: it.photoUri,
                  watchId: String(it.watch.id),
                  label: `${it.watch.brand} ${watchCardTitle(it.watch)}`,
                  ownerId: it.owner.uid,
                  ownerUsername: it.owner.username,
                });
              }}
            />
          ) : null}
          <RankList title={ranks.wantedTitle} items={ranks.wanted} onOpen={(w) => router.push(`/watch/${w.id}`)} />
          <RankList title={ranks.ratedTitle} items={ranks.rated} onOpen={(w) => router.push(`/watch/${w.id}`)} />
        </View>
      ) : null}

      <View style={styles.sectionRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>{watchSectionLabel}</Text>
          {filteredWatches.length > 0 ? (
            <Text style={styles.countLine}>{plural(filteredWatches.length, 'watch', 'watches')}</Text>
          ) : null}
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
          <Text style={styles.sectionTitle}>
            {isSearchingCollectors ? 'Search results' : 'Collectors to follow'}
          </Text>
          {collectorsList.length > 0 ? (
            <Text style={styles.countLine}>{plural(collectorsList.length, 'collector', 'collectors')}</Text>
          ) : null}
        </View>
      </View>
    </View>
  );

  return (
    <Screen padded={false}>
      <ScreenHeader
        title="Home"
        actions={[
          {
            icon: unreadCount > 0 ? 'notifications' : 'notifications-outline',
            badge: unreadCount,
            onPress: () => router.push('/notifications'),
            accessibilityLabel: 'Notifications',
          },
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
          placeholder={mode === 'watches' ? 'Search by brand or model' : 'Search collectors by username'}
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
                  // No wishlist heart on a watch that is already on your shelf.
                  onToggleWishlist={
                    collectedIds.has(watch.id) ? undefined : () => toggleWishlist(watch)
                  }
                  onAddToCollection={() => toggleCollection(watch)}
                  owner={owners[String(watch.id)]}
                  onOpenOwner={(uid) => router.push({ pathname: '/users/[uid]', params: { uid } })}
                  onLongPressImage={(uri) => {
                    const owner = owners[String(watch.id)];
                    sendToRoom({
                      photoUrl: uri,
                      watchId: String(watch.id),
                      label: `${watch.brand} ${watchCardTitle(watch)}`,
                      // Credit the collector only when this is their own photo.
                      ownerId: owner?.uid && owner.photoUri === uri ? owner.uid : null,
                      ownerUsername: owner?.uid && owner.photoUri === uri ? owner.username : null,
                    });
                  }}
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
                title="Not in the catalogue yet"
                description="Take a photo of the watch. We'll identify it and add it for everyone."
                action={
                  <View style={styles.emptyActions}>
                    <PrimaryButton label="Identify with a photo" onPress={() => router.push('/collection/add')} />
                    <PrimaryButton label="Clear search" variant="secondary" onPress={clearFilters} />
                  </View>
                }
              />
            ) : (
              <EmptyState
                icon="watch-outline"
                title="The catalogue is empty"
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
  leadBlock: { gap: spacing.xl, marginBottom: spacing.xl },
  countLine: { ...typography.caption, color: colors.textMuted },
  emptyActions: { gap: spacing.sm, alignSelf: 'stretch' },

  sectionRow: { flexDirection: 'row', alignItems: 'flex-end' },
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
