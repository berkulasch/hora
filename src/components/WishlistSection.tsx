import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Dimensions, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Icon } from '@/components/Icon';
import { MessageSheet } from '@/components/ConfirmSheet';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SkeletonGrid } from '@/components/Skeleton';
import { WatchCard } from '@/components/WatchCard';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { useAuth } from '@/hooks/useAuth';
import { useWishlist } from '@/hooks/useWishlist';
import { fetchWatchesByIds } from '@/services/watches';
import { removeWishlistItem } from '@/services/wishlist';
import { colors, radius, spacing, typography } from '@/theme';
import { Watch, WishlistItem } from '@/types';
import { formatUsd } from '@/utils/format';

const SCREEN_WIDTH = Dimensions.get('window').width;
const GRID_CARD_WIDTH = (SCREEN_WIDTH - spacing.lg * 2 - spacing.md) / 2;

type Entry = { item: WishlistItem; watch: Watch };

export function WishlistSection() {
  const router = useRouter();
  const { user } = useAuth();
  const { items, loading } = useWishlist();
  const [watches, setWatches] = useState<Record<string, Watch>>({});
  const [fetchedIds, setFetchedIds] = useState<Set<string>>(new Set());
  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  const visibleItems = useMemo(
    () => items.filter((i) => !removedIds.has(i.id)),
    [items, removedIds],
  );

  const resolved = useMemo(
    () =>
      visibleItems
        .map((item) => ({ item, watch: watches[item.watchId] }))
        .filter((e): e is Entry => Boolean(e.watch)),
    [visibleItems, watches],
  );

  const orphaned = useMemo(
    () => visibleItems.filter((i) => fetchedIds.has(i.watchId) && !watches[i.watchId]),
    [visibleItems, fetchedIds, watches],
  );

  const filtered = resolved;

  const gridRows = useMemo<Entry[][]>(() => {
    const rows: Entry[][] = [];
    for (let i = 0; i < filtered.length; i += 2) {
      rows.push(filtered.slice(i, i + 2));
    }
    return rows;
  }, [filtered]);

  // Same gesture as Explore: tap the filled heart to take a watch off the
  // wishlist. It disappears at once; if the delete fails it comes back.
  async function remove(item: WishlistItem) {
    if (!user) return;
    setRemovedIds((prev) => new Set(prev).add(item.id));
    try {
      await removeWishlistItem(user.uid, item.id);
    } catch (e) {
      setRemovedIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
      setErrorMessage(e instanceof Error ? e.message : 'Could not remove from wishlist.');
    }
  }

  const watchesLoading = visibleItems.length > 0 && resolved.length === 0 && orphaned.length === 0;

  if (loading || watchesLoading) {
    return (
      <View style={styles.wrap}>
        <SectionHeader />
        <SkeletonGrid count={4} />
      </View>
    );
  }

  if (visibleItems.length === 0) {
    return (
      <View style={styles.wrap}>
        <EmptyState
          icon="heart-outline"
          title="No wishlist yet"
          description="Browse Explore and tap Add to Wishlist on watches you want."
          action={
            <PrimaryButton
              label="Find watches"
              variant="secondary"
              onPress={() => router.push('/(tabs)/explore')}
              icon={<Icon name="compass-outline" size={18} color={colors.goldLight} />}
            />
          }
        />
      </View>
    );
  }

  const orphanRows = orphaned.map((item, i) => (
    <FadeInView key={item.id} index={i}>
      <View style={styles.orphanedRow}>
        <View style={styles.orphanedIcon}>
          <Icon name="alert-circle-outline" size={16} color={colors.textMuted} />
        </View>
        <Text style={styles.orphanedText}>Watch removed from catalog</Text>
        <PressableScale
          onPress={() => remove(item)}
          haptic="warning"
          scaleTo={0.88}
          style={styles.orphanedRemove}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Remove from wishlist"
        >
          <Icon name="trash-outline" size={16} color={colors.danger} />
        </PressableScale>
      </View>
    </FadeInView>
  ));

  if (resolved.length === 0 && orphaned.length > 0) {
    return (
      <View style={styles.wrap}>
        <SectionHeader />
        <View style={styles.orphanedSection}>{orphanRows}</View>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <SectionHeader count={resolved.length} />

      <View style={styles.grid}>
        {gridRows.map((row, rowIndex) => (
          <View key={row[0]?.item.id ?? rowIndex} style={styles.gridRow}>
            {row.map(({ item, watch }, colIndex) => (
              <FadeInView key={item.id} index={rowIndex * 2 + colIndex} style={{ width: GRID_CARD_WIDTH }}>
                <WatchCard
                  watch={watch}
                  cardWidth={GRID_CARD_WIDTH}
                  onPress={() => router.push(`/watch/${watch.id}`)}
                  wishlisted
                  onToggleWishlist={() => remove(item)}
                  showPrice
                />
                {item.targetPriceUsd != null && <TargetPrice value={item.targetPriceUsd} />}
              </FadeInView>
            ))}
            {row.length === 1 && <View style={{ width: GRID_CARD_WIDTH }} />}
          </View>
        ))}
      </View>

      {orphaned.length > 0 && <View style={styles.orphanedSection}>{orphanRows}</View>}

      {/* ── Error notice ── */}
      <MessageSheet
        visible={errorMessage != null}
        title="Something went wrong"
        message={errorMessage ?? undefined}
        onClose={() => setErrorMessage(null)}
      />
    </View>
  );
}

function SectionHeader({ count }: { count?: number }) {
  return (
    <FadeInView variant="fade" style={styles.header}>
      <View style={styles.headerText}>
        <Text style={styles.eyebrow}>The wishlist</Text>
        <Text style={styles.title}>Pieces in sight</Text>
      </View>
      {count != null ? (
        <View style={styles.countPill}>
          <Text style={styles.countText}>{count}</Text>
        </View>
      ) : null}
    </FadeInView>
  );
}

function TargetPrice({ value, style }: { value: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.target, style]}>
      <Icon name="pricetag-outline" size={11} color={colors.goldMuted} />
      <Text style={styles.targetLabel}>Target</Text>
      <Text style={styles.targetValue} numberOfLines={1}>
        {formatUsd(value)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.xs,
  },
  headerText: { flex: 1 },
  eyebrow: { ...typography.eyebrow, marginBottom: 2 },
  title: { ...typography.title, color: colors.textPrimary },
  countPill: {
    minWidth: 32,
    height: 26,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  countText: { ...typography.captionStrong, ...typography.number, color: colors.goldLight },

  grid: { gap: spacing.md },
  gridRow: { flexDirection: 'row', gap: spacing.md },
  target: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.xs },
  targetLabel: { ...typography.micro, fontSize: 10, color: colors.textMuted },
  targetValue: { ...typography.captionStrong, ...typography.number, color: colors.goldLight, flexShrink: 1 },

  orphanedSection: { gap: spacing.xs },
  orphanedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  orphanedIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orphanedText: { ...typography.caption, color: colors.textMuted, flex: 1 },
  orphanedRemove: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.dangerSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
