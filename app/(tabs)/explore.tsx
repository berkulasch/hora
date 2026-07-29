import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Screen } from '@/components/Screen';
import { WatchCard } from '@/components/WatchCard';
import { useAuth } from '@/hooks/useAuth';
import { useCollection } from '@/hooks/useCollection';
import { useWishlist } from '@/hooks/useWishlist';
import { addToCollection, removeFromCollectionByWatchId } from '@/services/collection';
import {
  fetchPopularCollectors,
  followUser,
  isFollowing,
  PopularCollector,
  unfollowUser,
} from '@/services/follow';
import { fetchAllWatches } from '@/services/watches';
import { addToWishlist, removeFromWishlistByWatchId } from '@/services/wishlist';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { Watch, WatchCategory } from '@/types';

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


const CATEGORY_CHIPS = [
  'Popular',
  'Dive', 'Chronograph', 'Dress', 'GMT',
  'Field', 'Pilot', 'Racing', 'Moonphase', 'Worldtimer',
] as const;
type CategoryChip = (typeof CATEGORY_CHIPS)[number];

const REAL_CATEGORIES: WatchCategory[] = [
  'Dive', 'Chronograph', 'Dress', 'GMT',
  'Field', 'Pilot', 'Racing', 'Moonphase', 'Worldtimer',
];

const SCREEN_WIDTH = Dimensions.get('window').width;
const CARD_WIDTH = (SCREEN_WIDTH - spacing.lg * 2 - spacing.md) / 2;

type GridRow = { id: string; items: Watch[] };

export default function ExploreScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { items: wishlistItems } = useWishlist();
  const { items: collectionItems } = useCollection();

  const [watches, setWatches] = useState<Watch[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<CategoryChip | null>(null);
  const [newlyAddedOnly, setNewlyAddedOnly] = useState(false);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [showBrandSheet, setShowBrandSheet] = useState(false);
  const [showFilterSheet, setShowFilterSheet] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchAllWatches()
      .then((list) => {
        if (!cancelled) { setWatches(list); setLoading(false); }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const wishlistedIds = useMemo(
    () => new Set(wishlistItems.map((i) => i.watchId)),
    [wishlistItems],
  );
  const collectedIds = useMemo(
    () => new Set(collectionItems.map((i) => i.watchId)),
    [collectionItems],
  );

  const brandList = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const w of watches) {
      if (!seen.has(w.brand)) { seen.add(w.brand); result.push(w.brand); }
    }
    return result.sort();
  }, [watches]);

  const communityStats = useMemo(() => ({
    collectors: watches.reduce((sum, w) => sum + w.community.collectorsCount, 0),
    photos: watches.reduce((sum, w) => sum + w.community.photoCount, 0),
    reviews: watches.reduce((sum, w) => sum + w.community.reviewCount, 0),
  }), [watches]);

  const filtered = useMemo(() => {
    let result = watches;
    if (newlyAddedOnly) {
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      result = result.filter((w) => w.createdAt >= cutoff);
    }
    if (selectedBrand) result = result.filter((w) => w.brand === selectedBrand);
    if (selectedCategory && (REAL_CATEGORIES as string[]).includes(selectedCategory)) {
      const cat = selectedCategory as WatchCategory;
      result = result.filter((w) => w.categories?.includes(cat) ?? false);
    }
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
  }, [watches, selectedBrand, selectedCategory, search, newlyAddedOnly]);

  const gridData = useMemo<GridRow[]>(() => {
    const rows: GridRow[] = [];
    for (let i = 0; i < filtered.length; i += 2) {
      rows.push({ id: filtered[i].id, items: filtered.slice(i, i + 2) });
    }
    return rows;
  }, [filtered]);

  const hasActiveFilter = Boolean(
    selectedBrand ?? selectedCategory ?? search.trim() ?? (newlyAddedOnly || null),
  );

  function clearFilters() {
    setSearch('');
    setSelectedBrand(null);
    setSelectedCategory(null);
    setNewlyAddedOnly(false);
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
      setPendingIds((prev) => { const n = new Set(prev); n.delete(watch.id); return n; });
    }
  }

  async function toggleCollection(watch: Watch) {
    if (!user || pendingIds.has(watch.id)) return;
    setPendingIds((prev) => new Set([...prev, watch.id]));
    try {
      if (collectedIds.has(watch.id)) {
        await removeFromCollectionByWatchId(user.uid, watch.id);
      } else {
        await addToCollection(user.uid, watch.id);
      }
    } catch {
      Alert.alert('Error', 'Could not update collection.');
    } finally {
      setPendingIds((prev) => { const n = new Set(prev); n.delete(watch.id); return n; });
    }
  }

  // ── FlatList header: brand+category row + community card + section row ──────
  const listHeader = (
    <View style={styles.listHeader}>
      {/* Single merged row: All Brands chip → separator → category chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
      >
        {/* Brand selector — opens bottom sheet */}
        <Pressable
          onPress={() => setShowBrandSheet(true)}
          style={({ pressed }) => [
            styles.chip,
            styles.brandChip,
            selectedBrand != null && styles.chipActive,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            name="menu-outline"
            size={13}
            color={selectedBrand != null ? colors.textInverse : colors.textMuted}
          />
          <Text style={[styles.chipText, selectedBrand != null && styles.chipTextActive]}>
            {selectedBrand ?? 'All Brands'}
          </Text>
          <Ionicons
            name="chevron-down-outline"
            size={11}
            color={selectedBrand != null ? colors.textInverse : colors.textMuted}
          />
        </Pressable>

        <Pressable
          onPress={() => setNewlyAddedOnly((v) => !v)}
          style={({ pressed }) => [
            styles.chip,
            styles.brandChip,
            newlyAddedOnly && styles.chipActive,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            name="sparkles-outline"
            size={12}
            color={newlyAddedOnly ? colors.textInverse : colors.textMuted}
          />
          <Text style={[styles.chipText, newlyAddedOnly && styles.chipTextActive]}>
            Newly Added
          </Text>
        </Pressable>
      </ScrollView>

      {/* Collectors rail — popular signed-in users, ranked */}
      <CollectorsRail
        currentUid={user?.uid}
        onSeeAll={() => router.push('/home/discover')}
        onOpenProfile={(uid) => router.push(`/users/${uid}`)}
      />

      {/* Community info card */}
      <View style={styles.communityCard}>
        <View style={styles.communityLeft}>
          <View style={styles.communityIconWrap}>
            <Ionicons name="people" size={18} color={colors.gold} />
          </View>
          <Text style={styles.communityCardTitle} numberOfLines={2}>
            Explore the world's watches
          </Text>
        </View>
        <View style={styles.communityStatsRow}>
          <CommunityStat icon="people-outline" value={communityStats.collectors} label="Collectors" />
          <CommunityStat icon="camera-outline" value={communityStats.photos} label="Photos" />
          <CommunityStat icon="star-outline" value={communityStats.reviews} label="Reviews" />
        </View>
      </View>

      {/* Section label */}
      <View style={styles.sectionRow}>
        <Text style={styles.sectionLabel}>
          {newlyAddedOnly
            ? 'Newly Added · 24h'
            : (selectedBrand ?? selectedCategory ?? 'All Watches')}
          {filtered.length > 0 ? `  ·  ${filtered.length}` : ''}
        </Text>
        {hasActiveFilter && (
          <Pressable onPress={clearFilters} hitSlop={8}>
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        )}
      </View>
    </View>
  );

  return (
    <Screen padded={false}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <View style={styles.headerAccent} />
          <Text style={styles.headerTitle}>Explore</Text>
        </View>
        <Pressable
          onPress={() => router.push('/collection/add')}
          style={({ pressed }) => [styles.scanBtn, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Ionicons name="camera-outline" size={20} color={colors.goldMuted} />
        </Pressable>
      </View>

      {/* ── Search + filter ── */}
      <View style={styles.searchRow}>
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={16} color={colors.goldMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search brand, model, reference..."
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
        <Pressable
          onPress={() => setShowFilterSheet(true)}
          style={({ pressed }) => [
            styles.filterBtn,
            selectedCategory != null && styles.filterBtnActive,
            pressed && styles.pressed,
          ]}
          hitSlop={8}
        >
          <Ionicons
            name="options-outline"
            size={18}
            color={selectedCategory != null ? colors.gold : colors.textMuted}
          />
          {selectedCategory != null && <View style={styles.filterDot} />}
        </Pressable>
      </View>

      {/* ── Grid (header always rendered) ── */}
      <FlatList<GridRow>
        data={gridData}
        keyExtractor={(row) => row.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={listHeader}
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
          loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator color={colors.gold} size="large" />
            </View>
          ) : (
            <GridEmptyState hasFilter={hasActiveFilter} onClear={clearFilters} />
          )
        }
      />

      {/* ── Category filter sheet ── */}
      <Modal
        visible={showFilterSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowFilterSheet(false)}
      >
        <View style={sheetStyles.overlay}>
          <Pressable style={{ flex: 1 }} onPress={() => setShowFilterSheet(false)} />
          <View style={sheetStyles.sheet}>
            <View style={sheetStyles.handle} />
            <View style={sheetStyles.titleRow}>
              <Text style={sheetStyles.titleText}>Categories</Text>
              {selectedCategory != null && (
                <Pressable
                  onPress={() => { setSelectedCategory(null); setShowFilterSheet(false); }}
                  hitSlop={8}
                >
                  <Text style={sheetStyles.clearLink}>Clear</Text>
                </Pressable>
              )}
            </View>
            <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
              {CATEGORY_CHIPS.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <Pressable
                    key={cat}
                    style={({ pressed }) => [
                      sheetStyles.option,
                      active && sheetStyles.optionActive,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => {
                      setSelectedCategory(active ? null : cat);
                      setShowFilterSheet(false);
                    }}
                  >
                    <Text style={[sheetStyles.optionText, active && sheetStyles.optionTextActive]}>
                      {cat}
                    </Text>
                    {active && <Ionicons name="checkmark" size={16} color={colors.gold} />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ── Brand bottom sheet ── */}
      <Modal
        visible={showBrandSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowBrandSheet(false)}
      >
        <View style={sheetStyles.overlay}>
          {/* Backdrop — tap to dismiss */}
          <Pressable
            style={{ flex: 1 }}
            onPress={() => setShowBrandSheet(false)}
          />
          {/* Sheet panel */}
          <View style={sheetStyles.sheet}>
            <View style={sheetStyles.handle} />
            <Text style={sheetStyles.title}>Brands</Text>

            <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
              {/* All Brands */}
              <Pressable
                style={({ pressed }) => [
                  sheetStyles.option,
                  !selectedBrand && sheetStyles.optionActive,
                  pressed && styles.pressed,
                ]}
                onPress={() => { setSelectedBrand(null); setShowBrandSheet(false); }}
              >
                <Text style={[sheetStyles.optionText, !selectedBrand && sheetStyles.optionTextActive]}>
                  All Brands
                </Text>
                {!selectedBrand && (
                  <Ionicons name="checkmark" size={16} color={colors.gold} />
                )}
              </Pressable>

              {/* Brands from actual data */}
              {brandList.length === 0 ? (
                <Text style={sheetStyles.emptyText}>No brands in catalog yet.</Text>
              ) : (
                brandList.map((brand) => (
                  <Pressable
                    key={brand}
                    style={({ pressed }) => [
                      sheetStyles.option,
                      selectedBrand === brand && sheetStyles.optionActive,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => { setSelectedBrand(brand); setShowBrandSheet(false); }}
                  >
                    <Text style={[
                      sheetStyles.optionText,
                      selectedBrand === brand && sheetStyles.optionTextActive,
                    ]}>
                      {brand}
                    </Text>
                    {selectedBrand === brand && (
                      <Ionicons name="checkmark" size={16} color={colors.gold} />
                    )}
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

// ─── CommunityStat ───────────────────────────────────────────────────────────

function CommunityStat({
  icon,
  value,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  value: number;
  label: string;
}) {
  return (
    <View style={styles.communityStatItem}>
      <Ionicons name={icon} size={13} color={colors.gold} />
      <Text style={styles.communityStatNum}>{value.toLocaleString()}</Text>
      <Text style={styles.communityStatLbl}>{label}</Text>
    </View>
  );
}


// ─── CollectorsRail ──────────────────────────────────────────────────────────

function CollectorsRail({
  currentUid,
  onSeeAll,
  onOpenProfile,
}: {
  currentUid: string | undefined;
  onSeeAll: () => void;
  onOpenProfile: (uid: string) => void;
}) {
  const [collectors, setCollectors] = useState<PopularCollector[]>([]);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPopularCollectors(12, currentUid)
      .then(async (list) => {
        if (cancelled) return;
        setCollectors(list);
        if (currentUid) {
          const flags: Record<string, boolean> = {};
          await Promise.all(
            list.map(async (c) => {
              flags[c.uid] = await isFollowing(currentUid, c.uid);
            }),
          );
          if (!cancelled) setFollowingMap(flags);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [currentUid]);

  async function toggle(target: PopularCollector) {
    if (!currentUid || busyUid) return;
    setBusyUid(target.uid);
    try {
      if (followingMap[target.uid]) {
        await unfollowUser(currentUid, target.uid);
        setFollowingMap((prev) => ({ ...prev, [target.uid]: false }));
      } else {
        await followUser(currentUid, target);
        setFollowingMap((prev) => ({ ...prev, [target.uid]: true }));
      }
    } catch {
      Alert.alert('Error', 'Could not update follow.');
    } finally {
      setBusyUid(null);
    }
  }

  if (loading) {
    return (
      <View style={collectorStyles.rail}>
        <View style={collectorStyles.railHeader}>
          <Text style={collectorStyles.railTitle}>Explore Collectors</Text>
        </View>
        <View style={collectorStyles.railLoading}>
          <ActivityIndicator color={colors.gold} />
        </View>
      </View>
    );
  }

  if (collectors.length === 0) return null;

  return (
    <View style={collectorStyles.rail}>
      <View style={collectorStyles.railHeader}>
        <View style={collectorStyles.railTitleRow}>
          <Text style={collectorStyles.railTitle}>Explore Collectors</Text>
          <Text style={collectorStyles.railHint}>Popular this week</Text>
        </View>
        <Pressable onPress={onSeeAll} hitSlop={8}>
          <Text style={collectorStyles.railAction}>See all</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={collectorStyles.railScroll}
      >
        {collectors.map((c) => {
          const following = followingMap[c.uid];
          const busy = busyUid === c.uid;
          return (
            <Pressable
              key={c.uid}
              onPress={() => onOpenProfile(c.uid)}
              style={({ pressed }) => [collectorStyles.card, pressed && collectorStyles.pressed]}
            >
              <View style={collectorStyles.avatar}>
                <Text style={collectorStyles.avatarText}>{initials(c.displayName)}</Text>
              </View>
              <Text style={collectorStyles.name} numberOfLines={1}>
                {c.displayName}
              </Text>
              <Text style={collectorStyles.handle} numberOfLines={1}>
                @{c.username}
              </Text>
              <View style={collectorStyles.countPill}>
                <Ionicons name="people" size={10} color={colors.goldMuted} />
                <Text style={collectorStyles.countPillText}>
                  {formatCount(c.followersCount ?? 0)} followers
                </Text>
              </View>
              {currentUid ? (
                <Pressable
                  onPress={() => toggle(c)}
                  disabled={busy}
                  style={({ pressed }) => [
                    collectorStyles.followBtn,
                    following && collectorStyles.followingBtn,
                    pressed && collectorStyles.pressed,
                    busy && collectorStyles.disabled,
                  ]}
                >
                  {busy ? (
                    <ActivityIndicator
                      size="small"
                      color={following ? colors.textPrimary : colors.textInverse}
                    />
                  ) : (
                    <Text
                      style={[
                        collectorStyles.followText,
                        following && collectorStyles.followingText,
                      ]}
                    >
                      {following ? 'Following' : 'Follow'}
                    </Text>
                  )}
                </Pressable>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// ─── GridEmptyState ──────────────────────────────────────────────────────────

function GridEmptyState({ hasFilter, onClear }: { hasFilter: boolean; onClear: () => void }) {
  if (hasFilter) {
    return (
      <View style={styles.gridEmpty}>
        <Ionicons name="search-outline" size={32} color={colors.textMuted} />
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
      <Ionicons name="watch-outline" size={32} color={colors.border} />
      <Text style={styles.gridEmptyTitle}>No watches in catalog yet</Text>
      <Text style={styles.gridEmptyDesc}>
        Start adding watches to build the WristShelf catalog.
      </Text>
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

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
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  filterBtnActive: { borderColor: colors.gold, backgroundColor: colors.goldWash },
  filterDot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.gold,
  },

  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },
  gridRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },

  listHeader: { gap: spacing.md, paddingBottom: spacing.sm },
  chipsRow: { gap: spacing.sm, paddingHorizontal: spacing.xs },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  chipActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  chipText: { ...typography.caption, color: colors.textMuted },
  chipTextActive: { color: colors.textInverse, fontFamily: 'Montserrat_600SemiBold' },
  brandChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chipDivider: {
    width: 1,
    height: 26,
    backgroundColor: colors.border,
    marginHorizontal: spacing.xs,
    alignSelf: 'center',
  },

  communityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.goldWash,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    borderLeftWidth: 3,
    borderLeftColor: colors.gold,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    gap: spacing.md,
    ...shadows.sm,
  },
  communityLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  communityIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.goldSubtle,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  communityCardTitle: {
    flex: 1,
    ...typography.bodyStrong,
    color: colors.textPrimary,
    fontSize: 12,
  },
  communityStatsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    flexShrink: 0,
  },
  communityStatItem: {
    alignItems: 'center',
    gap: 2,
  },
  communityStatNum: {
    ...typography.bodyStrong,
    color: colors.gold,
    fontSize: 13,
  },
  communityStatLbl: {
    ...typography.micro,
    color: colors.textMuted,
    fontSize: 9,
    letterSpacing: 0,
  },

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

const collectorStyles = StyleSheet.create({
  rail: {
    marginTop: spacing.xs,
    gap: spacing.sm,
  },
  railHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
  },
  railTitleRow: { gap: 2 },
  railTitle: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    fontSize: 15,
  },
  railHint: {
    ...typography.micro,
    color: colors.goldMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  railAction: {
    ...typography.caption,
    color: colors.gold,
    fontFamily: 'Montserrat_600SemiBold',
  },
  railScroll: {
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  railLoading: {
    height: 168,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: 132,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    alignItems: 'center',
    gap: 4,
    position: 'relative',
    ...shadows.sm,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  avatarText: {
    fontFamily: 'Montserrat_700Bold',
    fontSize: 14,
    color: colors.gold,
    letterSpacing: 0.5,
  },
  name: {
    ...typography.caption,
    color: colors.textPrimary,
    fontFamily: 'Montserrat_600SemiBold',
    textAlign: 'center',
    width: '100%',
  },
  handle: {
    ...typography.micro,
    color: colors.textMuted,
    textAlign: 'center',
    width: '100%',
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.goldWash,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    marginTop: 4,
  },
  countPillText: {
    fontFamily: 'Montserrat_600SemiBold',
    fontSize: 10,
    color: colors.goldMuted,
    letterSpacing: 0.2,
  },
  followBtn: {
    marginTop: spacing.xs,
    height: 30,
    minWidth: 96,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followingBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  followText: {
    fontFamily: 'Montserrat_700Bold',
    fontSize: 11,
    color: colors.textInverse,
    letterSpacing: 0.4,
  },
  followingText: { color: colors.textPrimary },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.6 },
});

const sheetStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
    maxHeight: '70%',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderBottomWidth: 0,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  title: {
    ...typography.heading,
    color: colors.textPrimary,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  titleText: { ...typography.heading, color: colors.textPrimary },
  clearLink: { ...typography.caption, color: colors.gold },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  optionActive: { backgroundColor: colors.surfaceElevated },
  optionText: { ...typography.body, color: colors.textMuted },
  optionTextActive: { color: colors.textPrimary, fontWeight: '600' },
  emptyText: {
    ...typography.caption,
    color: colors.textMuted,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
});
