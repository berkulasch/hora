import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Dimensions, FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Aperture } from '@/components/Aperture';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { WatchShareCard } from '@/components/WatchShareCard';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { HeaderIconButton } from '@/components/ScreenHeader';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Card } from '@/components/ui/Card';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useToast } from '@/components/ui/Toast';
import { WatchOrbit } from '@/components/WatchOrbit';
import { ProfileHeader } from '@/features/profile/ProfileHeader';
import { useAuth } from '@/hooks/useAuth';
import { useOrbitWatches } from '@/hooks/useOrbitWatches';
import { useUserPosts } from '@/hooks/useUserPosts';
import { blockUser, hasBlocked, unblockUser } from '@/services/blocks';
import { fetchVisibleCollection } from '@/services/collection';
import { followUser, isFollowing, isMutualFollow, unfollowUser } from '@/services/follow';
import { reportContent } from '@/services/moderation';
import { fetchUserReviews } from '@/services/reviews';
import { getUserProfile } from '@/services/user';
import { fetchWatchesByIds } from '@/services/watches';
import { colors, fonts, radius, shadows, spacing, typography } from '@/theme';
import { CollectionItem, Review, UserProfile, Watch } from '@/types';
import { formatUsd } from '@/utils/format';

type Tab = 'shelf' | 'posts' | 'reviews';
type ShelfView = 'orbit' | 'grid';

const SCREEN_WIDTH = Dimensions.get('window').width;
const GRID_GAP = 10;
const GRID_H_PAD = 16;
const GRID_CELL_W = Math.floor((SCREEN_WIDTH - GRID_H_PAD * 2 - GRID_GAP) / 2);

type ShelfEntry = { item: CollectionItem; watch: Watch };

const NO_WATCHES: Record<string, Watch> = {};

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

export default function UserProfileScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { uid } = useLocalSearchParams<{ uid: string }>();
  const toast = useToast();

  const isSelf = user?.uid === uid;

  // Every async result below is tagged with the key it was loaded for, so
  // navigating between profiles never needs a synchronous reset — loading
  // flags and stale-data hiding are derived during render.
  const [profileState, setProfileState] = useState<{ key: string; profile: UserProfile | null } | null>(null);
  const profile = uid && profileState?.key === uid ? profileState.profile : null;
  const loading = !!uid && profileState?.key !== uid;

  const viewerKey = user?.uid && uid && !isSelf ? `${user.uid}:${uid}` : null;
  const [followState, setFollowState] = useState<{
    key: string;
    following: boolean | null;
    mutual: boolean | null;
  } | null>(null);
  const followFresh = viewerKey !== null && followState?.key === viewerKey;
  const following = followFresh ? followState.following : null;
  const mutual = isSelf ? true : followFresh ? followState.mutual : null;

  // Reloaded when mutual flips: RLS returns (or hides) the shelf accordingly.
  const shelfKey = uid ? `${uid}:${String(mutual)}` : null;
  const [shelfState, setShelfState] = useState<{
    key: string;
    uid: string;
    items: CollectionItem[];
    watches: Record<string, Watch>;
  } | null>(null);
  const shelfSameUser = !!uid && shelfState?.uid === uid;
  const shelfItems = useMemo(() => (shelfSameUser ? shelfState.items : []), [shelfSameUser, shelfState]);
  const shelfWatches = shelfSameUser ? shelfState.watches : NO_WATCHES;
  const shelfLoading = shelfKey !== null && shelfState?.key !== shelfKey;

  const [blockState, setBlockState] = useState<{ key: string; blocked: boolean } | null>(null);
  const blocked = viewerKey !== null && blockState?.key === viewerKey && blockState.blocked;
  const [blockBusy, setBlockBusy] = useState(false);

  const [followBusy, setFollowBusy] = useState(false);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [tab, setTab] = useState<Tab>('shelf');
  // Orbit is the first thing a visitor sees; the grid is one tap away.
  const [shelfView, setShelfView] = useState<ShelfView>('orbit');
  const [followerDelta, setFollowerDelta] = useState(0);

  const { posts, watches: postWatches } = useUserPosts(uid);

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    getUserProfile(uid)
      .then((p) => {
        if (!cancelled) setProfileState({ key: uid, profile: p });
      })
      .catch(() => {
        if (!cancelled) setProfileState({ key: uid, profile: null });
      });
    fetchUserReviews(uid).then((r) => {
      if (!cancelled) setReviews(r);
    });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  useEffect(() => {
    if (!viewerKey || !user?.uid || !uid) return;
    let cancelled = false;
    hasBlocked(user.uid, uid)
      .then((b) => {
        if (!cancelled) setBlockState({ key: viewerKey, blocked: b });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [viewerKey, user?.uid, uid]);

  useEffect(() => {
    if (!viewerKey || !user?.uid || !uid) return;
    let cancelled = false;
    Promise.all([isFollowing(user.uid, uid), isMutualFollow(user.uid, uid)])
      .then(([f, m]) => {
        if (!cancelled) setFollowState({ key: viewerKey, following: f, mutual: m });
      })
      .catch(() => {
        if (!cancelled) setFollowState({ key: viewerKey, following: false, mutual: false });
      });
    return () => {
      cancelled = true;
    };
  }, [viewerKey, user?.uid, uid]);

  useEffect(() => {
    if (!shelfKey || !uid) return;
    let cancelled = false;
    (async () => {
      try {
        const items = await fetchVisibleCollection(uid);
        const ids = [...new Set(items.map((i) => i.watchId))];
        const list = ids.length > 0 ? await fetchWatchesByIds(ids) : [];
        const map: Record<string, Watch> = {};
        for (const w of list) map[w.id] = w;
        if (!cancelled) setShelfState({ key: shelfKey, uid, items, watches: map });
      } catch {
        if (!cancelled) setShelfState({ key: shelfKey, uid, items: [], watches: {} });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shelfKey, uid]);

  const shelf = useMemo<ShelfEntry[]>(() => {
    const rows: ShelfEntry[] = [];
    for (const item of shelfItems) {
      const w = shelfWatches[item.watchId];
      if (w) rows.push({ item, watch: w });
    }
    return rows;
  }, [shelfItems, shelfWatches]);

  const { orbitWatches } = useOrbitWatches(shelfItems);

  const shelfValue = useMemo(
    () =>
      shelf.reduce((s, e) => {
        // Catalog (AI) market price, then MSRP. The owner's own purchase
        // price is deliberately ignored — values come from the catalog only.
        const v =
          (e.watch.price.marketPriceUsd > 0 ? e.watch.price.marketPriceUsd : null) ??
          e.watch.price.msrp ??
          0;
        return s + v;
      }, 0),
    [shelf],
  );

  async function toggleFollow() {
    if (!user || !profile || followBusy || isSelf) return;
    setFollowBusy(true);
    try {
      if (following) {
        await unfollowUser(user.uid, profile.uid);
        if (viewerKey) setFollowState({ key: viewerKey, following: false, mutual: false });
        setFollowerDelta((d) => d - 1);
      } else {
        await followUser(user.uid, {
          uid: profile.uid,
          username: profile.username,
          displayName: profile.displayName,
        });
        setFollowerDelta((d) => d + 1);
        // Recompute — mutual only flips on if the other side follows back.
        const nowMutual = await isMutualFollow(user.uid, profile.uid);
        if (viewerKey) setFollowState({ key: viewerKey, following: true, mutual: nowMutual });
      }
    } catch {
      toast.error('Could not update follow');
    } finally {
      setFollowBusy(false);
    }
  }

  async function setBlocked(next: boolean) {
    if (!user || !uid || !viewerKey || blockBusy) return;
    setBlockBusy(true);
    try {
      if (next) {
        await blockUser(uid);
        // The block removed any follow in either direction.
        if (following) setFollowerDelta((d) => d - 1);
        setFollowState({ key: viewerKey, following: false, mutual: false });
        toast.success('Blocked', 'You won’t see each other’s posts, comments or photos.');
      } else {
        await unblockUser(user.uid, uid);
        toast.success('Unblocked');
      }
      setBlockState({ key: viewerKey, blocked: next });
    } catch (e) {
      toast.error(next ? 'Could not block' : 'Could not unblock', e instanceof Error ? e.message : undefined);
    } finally {
      setBlockBusy(false);
    }
  }

  function confirmBlock(name: string) {
    Alert.alert(
      `Block @${name}?`,
      'You won’t see each other’s posts, comments, reviews or photos, and you’ll unfollow each other. They won’t be notified.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Block', style: 'destructive', onPress: () => void setBlocked(true) },
      ],
    );
  }

  function confirmReport(name: string) {
    if (!user || !uid) return;
    Alert.alert(`Report @${name}?`, 'A reviewer will look at this account within 24 hours.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Report',
        style: 'destructive',
        onPress: async () => {
          try {
            await reportContent({ reporterUid: user.uid, targetKind: 'user', targetId: uid });
            Alert.alert('Thanks — we’ll review.', 'You can also block this account so you don’t see each other.', [
              { text: 'Done', style: 'cancel' },
              ...(blocked ? [] : [{ text: 'Block', style: 'destructive' as const, onPress: () => void setBlocked(true) }]),
            ]);
          } catch (e) {
            Alert.alert('Could not send report', e instanceof Error ? e.message : 'Try again.');
          }
        },
      },
    ]);
  }

  function openMenu() {
    if (!profile) return;
    const name = profile.username || profile.displayName;
    Alert.alert(`@${name}`, undefined, [
      { text: 'Report', style: 'destructive', onPress: () => confirmReport(name) },
      blocked
        ? { text: 'Unblock', onPress: () => void setBlocked(false) }
        : { text: 'Block', style: 'destructive', onPress: () => confirmBlock(name) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  const menu = !isSelf && user ? openMenu : undefined;

  if (loading) {
    return (
      <Screen padded={false}>
        <View style={styles.center}>
          <Aperture size={44} motion="loading" />
        </View>
      </Screen>
    );
  }

  if (!profile) {
    return (
      <Screen padded={false}>
        <ProfileTopBar onBack={() => router.back()} />
        <View style={styles.center}>
          <EmptyState
            icon="person-outline"
            title="Profile not found"
            description="This collector does not exist or is no longer available."
          />
        </View>
      </Screen>
    );
  }

  if (blocked) {
    const name = profile.username || profile.displayName;
    return (
      <Screen padded={false}>
        <ProfileTopBar onBack={() => router.back()} onMenu={menu} />
        <View style={styles.center}>
          <EmptyState
            icon="person-outline"
            title={`You blocked @${name}`}
            description="You won’t see each other’s posts, comments, reviews or photos."
          />
          <PrimaryButton
            label="Unblock"
            variant="secondary"
            size="sm"
            loading={blockBusy}
            onPress={() => void setBlocked(false)}
            style={{ marginTop: spacing.lg }}
          />
        </View>
      </Screen>
    );
  }

  const followers = Math.max(0, (profile.followersCount ?? 0) + followerDelta);
  const followingCount = profile.followingCount ?? 0;
  const canSeeValue = isSelf || !!mutual;

  const header = (
    <View key="header">
      <ProfileHeader
        photoURL={profile.photoURL}
        displayName={profile.displayName}
        username={profile.username}
        location={profile.location}
        bio={profile.bio}
        joinedAt={profile.createdAt}
        stats={[
          {
            label: 'Followers',
            singular: 'Follower',
            value: followers,
            onPress: () => router.push({ pathname: '/users/[uid]/followers', params: { uid: profile.uid } }),
          },
          {
            label: 'Following',
            value: followingCount,
            onPress: () => router.push({ pathname: '/users/[uid]/following', params: { uid: profile.uid } }),
          },
          { label: 'Watches', singular: 'Watch', value: shelf.length },
        ]}
        actions={
          !isSelf && following != null ? (
            <PrimaryButton
              label={following ? 'Following' : 'Follow'}
              variant={following ? 'secondary' : 'primary'}
              size="sm"
              icon={
                <Icon
                  name={following ? 'checkmark' : 'person-add-outline'}
                  size={14}
                  color={following ? colors.textPrimary : colors.textInverse}
                />
              }
              loading={followBusy}
              onPress={toggleFollow}
              style={{ flex: 1 }}
            />
          ) : undefined
        }
      />

      <View style={styles.valueStrip}>
        <Text style={styles.valueLabel}>Shelf value</Text>
        {canSeeValue ? (
          shelfValue > 0 ? (
            <AnimatedNumber value={shelfValue} duration={1300} format={(n) => formatUsd(Math.round(n))} style={styles.value} />
          ) : (
            <Text style={styles.value}>—</Text>
          )
        ) : (
          <View style={styles.lockRow}>
            <Icon name="lock-closed" size={12} color={colors.goldMuted} />
            <Text style={styles.lockText}>Shared between mutual followers</Text>
          </View>
        )}
      </View>

      <SegmentedControl
        options={[
          { value: 'shelf', label: shelf.length ? `Shelf · ${shelf.length}` : 'Shelf' },
          { value: 'posts', label: posts.length ? `Shared · ${posts.length}` : 'Shared' },
          { value: 'reviews', label: reviews.length ? `Reviews · ${reviews.length}` : 'Reviews' },
        ]}
        value={tab}
        onChange={setTab}
        variant="underline"
        style={styles.tabs}
      />
    </View>
  );

  let body: React.ReactNode;

  if (tab === 'shelf') {
    const shelfHeader = (
      <View>
        {header}
        {shelf.length > 0 ? (
          <View style={styles.viewToggleRow}>
            <SegmentedControl
              options={SHELF_VIEW_OPTIONS}
              value={shelfView}
              onChange={setShelfView}
              style={styles.viewToggle}
            />
          </View>
        ) : null}
      </View>
    );

    const shelfEmpty = shelfLoading ? (
      <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
        <Aperture size={32} motion="loading" />
      </View>
    ) : isSelf ? (
      <EmptyState icon="watch-outline" title="Nothing on your shelf yet" description="Add watches from Explore or by photo." />
    ) : mutual ? (
      <EmptyState icon="watch-outline" title="An empty shelf" description="This collector hasn't added any watches yet." />
    ) : (
      <EmptyState
        icon="lock-closed-outline"
        title="A private shelf"
        description={
          following
            ? `${profile.displayName} needs to follow you back to share their shelf.`
            : `Follow ${profile.displayName}. When you follow each other, their shelf appears here.`
        }
      />
    );

    body =
      shelfView === 'orbit' && shelf.length > 0 ? (
        <ScrollView key="shelf-orbit" contentContainerStyle={styles.gridList} showsVerticalScrollIndicator={false}>
          {shelfHeader}
          <WatchOrbit
            watches={orbitWatches}
            avatarUri={profile.photoURL}
            initials={initials(profile.displayName)}
            width={SCREEN_WIDTH - GRID_H_PAD * 2}
            onPressWatch={(watchId) => router.push({ pathname: '/watch/[id]', params: { id: watchId } })}
          />
        </ScrollView>
      ) : (
        <FlatList
          key="shelf"
          data={shelf}
          keyExtractor={(e) => e.item.id}
          contentContainerStyle={styles.gridList}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={shelfHeader}
          numColumns={2}
          columnWrapperStyle={{ gap: GRID_GAP }}
          ItemSeparatorComponent={() => <View style={{ height: GRID_GAP }} />}
          renderItem={({ item, index }) => (
            <FadeInView index={index}>
              <ShelfCard
                entry={item}
                onPress={() => router.push({ pathname: '/watch/[id]', params: { id: item.watch.id } })}
              />
            </FadeInView>
          )}
          ListEmptyComponent={shelfEmpty}
        />
      );
  } else if (tab === 'posts') {
    body = (
      <FlatList
        key="posts"
        data={posts}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={header}
        renderItem={({ item, index }) => (
          <FadeInView index={index} style={styles.padded}>
            <WatchShareCard
              post={item}
              currentUserId={user?.uid ?? ''}
              watch={item.watchId ? postWatches[item.watchId] : undefined}
            />
          </FadeInView>
        )}
        ListEmptyComponent={
          <EmptyState icon="share-outline" title="Nothing shared yet" description="Watches this collector shares will appear here." />
        }
      />
    );
  } else {
    body = (
      <FlatList
        key="reviews"
        data={reviews}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        renderItem={({ item, index }) => (
          <FadeInView index={index} style={styles.padded}>
            <ReviewRow review={item} />
          </FadeInView>
        )}
        ListEmptyComponent={
          <EmptyState icon="star-outline" title="No reviews yet" description="Ratings and reviews will appear here as they add them." />
        }
      />
    );
  }

  return (
    <Screen padded={false}>
      <ProfileTopBar onBack={() => router.back()} onMenu={menu} />
      {body}
    </Screen>
  );
}

const SHELF_VIEW_OPTIONS = [
  { value: 'orbit', label: 'Orbit' },
  { value: 'grid', label: 'Grid' },
] as const;

function ShelfCard({ entry, onPress }: { entry: ShelfEntry; onPress: () => void }) {
  const { item, watch } = entry;
  const ownerPhoto = item.photos.find((p) => p.id === item.coverPhotoId) ?? item.photos[0];
  const imageUri = ownerPhoto?.uri ?? watch.community.communityPhotoUrl ?? null;
  const value =
    (watch.price.marketPriceUsd > 0 ? watch.price.marketPriceUsd : null) ??
    watch.price.msrp ??
    0;

  return (
    <PressableScale onPress={onPress} scaleTo={0.97} style={[styles.shelfCard, shadows.md]} accessibilityRole="button">
      <View style={styles.shelfThumb}>
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
        ) : (
          <Aperture size={28} tint={colors.goldBorder} />
        )}
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(21,21,23,0)', colors.surface]}
          locations={[0.55, 1]}
          style={StyleSheet.absoluteFill}
        />
      </View>
      <View style={styles.shelfMeta}>
        <Text style={styles.shelfBrand} numberOfLines={1}>
          {watch.brand}
        </Text>
        <Text style={styles.shelfModel} numberOfLines={2}>
          {watch.model}
        </Text>
        <View style={styles.shelfFoot}>
          <Text style={styles.shelfRef} numberOfLines={1}>
            {watch.reference || '—'}
          </Text>
          {value > 0 ? <Text style={styles.shelfValue}>{formatCompactUsd(value)}</Text> : null}
        </View>
      </View>
    </PressableScale>
  );
}

function formatCompactUsd(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${Math.round(n)}`;
}

function ProfileTopBar({ onBack, onMenu }: { onBack: () => void; onMenu?: () => void }) {
  return (
    <View style={styles.topBar}>
      <HeaderIconButton icon="chevron-back" onPress={onBack} size={40} accessibilityLabel="Back" />
      <Text style={styles.topBarTitle}>Collector</Text>
      {onMenu ? (
        <HeaderIconButton icon="ellipsis-horizontal" onPress={onMenu} size={40} accessibilityLabel="More options" />
      ) : (
        <View style={{ width: 40 }} />
      )}
    </View>
  );
}

function ReviewRow({ review }: { review: Review }) {
  return (
    <Card>
      <View style={styles.reviewHead}>
        <Text style={styles.reviewTitle} numberOfLines={2}>
          {review.title}
        </Text>
        <Text style={styles.reviewScore}>
          {review.rating}
          <Text style={styles.reviewScoreOf}>/10</Text>
        </Text>
      </View>
      {review.review ? (
        <Text style={styles.reviewBody} numberOfLines={3}>
          {review.review}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  topBarTitle: { ...typography.eyebrow },

  valueStrip: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.goldWash,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineGold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  valueLabel: { ...typography.micro, color: colors.textMuted },
  value: { fontFamily: fonts.displaySemiBold, fontSize: 24, color: colors.goldLight },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  lockText: { ...typography.caption, fontSize: 12, color: colors.textSecondary, flexShrink: 1 },

  tabs: { marginTop: spacing.xl, marginHorizontal: spacing.lg, marginBottom: spacing.md },
  viewToggleRow: { alignItems: 'flex-end', paddingBottom: spacing.md },
  viewToggle: { width: 180 },

  gridList: { paddingHorizontal: GRID_H_PAD, paddingBottom: spacing.xxxl },
  list: { paddingBottom: spacing.xxxl },
  padded: { paddingHorizontal: spacing.lg },

  shelfCard: {
    width: GRID_CELL_W,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  shelfThumb: {
    height: GRID_CELL_W * 1.05,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shelfMeta: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, marginTop: -spacing.sm, gap: 2 },
  shelfBrand: { ...typography.eyebrow, fontSize: 10, letterSpacing: 1.8 },
  shelfModel: { fontFamily: fonts.displaySemiBold, fontSize: 18, lineHeight: 21, color: colors.textPrimary },
  shelfFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, gap: spacing.sm },
  shelfRef: { ...typography.caption, fontSize: 11, color: colors.textMuted, flex: 1 },
  shelfValue: { ...typography.captionStrong, fontSize: 12, color: colors.goldLight, fontVariant: ['tabular-nums'] },

  reviewHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginBottom: 6 },
  reviewTitle: { fontFamily: fonts.displaySemiBold, fontSize: 20, lineHeight: 24, color: colors.textPrimary, flex: 1 },
  reviewScore: { fontFamily: fonts.displaySemiBold, fontSize: 24, color: colors.gold },
  reviewScoreOf: { ...typography.caption, color: colors.textMuted },
  reviewBody: { ...typography.body, color: colors.textSecondary },
});
