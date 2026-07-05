import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Dimensions, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ConfirmSheet, MessageSheet } from '@/components/ConfirmSheet';
import { EmptyState } from '@/components/EmptyState';
import { SkeletonGrid } from '@/components/Skeleton';
import { WatchCard } from '@/components/WatchCard';
import { useAuth } from '@/hooks/useAuth';
import { useWishlist } from '@/hooks/useWishlist';
import { fetchWatchesByIds } from '@/services/watches';
import { removeWishlistItem, updateWishlistItem } from '@/services/wishlist';
import { colors, radius, spacing, typography } from '@/theme';
import { CollectionDisplaySettings, Watch, WishlistItem, WishlistPriority } from '@/types';
import { formatUsd } from '@/utils/format';

const SCREEN_WIDTH = Dimensions.get('window').width;
const GRID_CARD_WIDTH = (SCREEN_WIDTH - spacing.lg * 2 - spacing.md) / 2;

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

const PRIORITY_OPTIONS: Array<{ key: WishlistPriority; label: string }> = [
  { key: 'high', label: 'High' },
  { key: 'medium', label: 'Medium' },
  { key: 'low', label: 'Low' },
];

type Entry = { item: WishlistItem; watch: Watch };

export function WishlistSection({ settings }: { settings: CollectionDisplaySettings }) {
  const router = useRouter();
  const { user } = useAuth();
  const { items, loading } = useWishlist();
  const [watches, setWatches] = useState<Record<string, Watch>>({});
  const [fetchedIds, setFetchedIds] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<FilterOption>('all');
  const [menuEntry, setMenuEntry] = useState<Entry | null>(null);
  const [priorityEntry, setPriorityEntry] = useState<Entry | null>(null);
  const [removeEntry, setRemoveEntry] = useState<Entry | null>(null);
  const [priorityOverrides, setPriorityOverrides] = useState<Record<string, WishlistPriority | null>>({});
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
        .map((item) => ({
          item:
            item.id in priorityOverrides
              ? { ...item, priority: priorityOverrides[item.id] ?? undefined }
              : item,
          watch: watches[item.watchId],
        }))
        .filter((e): e is Entry => Boolean(e.watch)),
    [visibleItems, watches, priorityOverrides],
  );

  const orphaned = useMemo(
    () => visibleItems.filter((i) => fetchedIds.has(i.watchId) && !watches[i.watchId]),
    [visibleItems, fetchedIds, watches],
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

  function openPriorityPicker() {
    if (!menuEntry) return;
    setPriorityEntry(menuEntry);
    closeItemMenu();
  }

  function closePriorityPicker() {
    setPriorityEntry(null);
  }

  async function applyPriorityChange(item: WishlistItem, priority: WishlistPriority | null) {
    if (!user) return;
    setPriorityOverrides((prev) => ({ ...prev, [item.id]: priority }));
    try {
      await updateWishlistItem(user.uid, item.id, { priority });
    } catch (e) {
      setPriorityOverrides((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      setErrorMessage(e instanceof Error ? e.message : 'Could not update priority.');
    }
  }

  function handleSelectPriority(priority: WishlistPriority) {
    if (!priorityEntry) return;
    const { item } = priorityEntry;
    closePriorityPicker();
    applyPriorityChange(item, priority);
  }

  function handleClearPriority() {
    if (!menuEntry) return;
    const { item } = menuEntry;
    closeItemMenu();
    applyPriorityChange(item, null);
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
        <Text style={styles.sectionTitle}>Wishlist</Text>
        <SkeletonGrid count={4} />
      </View>
    );
  }

  if (visibleItems.length === 0) {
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
      {settings.defaultView === 'grid' ? (
        <View style={styles.grid}>
          {gridRows.map((row, rowIndex) => (
            <View key={row[0]?.item.id ?? rowIndex} style={styles.gridRow}>
              {row.map(({ item, watch }) => (
                <View key={item.id} style={[styles.gridCardWrap, { width: GRID_CARD_WIDTH }]}>
                  <WatchCard
                    watch={watch}
                    cardWidth={GRID_CARD_WIDTH}
                    onPress={() => router.push(`/watch/${watch.id}`)}
                    showPrice={settings.showPrices}
                  />
                  {/* Priority badge */}
                  {item.priority && (
                    <View
                      style={[
                        styles.gridPriorityBadge,
                        { backgroundColor: PRIORITY_COLORS[item.priority] + 'DD' },
                      ]}
                    >
                      <Text style={styles.gridPriorityLabel}>{PRIORITY_LABELS[item.priority]}</Text>
                    </View>
                  )}
                  {/* Options button */}
                  <Pressable
                    onPress={() => openItemMenu(item, watch)}
                    style={({ pressed }) => [styles.gridMenuButton, pressed && styles.pressed]}
                    hitSlop={8}
                  >
                    <Ionicons name="ellipsis-horizontal" size={16} color={colors.textPrimary} />
                  </Pressable>
                  {/* Target price */}
                  {item.targetPriceUsd != null && (
                    <Text style={styles.gridTargetPrice}>
                      Target: {formatUsd(item.targetPriceUsd)}
                    </Text>
                  )}
                </View>
              ))}
              {row.length === 1 && <View style={{ width: GRID_CARD_WIDTH }} />}
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.list}>
          {filtered.map(({ item, watch }) => (
            <View key={item.id} style={styles.rowWrap}>
              <WatchCard
                watch={watch}
                variant="row"
                onPress={() => router.push(`/watch/${watch.id}`)}
                showPrice={settings.showPrices}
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
                onPress={() => openItemMenu(item, watch)}
                style={({ pressed }) => [styles.menuButton, pressed && styles.pressed]}
                hitSlop={8}
              >
                <Ionicons name="ellipsis-horizontal" size={18} color={colors.textMuted} />
              </Pressable>
            </View>
          ))}
        </View>
      )}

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

      {/* ── Item options sheet ── */}
      <Modal
        visible={menuEntry != null}
        transparent
        animationType="slide"
        onRequestClose={closeItemMenu}
      >
        <View style={sheet.overlay}>
          <Pressable style={{ flex: 1 }} onPress={closeItemMenu} />
          <View style={sheet.panel}>
            <View style={sheet.handle} />
            {menuEntry && (
              <>
                <Text style={sheet.sheetTitle}>
                  {menuEntry.watch.brand} {menuEntry.watch.model}
                </Text>
                <MenuAction icon="flag-outline" label="Change Priority" onPress={openPriorityPicker} />
                {menuEntry.item.priority && (
                  <MenuAction
                    icon="flag-outline"
                    label="Clear Priority"
                    onPress={handleClearPriority}
                  />
                )}
                <MenuAction
                  icon="trash-outline"
                  label="Remove from Wishlist"
                  destructive
                  onPress={handleRemovePrompt}
                />
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* ── Priority picker sheet ── */}
      <Modal
        visible={priorityEntry != null}
        transparent
        animationType="slide"
        onRequestClose={closePriorityPicker}
      >
        <View style={sheet.overlay}>
          <Pressable style={{ flex: 1 }} onPress={closePriorityPicker} />
          <View style={sheet.panel}>
            <View style={sheet.handle} />
            <Text style={sheet.sheetTitle}>Change Priority</Text>
            {PRIORITY_OPTIONS.map((opt) => {
              const active = priorityEntry?.item.priority === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => handleSelectPriority(opt.key)}
                  style={({ pressed }) => [sheet.priorityRow, pressed && styles.pressed]}
                >
                  <View style={[sheet.priorityDot, { backgroundColor: PRIORITY_COLORS[opt.key] }]} />
                  <Text style={sheet.priorityRowText}>{opt.label}</Text>
                  {active && <Ionicons name="checkmark" size={18} color={colors.gold} />}
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>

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

function MenuAction({
  icon,
  label,
  destructive = false,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  destructive?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [sheet.menuAction, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={20} color={destructive ? colors.danger : colors.textPrimary} />
      <Text style={[sheet.menuActionText, destructive && sheet.menuActionDestructive]}>
        {label}
      </Text>
      <Ionicons name="chevron-forward" size={16} color={colors.border} />
    </Pressable>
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
  grid: { gap: spacing.md },
  gridRow: { flexDirection: 'row', gap: spacing.md },
  gridCardWrap: { position: 'relative' },
  gridPriorityBadge: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  gridPriorityLabel: { ...typography.micro, fontWeight: '700', color: colors.textPrimary },
  gridMenuButton: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(13,13,13,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridTargetPrice: {
    ...typography.micro,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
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

const sheet = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  panel: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
    paddingHorizontal: spacing.lg,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  sheetTitle: { ...typography.heading, color: colors.textPrimary, marginBottom: spacing.md },
  menuAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  menuActionText: { ...typography.body, color: colors.textPrimary, flex: 1 },
  menuActionDestructive: { color: colors.danger },
  priorityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  priorityRowText: { ...typography.body, color: colors.textPrimary, flex: 1 },
  priorityDot: { width: 10, height: 10, borderRadius: 5 },
});
