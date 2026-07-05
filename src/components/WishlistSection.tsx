import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyState } from '@/components/EmptyState';
import { SkeletonGrid } from '@/components/Skeleton';
import { WatchCard } from '@/components/WatchCard';
import { useAuth } from '@/hooks/useAuth';
import { useWishlist } from '@/hooks/useWishlist';
import { fetchWatchesByIds } from '@/services/watches';
import { removeWishlistItem, updateWishlistItem } from '@/services/wishlist';
import { colors, radius, spacing, typography } from '@/theme';
import { Watch, WishlistItem, WishlistPriority } from '@/types';
import { formatUsd } from '@/utils/format';

const PRIORITY_LABELS: Record<WishlistPriority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

const PRIORITY_COLORS: Record<WishlistPriority, string> = {
  high: '#E5484D',
  medium: colors.gold,
  low: colors.textMuted,
};

type FilterOption = 'all' | WishlistPriority;

const FILTERS: Array<{ key: FilterOption; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'high', label: 'High' },
  { key: 'medium', label: 'Medium' },
  { key: 'low', label: 'Low' },
];

export function WishlistSection() {
  const router = useRouter();
  const { user } = useAuth();
  const { items, loading } = useWishlist();
  const [watches, setWatches] = useState<Record<string, Watch>>({});
  const [fetchedIds, setFetchedIds] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<FilterOption>('all');

  useEffect(() => {
    const missing = items.map((i) => i.watchId).filter((id) => !fetchedIds.has(id));
    if (missing.length === 0) return;
    let cancelled = false;
    fetchWatchesByIds(missing).then((list) => {
      if (cancelled) return;
      setWatches((prev) => {
        const next = { ...prev };
        for (const w of list) next[w.id] = w;
        return next;
      });
      setFetchedIds((prev) => new Set([...prev, ...missing]));
    }).catch(() => {
      if (!cancelled) setFetchedIds((prev) => new Set([...prev, ...missing]));
    });
    return () => { cancelled = true; };
  }, [items, fetchedIds]);

  const resolved = useMemo(
    () =>
      items
        .map((item) => ({ item, watch: watches[item.watchId] }))
        .filter((e): e is { item: WishlistItem; watch: Watch } => Boolean(e.watch)),
    [items, watches],
  );

  const orphaned = useMemo(
    () => items.filter((i) => fetchedIds.has(i.watchId) && !watches[i.watchId]),
    [items, fetchedIds, watches],
  );

  const filtered = useMemo(
    () =>
      filter === 'all'
        ? resolved
        : resolved.filter((e) => e.item.priority === filter),
    [resolved, filter],
  );

  const total = useMemo(
    () => resolved.reduce((sum, e) => sum + e.watch.price.marketPriceUsd, 0),
    [resolved],
  );

  function handleItemMenu(item: WishlistItem, watch: Watch) {
    if (!user) return;
    Alert.alert(watch.model, undefined, [
      {
        text: 'Set priority: High',
        onPress: () => updateWishlistItem(user.uid, item.id, { priority: 'high' }),
      },
      {
        text: 'Set priority: Medium',
        onPress: () => updateWishlistItem(user.uid, item.id, { priority: 'medium' }),
      },
      {
        text: 'Set priority: Low',
        onPress: () => updateWishlistItem(user.uid, item.id, { priority: 'low' }),
      },
      {
        text: 'Remove from Wishlist',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Remove?', `Remove ${watch.brand} ${watch.model} from wishlist?`, [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Remove',
              style: 'destructive',
              onPress: () => removeWishlistItem(user.uid, item.id),
            },
          ]),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  const watchesLoading = items.length > 0 && resolved.length === 0 && orphaned.length === 0;

  if (loading || watchesLoading) {
    return (
      <View style={styles.wrap}>
        <Text style={styles.sectionTitle}>Wishlist</Text>
        <SkeletonGrid count={4} />
      </View>
    );
  }

  if (items.length === 0) {
    return (
      <View style={styles.wrap}>
        <Text style={styles.sectionTitle}>Wishlist</Text>
        <EmptyState
          title="No wishlist yet"
          description="Browse Explore and tap Add to Wishlist on watches you want."
        />
        <Pressable
          onPress={() => router.push('/(tabs)/explore')}
          style={({ pressed }) => [styles.cta, pressed && styles.pressed]}
        >
          <Ionicons name="heart-outline" size={18} color={colors.textPrimary} />
          <Text style={styles.ctaText}>Find watches</Text>
        </Pressable>
      </View>
    );
  }

  if (resolved.length === 0 && orphaned.length > 0) {
    return (
      <View style={styles.wrap}>
        <Text style={styles.sectionTitle}>Wishlist</Text>
        {orphaned.map((item) => (
          <View key={item.id} style={styles.orphanedRow}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.textMuted} />
            <Text style={styles.orphanedText}>Watch removed from catalog</Text>
            <Pressable
              onPress={() => user && removeWishlistItem(user.uid, item.id)}
              style={({ pressed }) => [styles.orphanedRemove, pressed && styles.pressed]}
              hitSlop={8}
            >
              <Ionicons name="trash-outline" size={18} color="#E5484D" />
            </Pressable>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      {/* Stats header */}
      <View style={styles.statsCard}>
        <View>
          <Text style={styles.statsLabel}>Total wishlist value</Text>
          <Text style={styles.statsValue}>{formatUsd(total)}</Text>
          <Text style={styles.statsCount}>{resolved.length} watches</Text>
        </View>
        <Ionicons name="heart" size={28} color={colors.gold} />
      </View>

      {/* Priority filter */}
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
            <Text
              style={[
                styles.filterLabel,
                filter === f.key && styles.filterLabelActive,
              ]}
            >
              {f.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Watch list */}
      <View style={styles.list}>
        {filtered.map(({ item, watch }) => (
          <View key={item.id} style={styles.rowWrap}>
            <WatchCard
              watch={watch}
              variant="row"
              onPress={() => router.push(`/watch/${watch.id}`)}
            />
            {/* Priority badge */}
            {item.priority && (
              <View
                style={[
                  styles.priorityBadge,
                  { backgroundColor: PRIORITY_COLORS[item.priority] + '22' },
                ]}
              >
                <View
                  style={[
                    styles.priorityDot,
                    { backgroundColor: PRIORITY_COLORS[item.priority] },
                  ]}
                />
                <Text
                  style={[
                    styles.priorityLabel,
                    { color: PRIORITY_COLORS[item.priority] },
                  ]}
                >
                  {PRIORITY_LABELS[item.priority]}
                </Text>
              </View>
            )}
            {/* Target price */}
            {item.targetPriceUsd != null && (
              <Text style={styles.targetPrice}>
                Target: {formatUsd(item.targetPriceUsd)}
              </Text>
            )}
            {/* Options button */}
            <Pressable
              onPress={() => handleItemMenu(item, watch)}
              style={({ pressed }) => [styles.menuButton, pressed && styles.pressed]}
              hitSlop={8}
            >
              <Ionicons name="ellipsis-horizontal" size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        ))}
      </View>

      {filtered.length === 0 && (
        <View style={styles.emptyFilter}>
          <Text style={styles.emptyFilterText}>No {filter} priority items</Text>
        </View>
      )}

      {orphaned.length > 0 && (
        <View style={styles.orphanedSection}>
          {orphaned.map((item) => (
            <View key={item.id} style={styles.orphanedRow}>
              <Ionicons name="alert-circle-outline" size={18} color={colors.textMuted} />
              <Text style={styles.orphanedText}>Watch removed from catalog</Text>
              <Pressable
                onPress={() => user && removeWishlistItem(user.uid, item.id)}
                style={({ pressed }) => [styles.orphanedRemove, pressed && styles.pressed]}
                hitSlop={8}
              >
                <Ionicons name="trash-outline" size={18} color="#E5484D" />
              </Pressable>
            </View>
          ))}
        </View>
      )}

      <Pressable
        onPress={() => router.push('/(tabs)/explore')}
        style={({ pressed }) => [styles.cta, pressed && styles.pressed]}
      >
        <Ionicons name="add" size={18} color={colors.textPrimary} />
        <Text style={styles.ctaText}>Add more watches</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  sectionTitle: {
    ...typography.micro,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    paddingHorizontal: spacing.xs,
  },
  statsCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  statsLabel: { ...typography.micro, color: colors.textMuted, textTransform: 'uppercase' },
  statsValue: { ...typography.title, color: colors.gold, marginTop: spacing.xs },
  statsCount: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  filterRow: { gap: spacing.sm, paddingHorizontal: spacing.xs },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.gold,
    borderColor: colors.gold,
  },
  filterLabel: { ...typography.caption, color: colors.textMuted },
  filterLabelActive: { color: colors.bg, fontWeight: '700' },
  list: { gap: spacing.sm },
  rowWrap: { position: 'relative' },
  priorityBadge: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.xl + spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  priorityDot: { width: 6, height: 6, borderRadius: 3 },
  priorityLabel: { ...typography.micro, fontWeight: '700' },
  targetPrice: {
    ...typography.micro,
    color: colors.textMuted,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
  },
  menuButton: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    alignSelf: 'center',
  },
  ctaText: { ...typography.bodyStrong, color: colors.textPrimary },
  emptyFilter: { alignItems: 'center', paddingVertical: spacing.xl },
  emptyFilterText: { ...typography.caption, color: colors.textMuted },
  orphanedSection: { gap: spacing.xs },
  orphanedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  orphanedText: { ...typography.caption, color: colors.textMuted, flex: 1 },
  orphanedRemove: { padding: spacing.xs },
  pressed: { opacity: 0.85 },
});
