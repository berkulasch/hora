import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Dimensions, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ShelfStyleSheet, shelfStyleOf } from '@/components/ShelfStyleSheet';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SkeletonGrid } from '@/components/Skeleton';
import { Chip } from '@/components/ui/Chip';
import { useToast } from '@/components/ui/Toast';
import { FadeInView } from '@/components/ui/FadeInView';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ShelfSummary } from '@/components/ShelfSummary';
import { watchCardTitle } from '@/components/WatchCard';
import { WatchBox } from '@/components/WatchBox';
import { WatchDial } from '@/components/WatchDial';
import { ShowcaseWatch, WatchShowcase } from '@/components/WatchShowcase';
import { WishlistSection } from '@/components/WishlistSection';
import { useAddWatchActions } from '@/hooks/useAddWatchActions';
import { useAuth } from '@/hooks/useAuth';
import { useCollection } from '@/hooks/useCollection';
import { useCollectionSettings } from '@/hooks/useCollectionSettings';
import { useUserCollections } from '@/hooks/useUserCollections';
import { fetchCommunityPhotosByIds } from '@/services/communityPhotos';
import { getUserProfile, updateShelfView } from '@/services/user';
import { isSupabaseConfigured } from '@/lib/supabase';
import { fetchWatchesByIdsOrThrow } from '@/services/watches';
import { colors, radius, spacing, typography } from '@/theme';
import { CollectionItem, ShelfViewMode, UserProfile, Watch } from '@/types';
import { resolveWatchCoverUri } from '@/utils/watchCover';
import { watchMarketValue } from '@/utils/watchValue';

/** From this many watches the owner's shelf opens as a grid, unless they picked a view. */

type Tab = 'collection' | 'wishlist';
type ResolvedEntry = { item: CollectionItem; watch: Watch };

export default function CollectionScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { showAddWatchActions } = useAddWatchActions();
  const { items, loading } = useCollection();
  const { items: userCollections } = useUserCollections();
  const { settings, updateSettings, loaded: settingsLoaded } = useCollectionSettings();

  const [watches, setWatches] = useState<Record<string, Watch>>({});
  const [fetchedIds, setFetchedIds] = useState<Set<string>>(new Set());
  // Watch ids whose catalog fetch failed. They are not marked fetched, so a
  // retry (or the next change to the shelf) asks for them again.
  const [failedIds, setFailedIds] = useState<Set<string>>(new Set());
  const [retryTick, setRetryTick] = useState(0);
  const [selectedPhotoUrls, setSelectedPhotoUrls] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<Tab>('collection');
  const [selectedGroup, setActiveGroup] = useState<string>('all');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const toast = useToast();

  // Refetched on focus: the shelf style is chosen on the Profile tab.
  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      let cancelled = false;
      getUserProfile(user.uid).then((p) => {
        if (cancelled) return;
        if (p) setProfile(p);
        setProfileLoaded(true);
      });
      return () => {
        cancelled = true;
      };
    }, [user]),
  );

  useEffect(() => {
    const missing = Array.from(new Set(items.map((i) => i.watchId).filter((id) => !fetchedIds.has(id))));
    if (missing.length === 0) return;
    let cancelled = false;
    fetchWatchesByIdsOrThrow(missing)
      .then((list) => {
        if (cancelled) return;
        setWatches((prev) => {
          const next = { ...prev };
          for (const w of list) next[w.id] = w;
          return next;
        });
        setFetchedIds((prev) => new Set([...prev, ...missing]));
        setFailedIds((prev) => {
          if (prev.size === 0) return prev;
          const next = new Set(prev);
          for (const id of missing) next.delete(id);
          return next;
        });
      })
      .catch(() => {
        if (!cancelled) setFailedIds((prev) => new Set([...prev, ...missing]));
      });
    return () => {
      cancelled = true;
    };
  }, [items, fetchedIds, retryTick]);

  const retryFailed = () => {
    setFailedIds(new Set());
    setRetryTick((t) => t + 1);
  };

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
    const list = activeGroup === 'all' ? resolved : resolved.filter((e) => e.item.collectionId === activeGroup);
    // Newest first.
    return [...list].sort((a, b) => b.item.addedAt - a.item.addedAt);
  }, [resolved, activeGroup]);

  // Items still waiting on their catalog entry, and items whose fetch failed.
  const failedCount = items.filter((i) => failedIds.has(i.watchId)).length;
  const resolving = items.some((i) => !fetchedIds.has(i.watchId) && !failedIds.has(i.watchId));

  const groups = [
    { id: 'all', name: 'All Watches', color: colors.gold },
    ...userCollections.map((c) => ({ id: c.id, name: c.name, color: c.color })),
  ];

  // Headline numbers for the shelf hero — over the whole shelf, not the
  // active group, so switching groups never makes the collection look smaller.
  let shelfValue = 0;
  let pricedCount = 0;
  for (const e of resolved) {
    const v = watchMarketValue(e.watch);
    if (v != null) {
      shelfValue += v;
      pricedCount += 1;
    }
  }

  // The shelf style is chosen only on the Profile tab and lives on the
  // profile (visitors see the same one); offline preview mode keeps it in
  // local settings.
  const view: ShelfViewMode = isSupabaseConfigured ? (profile?.shelfView ?? 'showcase') : settings.defaultView;
  const viewReady = settingsLoaded && (!isSupabaseConfigured || profileLoaded);

  async function saveShelfStyle(next: ShelfViewMode) {
    if (!isSupabaseConfigured) {
      updateSettings({ defaultView: next });
      return;
    }
    if (!user) return;
    try {
      await updateShelfView(user.uid, next);
      setProfile((p) => (p ? { ...p, shelfView: next } : p));
    } catch (e) {
      toast.error('Could not save your shelf style', e instanceof Error ? e.message : 'Try again.');
      throw e;
    }
  }

  const header = (
    <CollectionHeader
      // Controls stay hidden until at least one watch has loaded.
      watchCount={resolved.length > 0 ? items.length : 0}
      groups={groups}
      activeGroup={activeGroup}
      onGroupChange={setActiveGroup}
      settings={settings}
      ready={viewReady}
      failedCount={resolved.length > 0 ? failedCount : 0}
      onRetry={retryFailed}
      view={view}
      onStyle={() => setStyleOpen(true)}
    />
  );

  const activeGroupName = groups.find((g) => g.id === activeGroup)?.name;

  const empty =
    (loading || resolving) && resolved.length === 0 ? (
      <View style={styles.skeletonWrap}>
        <SkeletonGrid count={4} />
      </View>
    ) : items.length > 0 && resolved.length === 0 ? (
      // Every catalog fetch failed: the shelf isn't empty, it didn't load.
      <EmptyState
        icon="alert-circle-outline"
        title="Couldn't load your shelf"
        description={`Your ${items.length === 1 ? 'watch is' : `${items.length} watches are`} safe. Check your connection and try again.`}
        action={
          <PrimaryButton
            label="Try again"
            variant="secondary"
            icon={<Icon name="refresh-outline" size={18} color={colors.textPrimary} />}
            onPress={retryFailed}
          />
        }
      />
    ) : items.length > 0 ? (
      <EmptyState
        icon="folder-outline"
        title={`Nothing in ${activeGroupName ?? 'this collection'} yet`}
        description="Watches you add to this collection will show up here."
      />
    ) : (
      <EmptyState
        icon="watch-outline"
        signature
        title="Your shelf is empty"
        description="Every watch on Hora is one someone actually owns. Take the first picture."
        action={
          <PrimaryButton
            label="Scan with photo"
            icon={<Icon name="camera-outline" size={18} color={colors.textInverse} />}
            onPress={() => router.push('/collection/add')}
          />
        }
      />
    );

  const openWatch = (id: string) => router.push({ pathname: '/watch/[id]', params: { id } });

  const showcaseWatches = useMemo<ShowcaseWatch[]>(
    () =>
      filteredResolved.map((e) => {
        const price = watchMarketValue(e.watch);
        return {
          id: e.item.id,
          watchId: String(e.watch.id),
          imageUri: resolveWatchCoverUri({
            communityPhotoUrl: e.watch.community.communityPhotoUrl,
            userPhotos: e.item.photos,
            coverPhotoId: e.item.coverPhotoId,
            selectedCommunityPhotoUrl: e.item.selectedCommunityPhotoId
              ? selectedPhotoUrls[e.item.selectedCommunityPhotoId]
              : null,
          }),
          brand: e.watch.brand,
          model: watchCardTitle(e.watch),
          price,
        };
      }),
    [filteredResolved, selectedPhotoUrls],
  );

  // Orbit and showcase are presentations: they fill the space left under
  // the header exactly, so the shelf never needs scrolling.
  const [stage, setStage] = useState<{ w: number; h: number } | null>(null);

  return (
    <Screen padded={false}>
      <ScreenHeader
        title={profile?.displayName ? `${profile.displayName.split(' ')[0]}’s shelf` : 'Your shelf'}
        // Hidden until at least one watch has loaded, so a failed load never
        // shows a zero value above the "Couldn't load" message.
        subtitle={
          activeTab === 'collection' && resolved.length > 0 ? (
            <ShelfSummary value={shelfValue} count={items.length} priced={pricedCount} />
          ) : undefined
        }
        actions={[{ icon: 'add', onPress: showAddWatchActions, variant: 'primary', accessibilityLabel: 'Add watch' }]}
      />

      <SegmentedControl
        options={TAB_OPTIONS}
        value={activeTab}
        onChange={setActiveTab}
        style={styles.tabs}
      />

      {/* Keyed by tab so switching tabs cross-fades the content. The grid
          renders the header inside its list; orbit and showcase render it
          above their fixed stage. */}
      <Animated.View key={activeTab} entering={FadeIn.duration(320)} style={{ flex: 1 }}>
        {activeTab === 'wishlist' ? (
          <ScrollView contentContainerStyle={styles.wishlistContent} showsVerticalScrollIndicator={false}>
            <WishlistSection />
          </ScrollView>
        ) : !viewReady ? (
          <View style={{ flex: 1 }} />
        ) : view !== 'grid' ? (
          <View style={styles.stageScreen}>
            {header}
            {filteredResolved.length === 0 ? (
              empty
            ) : (
              <View
                style={styles.stage}
                onLayout={(e) => setStage({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
              >
                {stage ? (
                  <Animated.View key={view} entering={FadeIn.duration(420)}>
                    {view === 'orbital' ? (
                      <WatchDial
                        key={activeGroup}
                        watches={showcaseWatches}
                        width={SCREEN_WIDTH}
                        height={stage.h}
                        onPressWatch={openWatch}
                      />
                    ) : (
                      <WatchShowcase
                        watches={showcaseWatches}
                        width={SCREEN_WIDTH}
                        height={stage.h}
                        onPressWatch={openWatch}
                      />
                    )}
                  </Animated.View>
                ) : null}
              </View>
            )}
          </View>
        ) : (
          // "Grid" is presented as the watch box: every piece at a glance.
          <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
            {header}
            {filteredResolved.length === 0 ? (
              empty
            ) : (
              <WatchBox
                key={activeGroup}
                watches={showcaseWatches}
                width={SCREEN_WIDTH - spacing.lg * 2}
                onPressWatch={openWatch}
                onAdd={showAddWatchActions}
              />
            )}
          </ScrollView>
        )}
      </Animated.View>
      <ShelfStyleSheet visible={styleOpen} value={view} onClose={() => setStyleOpen(false)} onSave={saveShelfStyle} />
    </Screen>
  );
}

const TAB_OPTIONS = [
  { value: 'collection', label: 'My Shelf' },
  { value: 'wishlist', label: 'Wishlist' },
] as const;

// ─── Sub-components ──────────────────────────────────────────────────────────

type CollectionSettings = ReturnType<typeof useCollectionSettings>['settings'];

function CollectionHeader({
  watchCount,
  groups,
  activeGroup,
  onGroupChange,
  settings,
  ready,
  failedCount,
  view,
  onStyle,
  onRetry,
}: {
  watchCount: number;
  groups: { id: string; name: string; color: string }[];
  activeGroup: string;
  onGroupChange: (id: string) => void;
  settings: CollectionSettings;
  ready: boolean;
  failedCount: number;
  view: ShelfViewMode;
  onStyle: () => void;
  onRetry: () => void;
}) {
  if (!ready) return null;

  return (
    <View style={styles.listHeader}>
      {failedCount > 0 ? (
        <FadeInView style={styles.loadError}>
          <Icon name="alert-circle-outline" size={18} color={colors.danger} />
          <Text style={styles.loadErrorText} numberOfLines={2} accessibilityLiveRegion="polite">
            {failedCount === 1 ? "Couldn't load 1 watch." : `Couldn't load ${failedCount} watches.`}
          </Text>
          <PrimaryButton
            label="Retry"
            size="sm"
            variant="secondary"
            onPress={onRetry}
          />
        </FadeInView>
      ) : null}

      {watchCount > 0 ? (
        <View style={styles.controlsRow}>
          <Chip
            label={shelfStyleOf(view).label}
            icon={<Icon name={shelfStyleOf(view).icon} size={14} color={colors.textSecondary} />}
            onPress={onStyle}
            accessibilityLabel={`Shelf style, currently ${shelfStyleOf(view).label}`}
          />
        </View>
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
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const SCREEN_WIDTH = Dimensions.get('window').width;

const styles = StyleSheet.create({
  tabs: { marginHorizontal: spacing.lg, marginBottom: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, paddingTop: spacing.sm },
  skeletonWrap: { paddingTop: spacing.md },
  wishlistContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, paddingTop: spacing.sm },

  listHeader: { gap: spacing.md, paddingBottom: spacing.md },
  stageScreen: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  // Full-bleed: the presentations span the screen width.
  stage: { flex: 1, marginHorizontal: -spacing.lg, marginBottom: spacing.md },

  controlsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: spacing.sm },

  loadError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.dangerSubtle,
  },
  loadErrorText: { ...typography.caption, color: colors.textPrimary, flex: 1 },

  groupScroll: { marginHorizontal: -spacing.lg },
  groupChips: { gap: spacing.sm, paddingHorizontal: spacing.lg },
});
