import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Dimensions, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, IconName } from '@/components/Icon';
import { ConfirmSheet, MessageSheet } from '@/components/ConfirmSheet';
import { EmptyState } from '@/components/EmptyState';
import { SkeletonGrid } from '@/components/Skeleton';
import { WatchCard } from '@/components/WatchCard';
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
          <Icon name="heart-outline" size={18} color={colors.textPrimary} />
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
            <Icon name="alert-circle-outline" size={18} color={colors.textMuted} />
            <Text style={styles.orphanedText}>Watch removed from catalog</Text>
            <Pressable
              onPress={() => user && removeWishlistItem(user.uid, item.id)}
              style={({ pressed }) => [styles.orphanedRemove, pressed && styles.pressed]}
              hitSlop={8}
            >
              <Icon name="trash-outline" size={18} color="#E5484D" />
            </Pressable>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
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
                    showPrice
                  />
                  {/* Options button */}
                  <Pressable
                    onPress={() => openItemMenu(item, watch)}
                    style={({ pressed }) => [styles.gridMenuButton, pressed && styles.pressed]}
                    hitSlop={8}
                  >
                    <Icon name="ellipsis-horizontal" size={16} color={colors.textPrimary} />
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
                showPrice
              />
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
                <Icon name="ellipsis-horizontal" size={18} color={colors.textMuted} />
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {orphaned.length > 0 && (
        <View style={styles.orphanedSection}>
          {orphaned.map((item) => (
            <View key={item.id} style={styles.orphanedRow}>
              <Icon name="alert-circle-outline" size={18} color={colors.textMuted} />
              <Text style={styles.orphanedText}>Watch removed from catalog</Text>
              <Pressable
                onPress={() => user && removeWishlistItem(user.uid, item.id)}
                style={({ pressed }) => [styles.orphanedRemove, pressed && styles.pressed]}
                hitSlop={8}
              >
                <Icon name="trash-outline" size={18} color="#E5484D" />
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
  icon: IconName;
  label: string;
  destructive?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [sheet.menuAction, pressed && styles.pressed]}
    >
      <Icon name={icon} size={20} color={destructive ? colors.danger : colors.textPrimary} />
      <Text style={[sheet.menuActionText, destructive && sheet.menuActionDestructive]}>
        {label}
      </Text>
      <Icon name="chevron-forward" size={16} color={colors.border} />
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
  list: { gap: spacing.sm },
  rowWrap: { position: 'relative' },
  grid: { gap: spacing.md },
  gridRow: { flexDirection: 'row', gap: spacing.md },
  gridCardWrap: { position: 'relative' },
  gridMenuButton: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridTargetPrice: {
    ...typography.micro,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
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
    backgroundColor: colors.overlay,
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
});
