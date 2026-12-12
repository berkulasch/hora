import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Dimensions, FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Aperture } from '@/components/Aperture';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { HeaderIconButton } from '@/components/ScreenHeader';
import { FadeInView } from '@/components/ui/FadeInView';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { PressableScale } from '@/components/ui/PressableScale';
import { useToast } from '@/components/ui/Toast';
import { ShelfSummary } from '@/components/ShelfSummary';
import { WatchBox } from '@/components/WatchBox';
import { WatchDial } from '@/components/WatchDial';
import { ShowcaseWatch, WatchShowcase } from '@/components/WatchShowcase';
import { ProfileHeader } from '@/features/profile/ProfileHeader';
import { useSendToRoom } from '@/features/rooms/SendToRoom';
import { useAuth } from '@/hooks/useAuth';
import { blockUser, hasBlocked, unblockUser } from '@/services/blocks';
import { fetchVisibleCollection } from '@/services/collection';
import { followUser, isFollowing, isMutualFollow, unfollowUser } from '@/services/follow';
import { reportContent } from '@/services/moderation';
import { getUserProfile } from '@/services/user';
import { fetchVisibleWishlist } from '@/services/wishlist';
import { fetchWatchesByIds } from '@/services/watches';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { formatCompactPriceRange } from '@/utils/format';
import { CollectionItem, UserProfile, Watch, WishlistItem } from '@/types';
import { WatchName } from '@/components/watch/WatchName';
import { displayReference } from '@/lib/watchReference';
import { watchCardTitle } from '@/components/WatchCard';


const SCREEN_WIDTH = Dimensions.get('window').width;
const GRID_GAP = 10;
const GRID_H_PAD = 16;
const GRID_CELL_W = Math.floor((SCREEN_WIDTH - GRID_H_PAD * 2 - GRID_GAP) / 2);

type ShelfEntry = { item: CollectionItem; watch: Watch };
type Tab = 'shelf' | 'wishlist';

const NO_WATCHES: Record<string, Watch> = {};

export default function UserProfileScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { sendToRoom } = useSendToRoom();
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
    wishlist: WishlistItem[];
    watches: Record<string, Watch>;
  } | null>(null);
  const shelfSameUser = !!uid && shelfState?.uid === uid;
  const shelfItems = useMemo(() => (shelfSameUser ? shelfState.items : []), [shelfSameUser, shelfState]);
  const shelfWatches = shelfSameUser ? shelfState.watches : NO_WATCHES;
  const wishlistItems = useMemo(() => (shelfSameUser ? shelfState.wishlist : []), [shelfSameUser, shelfState]);
  const [tabState, setTabState] = useState<{ uid: string; tab: Tab } | null>(null);
  const shelfLoading = shelfKey !== null && shelfState?.key !== shelfKey;

  const [blockState, setBlockState] = useState<{ key: string; blocked: boolean } | null>(null);
  const blocked = viewerKey !== null && blockState?.key === viewerKey && blockState.blocked;
  const [blockBusy, setBlockBusy] = useState(false);

  const [followBusy, setFollowBusy] = useState(false);
  // Orbit is the first thing a visitor sees; the grid is one tap away.
  // Orbit and showcase fill the space under the header exactly — no scroll.
  const [stage, setStage] = useState<{ w: number; h: number } | null>(null);
  const [followerDelta, setFollowerDelta] = useState(0);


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
        // The wishlist RPC returns nothing unless the owner chose to show it.
        const [items, wishlist] = await Promise.all([fetchVisibleCollection(uid), fetchVisibleWishlist(uid)]);
        const ids = [...new Set([...items, ...wishlist].map((i) => i.watchId))];
        const list = ids.length > 0 ? await fetchWatchesByIds(ids) : [];
        const map: Record<string, Watch> = {};
        for (const w of list) map[w.id] = w;
        if (!cancelled) setShelfState({ key: shelfKey, uid, items, wishlist, watches: map });
      } catch {
        if (!cancelled) setShelfState({ key: shelfKey, uid, items: [], wishlist: [], watches: {} });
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

  // Wishlist cards reuse the shelf card; a wish has no owner photos.
  const wishes = useMemo<ShelfEntry[]>(() => {
    const rows: ShelfEntry[] = [];
    for (const wish of wishlistItems) {
      const w = shelfWatches[wish.watchId];
      if (w) rows.push({ item: { id: wish.id, watchId: wish.watchId, addedAt: wish.addedAt, photos: [] }, watch: w });
    }
    return rows;
  }, [wishlistItems, shelfWatches]);
  const tab: Tab = wishes.length > 0 && tabState?.uid === uid ? tabState.tab : 'shelf';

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

  // The owner's privacy settings: a public shelf is open to everyone, a
  // private one only to mutual followers; the value can be hidden from all.
  const shelfOpen = isSelf || !!mutual || profile?.privacy?.isPrivate === false;
  const canSeeValue = isSelf || (shelfOpen && profile?.privacy?.showShelfValue !== false);

  const showcaseWatches = useMemo<ShowcaseWatch[]>(
    () =>
      shelf.map((e) => {
        const ownerPhoto = e.item.photos.find((p) => p.id === e.item.coverPhotoId) ?? e.item.photos[0];
        const price =
          (e.watch.price.marketPriceUsd > 0 ? e.watch.price.marketPriceUsd : null) ?? e.watch.price.msrp ?? null;
        return {
          id: e.item.id,
          watchId: String(e.watch.id),
          imageUri: ownerPhoto?.uri ?? e.watch.community.communityPhotoUrl ?? null,
          brand: e.watch.brand,
          model: watchCardTitle(e.watch),
          price: canSeeValue ? price : null,
        };
      }),
    [shelf, canSeeValue],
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
        <ShelfSummary
          value={shelfValue}
          lockedNote={canSeeValue ? undefined : shelfOpen ? 'Value kept private by this collector' : 'Value shared with mutual followers only'}
        />
      </View>

      {wishes.length > 0 ? (
        <SegmentedControl
          options={[
            { value: 'shelf', label: shelf.length ? `Shelf · ${shelf.length}` : 'Shelf' },
            { value: 'wishlist', label: `Wishlist · ${wishes.length}` },
          ]}
          value={tab}
          onChange={(t) => uid && setTabState({ uid, tab: t })}
          variant="underline"
          style={styles.tabs}
        />
      ) : null}
    </View>
  );

  let body: React.ReactNode;

  // The owner chose how their shelf is presented; visitors see exactly
  // that, with no switch of their own.
  const shelfView = profile.shelfView ?? 'showcase';
  const shelfHeader = <View>{header}</View>;

  const shelfEmpty = shelfLoading ? (
    <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
      <Aperture size={32} motion="loading" />
    </View>
  ) : isSelf ? (
    <EmptyState icon="watch-outline" title="Your shelf is empty" description="Photograph a watch you own to add it." />
  ) : shelfOpen ? (
    <EmptyState icon="watch-outline" title="No watches on this shelf yet" description="This collector hasn't added any watches." />
  ) : (
    <EmptyState
      icon="lock-closed-outline"
      title="This shelf is private"
      description={
        following
          ? `${profile.displayName} needs to follow you back to share their shelf.`
          : `Follow ${profile.displayName}. When you follow each other, their shelf appears here.`
      }
    />
  );

  const openWatch = (watchId: string) => router.push({ pathname: '/watch/[id]', params: { id: watchId } });
  // Long-press a piece to send its picture to one of your rooms. The credit
  // goes to this collector only when the picture is their own photo.
  const sendPiece = (w: ShowcaseWatch) => {
    if (!w.imageUri || !user) return;
    const entry = shelf.find((e) => e.item.id === w.id);
    const theirs = entry?.item.photos.some((p) => p.uri === w.imageUri) ?? false;
    sendToRoom({
      photoUrl: w.imageUri,
      watchId: w.watchId,
      label: `${w.brand} ${w.model}`,
      ownerId: theirs ? profile.uid : null,
      ownerUsername: theirs ? profile.username : null,
    });
  };

  const gridOf = (entries: ShelfEntry[], key: string, showValue: boolean) => (
    <FlatList
      key={key}
      data={entries}
      keyExtractor={(e) => e.item.id}
      contentContainerStyle={styles.gridList}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={shelfHeader}
      numColumns={2}
      columnWrapperStyle={{ gap: GRID_GAP }}
      ItemSeparatorComponent={() => <View style={{ height: GRID_GAP }} />}
      renderItem={({ item, index }) => (
        <FadeInView index={index}>
          <ShelfCard entry={item} showValue={showValue} onPress={() => openWatch(String(item.watch.id))} />
        </FadeInView>
      )}
      ListEmptyComponent={shelfEmpty}
    />
  );

  body =
    tab === 'wishlist' ? (
      gridOf(wishes, 'wishlist', true)
    ) : shelfView !== 'grid' && shelf.length > 0 ? (
      <View key="shelf-stage" style={styles.stageScreen}>
        {shelfHeader}
        <View
          style={styles.stage}
          onLayout={(e) => setStage({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        >
          {stage ? (
            <Animated.View key={shelfView} entering={FadeIn.duration(420)}>
              {shelfView === 'orbital' ? (
                <WatchDial
                  watches={showcaseWatches}
                  width={SCREEN_WIDTH}
                  height={stage.h}
                  onPressWatch={openWatch}
                  onLongPressWatch={sendPiece}
                />
              ) : (
                <WatchShowcase
                  watches={showcaseWatches}
                  width={SCREEN_WIDTH}
                  height={stage.h}
                  onPressWatch={openWatch}
                  onLongPressWatch={sendPiece}
                />
              )}
            </Animated.View>
          ) : null}
        </View>
      </View>
    ) : shelf.length > 0 ? (
      // "Grid" is presented as the watch box.
      <ScrollView key="shelf-box" contentContainerStyle={styles.gridList} showsVerticalScrollIndicator={false}>
        {shelfHeader}
        <WatchBox
          watches={showcaseWatches}
          width={SCREEN_WIDTH - GRID_H_PAD * 2}
          onPressWatch={openWatch}
          onLongPressWatch={sendPiece}
        />
      </ScrollView>
    ) : (
      gridOf(shelf, 'shelf', canSeeValue)
    );

  return (
    <Screen padded={false}>
      <ProfileTopBar onBack={() => router.back()} onMenu={menu} />
      {body}
    </Screen>
  );
}

function ShelfCard({ entry, showValue, onPress }: { entry: ShelfEntry; showValue: boolean; onPress: () => void }) {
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
        <WatchName brand={watch.brand} model={watch.model} />
        <View style={styles.shelfFoot}>
          <Text style={styles.shelfRef} numberOfLines={1}>
            {displayReference(watch.reference) ?? ''}
          </Text>
          {showValue && value > 0 ? <Text style={styles.shelfValue}>{formatCompactPriceRange(value)}</Text> : null}
        </View>
      </View>
    </PressableScale>
  );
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
  topBarTitle: { ...typography.heading, color: colors.textSecondary },

  tabs: { marginTop: spacing.md, marginHorizontal: spacing.lg, marginBottom: spacing.sm },
  valueStrip: { marginHorizontal: spacing.lg, marginTop: spacing.md },

  stageScreen: { flex: 1, paddingHorizontal: GRID_H_PAD },
  // Full-bleed: the presentations span the screen width.
  stage: { flex: 1, marginHorizontal: -GRID_H_PAD, marginBottom: spacing.md },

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
  shelfFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, gap: spacing.sm, minHeight: 18 },
  shelfRef: { ...typography.caption, fontSize: 11, color: colors.textMuted, flex: 1 },
  shelfValue: { ...typography.money, fontSize: 12, lineHeight: 16 },

});
