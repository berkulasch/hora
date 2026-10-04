import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Dimensions, FlatList, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SkeletonGrid } from '@/components/Skeleton';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Chip } from '@/components/ui/Chip';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Sheet } from '@/components/ui/Sheet';
import { WatchCard } from '@/components/WatchCard';
import { WatchOrbit } from '@/components/WatchOrbit';
import { WishlistSection } from '@/components/WishlistSection';
import { useAddWatchActions } from '@/hooks/useAddWatchActions';
import { useAuth } from '@/hooks/useAuth';
import { useCollection } from '@/hooks/useCollection';
import { useCollectionSettings } from '@/hooks/useCollectionSettings';
import { useOrbitWatches } from '@/hooks/useOrbitWatches';
import { useUserCollections } from '@/hooks/useUserCollections';
import { fetchCommunityPhotosByIds } from '@/services/communityPhotos';
import { getUserProfile } from '@/services/user';
import { fetchWatchesByIds } from '@/services/watches';
import { haptics } from '@/lib/haptics';
import { colors, fonts, gradients, radius, spacing, typography } from '@/theme';
import { CollectionItem, UserProfile, Watch } from '@/types';
import { formatUsd } from '@/utils/format';

type Tab = 'collection' | 'wishlist';
type ResolvedEntry = { item: CollectionItem; watch: Watch };
type GridRow = { id: string; entries: ResolvedEntry[] };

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
  const [selectedGroup, setActiveGroup] = useState<string>('all');
  const [settingsVisible, setSettingsVisible] = useState(false);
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

  // If the selected collection was deleted (e.g. via Manage Collections),
  // fall back to "All Watches" — derived during render, no reset effect.
  const activeGroup =
    selectedGroup === 'all' || userCollections.some((c) => c.id === selectedGroup)
      ? selectedGroup
      : 'all';

  const filteredResolved = useMemo<ResolvedEntry[]>(() => {
    if (activeGroup === 'all') return resolved;
    return resolved.filter((e) => e.item.collectionId === activeGroup);
  }, [resolved, activeGroup]);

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

  const groups = [
    { id: 'all', name: 'All Watches', color: colors.gold },
    ...userCollections.map((c) => ({ id: c.id, name: c.name, color: c.color })),
  ];

  // Headline numbers for the shelf hero — over the whole shelf, not the
  // active group, so switching groups never makes the collection look smaller.
  const shelfValue = resolved.reduce((sum, e) => {
    const v = e.watch.price.msrp ?? e.watch.price.marketPriceUsd;
    return sum + (v && v > 0 ? v : 0);
  }, 0);
  const brandCount = new Set(resolved.map((e) => e.watch.brand)).size;

  const header = (
    <CollectionHeader
      shelfValue={shelfValue}
      watchCount={resolved.length}
      brandCount={brandCount}
      filteredCount={filteredResolved.length}
      groups={groups}
      activeGroup={activeGroup}
      onGroupChange={setActiveGroup}
      onManage={() => router.push('/collections/manage')}
      settings={settings}
      settingsLoaded={settingsLoaded}
    />
  );

  const empty = loading ? (
    <View style={styles.skeletonWrap}>
      <SkeletonGrid count={4} />
    </View>
  ) : (
    <EmptyState
      icon="watch-outline"
      title="Your shelf is empty"
      description="Every watch on WristShelf is one someone actually owns. Take the first picture."
      action={
        <View style={{ gap: spacing.sm }}>
          <PrimaryButton
            label="Scan with photo"
            icon={<Icon name="camera-outline" size={18} color={colors.textInverse} />}
            onPress={() => router.push('/collection/add')}
          />
          <PrimaryButton label="Explore watches" variant="secondary" onPress={() => router.push('/(tabs)/explore')} />
        </View>
      }
    />
  );

  const openWatch = (id: string) => router.push({ pathname: '/watch/[id]', params: { id } });
  const coverUrl = (entry: ResolvedEntry) =>
    entry.item.selectedCommunityPhotoId ? selectedPhotoUrls[entry.item.selectedCommunityPhotoId] : undefined;

  return (
    <Screen padded={false}>
      <ScreenHeader
        eyebrow={profile?.displayName ? `${profile.displayName.split(' ')[0]}’s` : 'Your'}
        title="Shelf"
        actions={[
          // Display settings apply to My Shelf only — the Wishlist is a
          // simpler list without groups or view modes.
          ...(activeTab === 'collection'
            ? ([
                {
                  icon: 'options-outline' as const,
                  onPress: () => setSettingsVisible(true),
                  accessibilityLabel: 'Display settings',
                },
              ] as const)
            : []),
          { icon: 'add', onPress: showAddWatchActions, variant: 'primary', accessibilityLabel: 'Add watch' },
        ]}
      />

      <SegmentedControl
        options={TAB_OPTIONS}
        value={activeTab}
        onChange={setActiveTab}
        style={styles.tabs}
      />

      {/* Keyed so switching tab / view mode cross-fades the content. */}
      <Animated.View
        key={`${activeTab}-${settings.defaultView}`}
        entering={FadeIn.duration(320)}
        style={{ flex: 1 }}
      >
        {activeTab === 'wishlist' ? (
          <ScrollView contentContainerStyle={styles.wishlistContent} showsVerticalScrollIndicator={false}>
            <WishlistSection settings={settings} />
          </ScrollView>
        ) : settings.defaultView === 'orbital' ? (
          <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
            {header}
            {filteredResolved.length === 0 ? (
              empty
            ) : (
              <WatchOrbit
                watches={orbitWatches}
                avatarUri={profile?.photoURL}
                initials={initials}
                width={SCREEN_WIDTH}
                onPressWatch={openWatch}
              />
            )}
          </ScrollView>
        ) : settings.defaultView === 'list' ? (
          <FlatList<ResolvedEntry>
            data={filteredResolved}
            keyExtractor={(entry) => entry.item.id}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={header}
            renderItem={({ item: entry, index }) => (
              <FadeInView index={index}>
                <WatchCard
                  watch={entry.watch}
                  variant="row"
                  onPress={() => openWatch(String(entry.watch.id))}
                  userPhotos={entry.item.photos}
                  coverPhotoId={entry.item.coverPhotoId}
                  selectedCommunityPhotoUrl={coverUrl(entry)}
                  showPrice
                />
              </FadeInView>
            )}
            ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
            ListEmptyComponent={empty}
          />
        ) : (
          <FlatList<GridRow>
            data={gridData}
            keyExtractor={(row) => row.id}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={header}
            renderItem={({ item: row, index }) => (
              <FadeInView index={index} style={styles.gridRow}>
                {row.entries.map((entry) => (
                  <WatchCard
                    key={entry.item.id}
                    watch={entry.watch}
                    cardWidth={CARD_WIDTH}
                    onPress={() => openWatch(String(entry.watch.id))}
                    userPhotos={entry.item.photos}
                    coverPhotoId={entry.item.coverPhotoId}
                    selectedCommunityPhotoUrl={coverUrl(entry)}
                    showPrice
                  />
                ))}
                {row.entries.length === 1 && <View style={{ width: CARD_WIDTH }} />}
              </FadeInView>
            )}
            ListEmptyComponent={empty}
          />
        )}
      </Animated.View>

      <DisplaySettingsSheet
        visible={settingsVisible}
        settings={settings}
        onUpdate={updateSettings}
        onClose={() => setSettingsVisible(false)}
      />
    </Screen>
  );
}

const TAB_OPTIONS = [
  { value: 'collection', label: 'My Shelf' },
  { value: 'wishlist', label: 'Wishlist' },
] as const;

const VIEW_OPTIONS = [
  { value: 'grid', label: 'Grid' },
  { value: 'list', label: 'List' },
  { value: 'orbital', label: 'Orbital' },
] as const;

// ─── Sub-components ──────────────────────────────────────────────────────────

type CollectionSettings = ReturnType<typeof useCollectionSettings>['settings'];

function CollectionHeader({
  shelfValue,
  watchCount,
  brandCount,
  filteredCount,
  groups,
  activeGroup,
  onGroupChange,
  onManage,
  settings,
  settingsLoaded,
}: {
  shelfValue: number;
  watchCount: number;
  brandCount: number;
  filteredCount: number;
  groups: { id: string; name: string; color: string }[];
  activeGroup: string;
  onGroupChange: (id: string) => void;
  onManage: () => void;
  settings: CollectionSettings;
  settingsLoaded: boolean;
}) {
  if (!settingsLoaded) return null;
  const activeName =
    activeGroup === 'all' ? 'All watches' : (groups.find((g) => g.id === activeGroup)?.name ?? 'Watches');

  return (
    <View style={styles.listHeader}>
      {watchCount > 0 ? (
        <FadeInView>
          <View style={styles.hero}>
            <LinearGradient
              colors={gradients.goldGlow}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.8, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <Text style={styles.heroEyebrow}>Estimated shelf value</Text>
            <AnimatedNumber
              value={shelfValue}
              duration={1400}
              format={(n) => formatUsd(Math.round(n))}
              style={styles.heroValue}
              numberOfLines={1}
            />
            <View style={styles.heroStats}>
              <HeroStat value={watchCount} label={watchCount === 1 ? 'Watch' : 'Watches'} />
              <View style={styles.heroDivider} />
              <HeroStat value={brandCount} label={brandCount === 1 ? 'Maison' : 'Maisons'} />
              <View style={styles.heroDivider} />
              <HeroStat value={Math.max(0, groups.length - 1)} label="Collections" />
            </View>
          </View>
        </FadeInView>
      ) : null}

      {!settings.minimalMode && settings.showGroups && groups.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.groupChips}
          style={styles.groupScroll}
        >
          {groups.map((g) => (
            <Chip
              key={g.id}
              label={g.name}
              dot={g.id === 'all' ? undefined : g.color}
              selected={activeGroup === g.id}
              onPress={() => onGroupChange(g.id)}
            />
          ))}
        </ScrollView>
      ) : null}

      <View style={styles.sectionRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionEyebrow}>
            {filteredCount} {filteredCount === 1 ? 'piece' : 'pieces'}
          </Text>
          <Text style={styles.sectionTitle}>{activeName}</Text>
        </View>
        {!settings.minimalMode ? (
          <PressableScale onPress={onManage} hitSlop={8} style={styles.manage} accessibilityRole="button">
            <Icon name="folder-outline" size={13} color={colors.gold} />
            <Text style={styles.manageText}>Manage</Text>
          </PressableScale>
        ) : null}
      </View>
    </View>
  );
}

function HeroStat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.heroStat}>
      <AnimatedNumber value={value} style={styles.heroStatValue} />
      <Text style={styles.heroStatLabel}>{label}</Text>
    </View>
  );
}

type SettingsProps = {
  visible: boolean;
  settings: CollectionSettings;
  onUpdate: (patch: Partial<CollectionSettings>) => void;
  onClose: () => void;
};

function DisplaySettingsSheet({ visible, settings, onUpdate, onClose }: SettingsProps) {
  return (
    <Sheet visible={visible} onClose={onClose} eyebrow="Your shelf" title="Display">
      <Text style={styles.settingGroupLabel}>View</Text>
      <SegmentedControl
        options={VIEW_OPTIONS}
        value={settings.defaultView}
        onChange={(v) => onUpdate({ defaultView: v })}
        style={{ marginBottom: spacing.xl }}
      />
      <SettingToggle
        label="Show collection groups"
        value={settings.showGroups}
        onChange={(v) => onUpdate({ showGroups: v })}
      />
      <SettingToggle
        label="Minimal mode"
        sub="Focus only on the watches"
        value={settings.minimalMode}
        onChange={(v) => onUpdate({ minimalMode: v })}
      />
      <PrimaryButton label="Done" onPress={onClose} style={{ marginTop: spacing.xl }} />
    </Sheet>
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
        {sub ? <Text style={styles.settingSub}>{sub}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={(v) => {
          haptics.select();
          onChange(v);
        }}
        trackColor={{ false: colors.border, true: colors.goldMuted }}
        thumbColor={value ? colors.goldLight : colors.textSecondary}
        ios_backgroundColor={colors.border}
      />
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const SCREEN_WIDTH = Dimensions.get('window').width;
const CARD_WIDTH = (SCREEN_WIDTH - spacing.lg * 2 - spacing.md) / 2;

const styles = StyleSheet.create({
  tabs: { marginHorizontal: spacing.lg, marginBottom: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, paddingTop: spacing.sm },
  gridRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  skeletonWrap: { paddingTop: spacing.md },
  wishlistContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, paddingTop: spacing.sm },

  listHeader: { gap: spacing.xl, paddingBottom: spacing.lg },

  hero: {
    borderRadius: radius.xl,
    padding: spacing.xl,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  heroEyebrow: { ...typography.eyebrow, marginBottom: spacing.xs },
  heroValue: { fontFamily: fonts.displaySemiBold, fontSize: 46, lineHeight: 52, color: colors.textPrimary },
  heroStats: {
    flexDirection: 'row',
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineGold,
  },
  heroStat: { flex: 1, gap: 2 },
  heroStatValue: { fontFamily: fonts.displaySemiBold, fontSize: 24, lineHeight: 28, color: colors.goldLight },
  heroStatLabel: { ...typography.micro, fontSize: 9, color: colors.textMuted },
  heroDivider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.hairlineGold, marginHorizontal: spacing.md },

  groupScroll: { marginHorizontal: -spacing.lg },
  groupChips: { gap: spacing.sm, paddingHorizontal: spacing.lg },

  sectionRow: { flexDirection: 'row', alignItems: 'flex-end' },
  sectionEyebrow: { ...typography.eyebrow, marginBottom: 4 },
  sectionTitle: { ...typography.title, color: colors.textPrimary },
  manage: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    paddingHorizontal: spacing.md,
    marginBottom: 2,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  manageText: { ...typography.micro, fontSize: 10, color: colors.goldLight },

  settingGroupLabel: { ...typography.micro, color: colors.textMuted, marginBottom: spacing.sm },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  settingText: { flex: 1, gap: 2 },
  settingLabel: { ...typography.body, color: colors.textPrimary },
  settingSub: { ...typography.caption, color: colors.textMuted },
});
