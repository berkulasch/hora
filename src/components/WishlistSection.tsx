import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Dimensions, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Icon, IconName } from '@/components/Icon';
import { ConfirmSheet, MessageSheet } from '@/components/ConfirmSheet';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SkeletonGrid } from '@/components/Skeleton';
import { WatchCard } from '@/components/WatchCard';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { Sheet } from '@/components/ui/Sheet';
import { useAuth } from '@/hooks/useAuth';
import { useWishlist } from '@/hooks/useWishlist';
import { fetchWatchesByIds } from '@/services/watches';
import { removeWishlistItem } from '@/services/wishlist';
import { colors, radius, spacing, typography } from '@/theme';
import { CollectionDisplaySettings, Watch, WishlistItem } from '@/types';
import { formatUsd } from '@/utils/format';

const SCREEN_WIDTH = Dimensions.get('window').width;
const GRID_CARD_WIDTH = (SCREEN_WIDTH - spacing.lg * 2 - spacing.md) / 2;

type Entry = { item: WishlistItem; watch: Watch };

export function WishlistSection({ settings }: { settings: CollectionDisplaySettings }) {
  const router = useRouter();
  const { user } = useAuth();
  const { items, loading } = useWishlist();
  const [watches, setWatches] = useState<Record<string, Watch>>({});
  const [fetchedIds, setFetchedIds] = useState<Set<string>>(new Set());
  const [menuEntry, setMenuEntry] = useState<Entry | null>(null);
  const [removeEntry, setRemoveEntry] = useState<Entry | null>(null);
  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Keep the last opened entry so the sheet's content stays put while it
  // animates closed (menuEntry is already null by then).
  const [shownEntry, setShownEntry] = useState<Entry | null>(menuEntry);
  if (menuEntry != null && menuEntry !== shownEntry) setShownEntry(menuEntry);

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

  function openItemMenu(item: WishlistItem, watch: Watch) {
    setMenuEntry({ item, watch });
  }

  function closeItemMenu() {
    setMenuEntry(null);
  }

  function handleRemovePrompt() {
    if (!menuEntry) return;
    setRemoveEntry(menuEntry);
    closeItemMenu();
  }

  async function handleRemoveConfirm() {
    if (!user || !removeEntry) return;
    const { item } = removeEntry;
    setRemoveEntry(null);
    setRemovedIds((prev) => new Set(prev).add(item.id));
    try {
      await removeWishlistItem(user.uid, item.id);
    } catch (e) {
      setRemovedIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
      setErrorMessage(e instanceof Error ? e.message : 'Could not remove item.');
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
          onPress={() => user && removeWishlistItem(user.uid, item.id)}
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

      {/* Watch list */}
      {settings.defaultView === 'grid' ? (
        <View style={styles.grid}>
          {gridRows.map((row, rowIndex) => (
            <View key={row[0]?.item.id ?? rowIndex} style={styles.gridRow}>
              {row.map(({ item, watch }, colIndex) => (
                <FadeInView
                  key={item.id}
                  index={rowIndex * 2 + colIndex}
                  style={[styles.gridCardWrap, { width: GRID_CARD_WIDTH }]}
                >
                  <WatchCard
                    watch={watch}
                    cardWidth={GRID_CARD_WIDTH}
                    onPress={() => router.push(`/watch/${watch.id}`)}
                    showPrice
                  />
                  {/* Options button */}
                  <PressableScale
                    onPress={() => openItemMenu(item, watch)}
                    scaleTo={0.85}
                    style={styles.gridMenuButton}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Options for ${watch.brand} ${watch.model}`}
                  >
                    <Icon name="ellipsis-horizontal" size={16} color={colors.textPrimary} />
                  </PressableScale>
                  {/* Target price */}
                  {item.targetPriceUsd != null && <TargetPrice value={item.targetPriceUsd} />}
                </FadeInView>
              ))}
              {row.length === 1 && <View style={{ width: GRID_CARD_WIDTH }} />}
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.list}>
          {filtered.map(({ item, watch }, i) => (
            <FadeInView key={item.id} index={i}>
              <View style={styles.rowLine}>
                <View style={styles.rowCard}>
                  <WatchCard
                    watch={watch}
                    variant="row"
                    onPress={() => router.push(`/watch/${watch.id}`)}
                    showPrice
                  />
                </View>
                {/* Options button */}
                <PressableScale
                  onPress={() => openItemMenu(item, watch)}
                  scaleTo={0.88}
                  style={styles.menuButton}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Options for ${watch.brand} ${watch.model}`}
                >
                  <Icon name="ellipsis-horizontal" size={18} color={colors.goldLight} />
                </PressableScale>
              </View>
              {/* Target price */}
              {item.targetPriceUsd != null && (
                <TargetPrice value={item.targetPriceUsd} style={styles.rowTarget} />
              )}
            </FadeInView>
          ))}
        </View>
      )}

      {orphaned.length > 0 && <View style={styles.orphanedSection}>{orphanRows}</View>}

      {/* ── Item options sheet ── */}
      <Sheet
        visible={menuEntry != null}
        onClose={closeItemMenu}
        eyebrow={shownEntry?.watch.brand}
        title={shownEntry?.watch.model}
      >
        <MenuAction
          icon="trash-outline"
          label="Remove from Wishlist"
          destructive
          onPress={handleRemovePrompt}
        />
      </Sheet>

      {/* ── Remove confirmation ── */}
      <ConfirmSheet
        visible={removeEntry != null}
        title="Remove from wishlist?"
        message={
          removeEntry
            ? `Remove ${removeEntry.watch.brand} ${removeEntry.watch.model} from wishlist?`
            : undefined
        }
        confirmLabel="Remove"
        destructive
        onConfirm={handleRemoveConfirm}
        onCancel={() => setRemoveEntry(null)}
      />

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

function MenuAction({
  icon,
  label,
  destructive = false,
  onPress,
}: {
  icon: IconName;
  label: string;
  destructive?: boolean;
  onPress: () => void;
}) {
  const tint = destructive ? colors.danger : colors.goldLight;
  return (
    <PressableScale
      onPress={onPress}
      haptic={destructive ? 'warning' : 'tap'}
      scaleTo={0.98}
      accessibilityRole="button"
      style={[sheet.option, destructive && sheet.optionDestructive]}
    >
      <View style={[sheet.optionIcon, { borderColor: destructive ? colors.danger : colors.goldBorder }]}>
        <Icon name={icon} size={16} color={tint} />
      </View>
      <Text style={[sheet.optionLabel, destructive && sheet.optionLabelDestructive]}>{label}</Text>
      {destructive ? null : <Icon name="chevron-forward" size={16} color={colors.textMuted} />}
    </PressableScale>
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

  list: { gap: spacing.sm },
  rowLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowCard: { flex: 1 },
  rowTarget: { paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  grid: { gap: spacing.md },
  gridRow: { flexDirection: 'row', gap: spacing.md },
  gridCardWrap: { position: 'relative' },
  gridMenuButton: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.surfaceGlass,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineGold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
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

const sheet = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  optionDestructive: { backgroundColor: colors.dangerSubtle, borderColor: colors.dangerSubtle },
  optionIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLabel: { ...typography.bodyStrong, flex: 1, color: colors.textPrimary },
  optionLabelDestructive: { color: colors.danger },
});
