import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Dimensions,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { WatchCard } from '@/components/WatchCard';
import { WatchOrbit } from '@/components/WatchOrbit';
import { Screen } from '@/components/Screen';
import { SkeletonGrid } from '@/components/Skeleton';
import { WishlistSection } from '@/components/WishlistSection';
import { useAddWatchActions } from '@/hooks/useAddWatchActions';
import { useAuth } from '@/hooks/useAuth';
import { useCollection } from '@/hooks/useCollection';
import { useCollectionSettings } from '@/hooks/useCollectionSettings';
import { useOrbitWatches } from '@/hooks/useOrbitWatches';
import { useUserCollections } from '@/hooks/useUserCollections';
import { addWatchPhoto } from '@/services/collection';
import { fetchCommunityPhotosByIds } from '@/services/communityPhotos';
import { recordPortfolioSnapshot } from '@/services/portfolioSnapshots';
import { watchPhotoPath, uploadPhoto } from '@/services/storage';
import { getUserProfile } from '@/services/user';
import { fetchWatchesByIds } from '@/services/watches';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { CollectionItem, UserProfile, Watch } from '@/types';
import { formatUsd } from '@/utils/format';

type Tab = 'collection' | 'wishlist';
type ResolvedEntry = { item: CollectionItem; watch: Watch };
type GridRow = { id: string; entries: ResolvedEntry[] };

const ICON_MAP: Record<string, keyof typeof Ionicons.glyphMap> = {
  watch: 'watch-outline',
  star: 'star-outline',
  diamond: 'diamond-outline',
  ring: 'ellipse-outline',
  crown: 'trophy-outline',
};

export default function CollectionScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { showAddWatchActions } = useAddWatchActions();
  const { items, loading } = useCollection();
  const { items: userCollections } = useUserCollections();
  const { settings, updateSettings, loaded: settingsLoaded } = useCollectionSettings();

  const [watches, setWatches] = useState<Record<string, Watch>>({});
  const [fetchedIds, setFetchedIds] = useState<Set<string>>(new Set());
  const [selectedPhotoUrls, setSelectedPhotoUrls] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<Tab>('collection');
  const [activeGroup, setActiveGroup] = useState<string>('all');
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [, setUploadingItemId] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getUserProfile(user.uid).then((p) => {
      if (!cancelled && p) setProfile(p);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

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

  // Resolves each item's chosen Community Photo cover (stored as only an id)
  // into a displayable URL — one batched query for however many distinct
  // covers are on screen, shared with Watch Detail's hero via the same
  // resolveWatchCoverUri helper so the two screens can never disagree.
  useEffect(() => {
    const ids = Array.from(
      new Set(
        items
          .map((i) => i.selectedCommunityPhotoId)
          .filter((v): v is string => Boolean(v)),
      ),
    );
    const missing = ids.filter((photoId) => !(photoId in selectedPhotoUrls));
    if (missing.length === 0) return;
    let cancelled = false;
    fetchCommunityPhotosByIds(missing)
      .then((photos) => {
        if (cancelled) return;
        setSelectedPhotoUrls((prev) => {
          const next = { ...prev };
          for (const p of photos) next[p.id] = p.imageUrl;
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [items, selectedPhotoUrls]);

  const resolved = useMemo<ResolvedEntry[]>(
    () =>
      items
        .map((item) => ({ item, watch: watches[item.watchId] }))
        .filter((e): e is ResolvedEntry => Boolean(e.watch)),
    [items, watches],
  );

  const filteredResolved = useMemo<ResolvedEntry[]>(() => {
    if (activeGroup === 'all') return resolved;
    return resolved.filter((e) => e.item.collectionId === activeGroup);
  }, [resolved, activeGroup]);

  // If the active collection was deleted (e.g. via Manage Collections),
  // fall back to "All Watches" instead of showing a filter for a group that
  // no longer exists.
  useEffect(() => {
    if (activeGroup === 'all') return;
    if (!userCollections.some((c) => c.id === activeGroup)) {
      setActiveGroup('all');
    }
  }, [activeGroup, userCollections]);

  // Sums only watches with a genuinely valid price (msrp or marketPriceUsd
  // > 0) — a watch with no valuation yet contributes nothing to the sum
  // rather than turning the whole total into "—", and validCount lets the
  // header distinguish "nothing valued yet" from "some watches missing a
  // value" from "fully valued".
  const { total, validCount } = useMemo(() => {
    let sum = 0;
    let valid = 0;
    for (const e of resolved) {
      const value = e.watch.price.msrp && e.watch.price.msrp > 0 ? e.watch.price.msrp : e.watch.price.marketPriceUsd;
      if (value > 0) {
        sum += value;
        valid += 1;
      }
    }
    return { total: sum, validCount: valid };
  }, [resolved]);

  useEffect(() => {
    if (!user || resolved.length === 0 || total === 0) return;
    recordPortfolioSnapshot(user.uid, total, resolved.length).catch(() => {});
  }, [user?.uid, total, resolved.length]);

  const { filteredTotal, filteredValidCount } = useMemo(() => {
    let sum = 0;
    let valid = 0;
    for (const e of filteredResolved) {
      const value = e.watch.price.msrp && e.watch.price.msrp > 0 ? e.watch.price.msrp : e.watch.price.marketPriceUsd;
      if (value > 0) {
        sum += value;
        valid += 1;
      }
    }
    return { filteredTotal: sum, filteredValidCount: valid };
  }, [filteredResolved]);

  const gridData = useMemo<GridRow[]>(() => {
    const rows: GridRow[] = [];
    for (let i = 0; i < filteredResolved.length; i += 2) {
      rows.push({ id: filteredResolved[i].item.id, entries: filteredResolved.slice(i, i + 2) });
    }
    return rows;
  }, [filteredResolved]);

  const orbitItems = useMemo(() => filteredResolved.map((e) => e.item), [filteredResolved]);
  const { orbitWatches } = useOrbitWatches(orbitItems);
  const initials =
    (profile?.displayName || user?.email || 'W')
      .split(/\s|@|_/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'W';

  async function handleAddPhoto(localUri: string, itemId: string) {
    if (!user) return;
    setUploadingItemId(itemId);
    try {
      const photoId = `${Date.now()}`;
      const path = watchPhotoPath(user.uid, itemId, photoId);
      const downloadUrl = await uploadPhoto(localUri, path);
      await addWatchPhoto(user.uid, itemId, { id: photoId, uri: downloadUrl, addedAt: Date.now() });
    } catch (e) {
      Alert.alert('Upload failed', e instanceof Error ? e.message : 'Could not upload photo.');
    } finally {
      setUploadingItemId(null);
    }
  }

  const groups = [
    { id: 'all', name: 'All Watches', icon: 'grid-outline' as const, color: colors.gold },
    ...userCollections.map((c) => ({
      id: c.id,
      name: c.name,
      icon: (ICON_MAP[c.icon] ?? 'watch-outline') as keyof typeof Ionicons.glyphMap,
      color: c.color,
    })),
  ];

  return (
    <Screen padded={false}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <View style={styles.headerAccent} />
          <Text style={styles.headerTitle}>Collection</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setSettingsVisible(true)}
            style={({ pressed }) => [styles.headerBtn, pressed && styles.pressed]}
            hitSlop={8}
          >
            <Ionicons name="options-outline" size={20} color={colors.goldMuted} />
          </Pressable>
          <Pressable
            onPress={showAddWatchActions}
            style={({ pressed }) => [styles.headerBtn, styles.addBtn, pressed && styles.pressed]}
            hitSlop={8}
          >
            <Ionicons name="add" size={20} color={colors.textInverse} />
          </Pressable>
        </View>
      </View>

      {/* ── Tab bar ── */}
      <View style={styles.tabBar}>
        <Pressable
          onPress={() => setActiveTab('collection')}
          style={[styles.tab, activeTab === 'collection' && styles.tabActive]}
        >
          <Text style={[styles.tabText, activeTab === 'collection' && styles.tabTextActive]}>
            My Collection
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setActiveTab('wishlist')}
          style={[styles.tab, activeTab === 'wishlist' && styles.tabActive]}
        >
          <Text style={[styles.tabText, activeTab === 'wishlist' && styles.tabTextActive]}>
            Wishlist
          </Text>
        </Pressable>
      </View>

      {activeTab === 'wishlist' ? (
        <ScrollView contentContainerStyle={styles.wishlistContent}>
          <WishlistSection settings={settings} />
        </ScrollView>
      ) : settings.defaultView === 'orbital' ? (
        <ScrollView contentContainerStyle={styles.list}>
          <CollectionHeader
            resolved={resolved}
            filteredCount={filteredResolved.length}
            total={total}
            validCount={validCount}
            filteredTotal={filteredTotal}
            filteredValidCount={filteredValidCount}
            groups={groups}
            activeGroup={activeGroup}
            onGroupChange={setActiveGroup}
            onManage={() => router.push('/collections/manage')}
            onOpenAnalytics={() => router.push('/collections/analytics' as never)}
            settings={settings}
            settingsLoaded={settingsLoaded}
          />
          {filteredResolved.length === 0 ? (
            loading ? (
              <View style={styles.skeletonWrap}><SkeletonGrid count={4} /></View>
            ) : (
              <EmptyCollection
                onExplore={() => router.push('/(tabs)/explore')}
                onScan={() => router.push('/collection/add')}
              />
            )
          ) : (
            <WatchOrbit
              watches={orbitWatches}
              avatarUri={profile?.photoURL}
              initials={initials}
              width={SCREEN_WIDTH}
              onPressWatch={(watchId) =>
                router.push({ pathname: '/watch/[id]', params: { id: watchId } })
              }
            />
          )}
        </ScrollView>
      ) : settings.defaultView === 'list' ? (
        <FlatList<ResolvedEntry>
          data={filteredResolved}
          keyExtractor={(entry) => entry.item.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <CollectionHeader
              resolved={resolved}
              filteredCount={filteredResolved.length}
              total={total}
              validCount={validCount}
              filteredTotal={filteredTotal}
              filteredValidCount={filteredValidCount}
              groups={groups}
              activeGroup={activeGroup}
              onGroupChange={setActiveGroup}
              onManage={() => router.push('/collections/manage')}
              onOpenAnalytics={() => router.push('/collections/analytics' as never)}
              settings={settings}
              settingsLoaded={settingsLoaded}
            />
          }
          renderItem={({ item: entry }) => (
            <WatchCard
              watch={entry.watch}
              variant="row"
              onPress={() => {
                router.push({ pathname: '/watch/[id]', params: { id: String(entry.watch.id) } });
              }}
              userPhotos={entry.item.photos}
              coverPhotoId={entry.item.coverPhotoId}
              selectedCommunityPhotoUrl={
                entry.item.selectedCommunityPhotoId
                  ? selectedPhotoUrls[entry.item.selectedCommunityPhotoId]
                  : undefined
              }
              showPrice={settings.showPrices}
            />
          )}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          ListEmptyComponent={
            loading ? (
              <View style={styles.skeletonWrap}><SkeletonGrid count={4} /></View>
            ) : (
              <EmptyCollection
                onExplore={() => router.push('/(tabs)/explore')}
                onScan={() => router.push('/collection/add')}
              />
            )
          }
        />
      ) : (
        <FlatList<GridRow>
          data={gridData}
          keyExtractor={(row) => row.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <CollectionHeader
              resolved={resolved}
              filteredCount={filteredResolved.length}
              total={total}
              validCount={validCount}
              filteredTotal={filteredTotal}
              filteredValidCount={filteredValidCount}
              groups={groups}
              activeGroup={activeGroup}
              onGroupChange={setActiveGroup}
              onManage={() => router.push('/collections/manage')}
              onOpenAnalytics={() => router.push('/collections/analytics' as never)}
              settings={settings}
              settingsLoaded={settingsLoaded}
            />
          }
          renderItem={({ item: row }) => (
            <View style={styles.gridRow}>
              {row.entries.map((entry) => (
                <WatchCard
                  key={entry.item.id}
                  watch={entry.watch}
                  cardWidth={CARD_WIDTH}
                  onPress={() => {
                    router.push({ pathname: '/watch/[id]', params: { id: String(entry.watch.id) } });
                  }}
                  userPhotos={entry.item.photos}
                  coverPhotoId={entry.item.coverPhotoId}
                  selectedCommunityPhotoUrl={
                    entry.item.selectedCommunityPhotoId
                      ? selectedPhotoUrls[entry.item.selectedCommunityPhotoId]
                      : undefined
                  }
                  showPrice={settings.showPrices}
                />
              ))}
              {row.entries.length === 1 && <View style={{ width: CARD_WIDTH }} />}
            </View>
          )}
          ListEmptyComponent={
            loading ? (
              <View style={styles.skeletonWrap}><SkeletonGrid count={4} /></View>
            ) : (
              <EmptyCollection
                onExplore={() => router.push('/(tabs)/explore')}
                onScan={() => router.push('/collection/add')}
              />
            )
          }
        />
      )}

      {/* ── Display settings modal ── */}
      <DisplaySettingsModal
        visible={settingsVisible}
        settings={settings}
        onUpdate={updateSettings}
        onClose={() => setSettingsVisible(false)}
      />
    </Screen>
  );
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function CollectionHeader({
  resolved,
  filteredCount,
  total,
  validCount,
  filteredTotal,
  filteredValidCount,
  groups,
  activeGroup,
  onGroupChange,
  onManage,
  onOpenAnalytics,
  settings,
  settingsLoaded,
}: {
  resolved: ResolvedEntry[];
  filteredCount: number;
  total: number;
  validCount: number;
  filteredTotal: number;
  filteredValidCount: number;
  groups: Array<{ id: string; name: string; icon: keyof typeof Ionicons.glyphMap; color: string }>;
  activeGroup: string;
  onGroupChange: (id: string) => void;
  onManage: () => void;
  onOpenAnalytics: () => void;
  settings: ReturnType<typeof useCollectionSettings>['settings'];
  settingsLoaded: boolean;
}) {
  if (!settingsLoaded) return null;

  const isAll = activeGroup === 'all';
  const displayValue = isAll ? total : filteredTotal;
  const displayValidCount = isAll ? validCount : filteredValidCount;
  const displayCount = isAll ? resolved.length : filteredCount;
  const missingCount = displayCount - displayValidCount;

  return (
    <View style={styles.listHeader}>
      {/* Stats card */}
      {!settings.minimalMode && settings.showValue && resolved.length > 0 && (
        <View style={styles.statsCard}>
          <View>
            <Text style={styles.statsLabel}>
              {isAll ? 'Est. Collection Value' : `${groups.find((g) => g.id === activeGroup)?.name ?? 'Collection'} Value`}
            </Text>
            <Text style={styles.statsValue}>
              {displayValidCount > 0 ? formatUsd(displayValue) : '—'}
            </Text>
            <Text style={styles.statsCount}>
              {displayCount} {displayCount === 1 ? 'watch' : 'watches'}
              {displayValidCount > 0 && missingCount > 0
                ? ` · ${missingCount} missing valuation`
                : ''}
            </Text>
          </View>
          <Pressable
            onPress={onOpenAnalytics}
            style={({ pressed }) => [styles.statsRight, pressed && styles.pressed]}
            hitSlop={8}
          >
            <Ionicons name="bar-chart" size={24} color={colors.goldMuted} />
          </Pressable>
        </View>
      )}

      {/* Manage Collections button */}
      {!settings.minimalMode && (
        <Pressable
          onPress={onManage}
          style={({ pressed }) => [styles.manageBtn, pressed && styles.pressed]}
        >
          <Ionicons name="folder-outline" size={16} color={colors.gold} />
          <Text style={styles.manageBtnText}>Manage Collections</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.textMuted} style={styles.chevron} />
        </Pressable>
      )}

      {/* Collection group chips */}
      {!settings.minimalMode && settings.showGroups && groups.length > 1 && (
        <View style={styles.groupSection}>
          <View style={styles.groupHeader}>
            <Text style={styles.groupLabel}>My Collections</Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.groupChips}
          >
            {groups.map((g) => (
              <Pressable
                key={g.id}
                onPress={() => onGroupChange(g.id)}
                style={({ pressed }) => [
                  styles.groupChip,
                  activeGroup === g.id && styles.groupChipActive,
                  activeGroup === g.id && { borderColor: g.color },
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name={g.icon}
                  size={14}
                  color={activeGroup === g.id ? g.color : colors.textMuted}
                />
                <Text
                  style={[
                    styles.groupChipText,
                    activeGroup === g.id && { color: g.color },
                  ]}
                >
                  {g.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Section label */}
      <View style={styles.sectionRow}>
        <Text style={styles.sectionLabel}>
          {activeGroup === 'all' ? 'All Watches' : groups.find((g) => g.id === activeGroup)?.name ?? 'Watches'}
          {filteredCount > 0 ? ` · ${filteredCount}` : ''}
        </Text>
      </View>
    </View>
  );
}

function EmptyCollection({
  onExplore,
  onScan,
}: {
  onExplore: () => void;
  onScan: () => void;
}) {
  return (
    <View style={styles.empty}>
      <Ionicons name="watch-outline" size={48} color={colors.textMuted} />
      <Text style={styles.emptyTitle}>Your shelf is empty</Text>
      <Text style={styles.emptyDesc}>
        Scan a photo of your watch to identify it, or browse the catalog to add manually.
      </Text>
      <Pressable
        onPress={onScan}
        style={({ pressed }) => [styles.emptyCta, pressed && styles.pressed]}
      >
        <Ionicons name="camera-outline" size={18} color={colors.textInverse} />
        <Text style={styles.emptyCtaText}>Scan with photo</Text>
      </Pressable>
      <Pressable
        onPress={onExplore}
        style={({ pressed }) => [styles.emptyCtaSecondary, pressed && styles.pressed]}
      >
        <Ionicons name="compass" size={18} color={colors.goldMuted} />
        <Text style={styles.emptyCtaSecondaryText}>Browse catalog</Text>
      </Pressable>
    </View>
  );
}

type SettingsProps = {
  visible: boolean;
  settings: ReturnType<typeof useCollectionSettings>['settings'];
  onUpdate: (patch: Partial<ReturnType<typeof useCollectionSettings>['settings']>) => void;
  onClose: () => void;
};

function DisplaySettingsModal({ visible, settings, onUpdate, onClose }: SettingsProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={styles.modalOverlay} onPress={onClose} />
      <View style={styles.modalSheet}>
        <View style={styles.modalHandle} />
        <Text style={styles.modalTitle}>Display Settings</Text>

        <SettingToggle
          label="Show collection value"
          value={settings.showValue}
          onChange={(v) => onUpdate({ showValue: v })}
        />
        <SettingToggle
          label="Show watch prices"
          value={settings.showPrices}
          onChange={(v) => onUpdate({ showPrices: v })}
        />
        <SettingToggle
          label="Show collection groups"
          value={settings.showGroups}
          onChange={(v) => onUpdate({ showGroups: v })}
        />
        <SettingToggle
          label="Minimal mode"
          sub="Focus only on watches"
          value={settings.minimalMode}
          onChange={(v) => onUpdate({ minimalMode: v })}
        />

        <View style={styles.settingRow}>
          <View style={styles.settingText}>
            <Text style={styles.settingLabel}>View mode</Text>
          </View>
          <View style={styles.viewModeToggle}>
            <Pressable
              onPress={() => onUpdate({ defaultView: 'grid' })}
              style={({ pressed }) => [
                styles.viewModeBtn,
                settings.defaultView === 'grid' && styles.viewModeBtnActive,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="grid-outline"
                size={15}
                color={settings.defaultView === 'grid' ? colors.textInverse : colors.textMuted}
              />
              <Text
                style={[
                  styles.viewModeText,
                  settings.defaultView === 'grid' && styles.viewModeTextActive,
                ]}
              >
                Grid
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onUpdate({ defaultView: 'list' })}
              style={({ pressed }) => [
                styles.viewModeBtn,
                settings.defaultView === 'list' && styles.viewModeBtnActive,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="list-outline"
                size={15}
                color={settings.defaultView === 'list' ? colors.textInverse : colors.textMuted}
              />
              <Text
                style={[
                  styles.viewModeText,
                  settings.defaultView === 'list' && styles.viewModeTextActive,
                ]}
              >
                List
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onUpdate({ defaultView: 'orbital' })}
              style={({ pressed }) => [
                styles.viewModeBtn,
                settings.defaultView === 'orbital' && styles.viewModeBtnActive,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="planet-outline"
                size={15}
                color={settings.defaultView === 'orbital' ? colors.textInverse : colors.textMuted}
              />
              <Text
                style={[
                  styles.viewModeText,
                  settings.defaultView === 'orbital' && styles.viewModeTextActive,
                ]}
              >
                Orbital
              </Text>
            </Pressable>
          </View>
        </View>

        <Pressable
          onPress={onClose}
          style={({ pressed }) => [styles.modalClose, pressed && styles.pressed]}
        >
          <Text style={styles.modalCloseText}>Done</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

function SettingToggle({
  label,
  sub,
  value,
  onChange,
}: {
  label: string;
  sub?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.settingRow}>
      <View style={styles.settingText}>
        <Text style={styles.settingLabel}>{label}</Text>
        {sub && <Text style={styles.settingSub}>{sub}</Text>}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.border, true: colors.gold }}
        thumbColor={colors.textPrimary}
      />
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const SCREEN_WIDTH = Dimensions.get('window').width;
const CARD_WIDTH = (SCREEN_WIDTH - spacing.lg * 2 - spacing.md) / 2;

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.sm,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  headerAccent: {
    width: 3,
    height: 24,
    borderRadius: 2,
    backgroundColor: colors.gold,
  },
  headerTitle: { ...typography.title, color: colors.textPrimary },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  addBtn: { backgroundColor: colors.gold, borderColor: colors.gold, ...shadows.gold },
  tabBar: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: 4,
    marginBottom: spacing.md,
  },
  tab: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: colors.gold },
  tabText: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
  tabTextActive: { color: colors.textInverse, fontFamily: 'Montserrat_700Bold' },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },
  gridRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  skeletonWrap: { paddingTop: spacing.md },
  wishlistContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
    paddingTop: spacing.sm,
  },

  // List header
  listHeader: { gap: spacing.md, paddingBottom: spacing.md },
  statsCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.goldWash,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    borderLeftWidth: 3,
    borderLeftColor: colors.gold,
    padding: spacing.lg,
    ...shadows.sm,
  },
  statsLabel: { ...typography.micro, color: colors.goldMuted, textTransform: 'uppercase' },
  statsValue: { ...typography.display, color: colors.gold, fontSize: 26, marginTop: spacing.xs },
  statsCount: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  statsRight: { opacity: 0.5 },
  manageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  manageBtnText: { ...typography.caption, color: colors.gold, flex: 1 },
  chevron: { marginLeft: 'auto' },

  // Group chips
  groupSection: { gap: spacing.sm },
  groupHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  groupLabel: {
    ...typography.micro,
    color: colors.goldMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  groupChips: { gap: spacing.sm, paddingRight: spacing.lg },
  groupChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  groupChipActive: { backgroundColor: colors.surface },
  groupChipText: { ...typography.caption, color: colors.textMuted },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: {
    ...typography.micro,
    color: colors.goldMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },

  // Empty
  empty: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.xxxl, paddingHorizontal: spacing.xl },
  emptyTitle: { ...typography.heading, color: colors.textPrimary },
  emptyDesc: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  emptyCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.gold,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    marginTop: spacing.sm,
  },
  emptyCtaText: { ...typography.bodyStrong, color: colors.textInverse },
  emptyCtaSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    marginTop: spacing.sm,
  },
  emptyCtaSecondaryText: { ...typography.bodyStrong, color: colors.goldMuted },

  // Settings modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.sm,
  },
  modalTitle: { ...typography.heading, color: colors.textPrimary, marginBottom: spacing.sm },
  modalDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs },
  modalClose: {
    backgroundColor: colors.gold,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  modalCloseText: { ...typography.bodyStrong, color: colors.textInverse },

  // Setting row
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  settingText: { flex: 1, gap: 2 },
  settingLabel: { ...typography.body, color: colors.textPrimary },
  settingSub: { ...typography.micro, color: colors.textMuted },

  // View mode toggle
  viewModeToggle: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 2,
  },
  viewModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  viewModeBtnActive: { backgroundColor: colors.gold },
  viewModeText: { ...typography.caption, color: colors.textMuted },
  viewModeTextActive: { color: colors.textInverse, fontWeight: '700' },

  pressed: { opacity: 0.75 },
});
