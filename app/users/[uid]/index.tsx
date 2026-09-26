import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Icon } from '@/components/Icon';
import { EmptyState } from '@/components/EmptyState';
import { PostCard } from '@/components/PostCard';
import { Screen } from '@/components/Screen';
import { WatchOrbit } from '@/components/WatchOrbit';
import { useAuth } from '@/hooks/useAuth';
import { useOrbitWatches } from '@/hooks/useOrbitWatches';
import { useUserPosts } from '@/hooks/useUserPosts';
import { fetchVisibleCollection } from '@/services/collection';
import { followUser, isFollowing, isMutualFollow, unfollowUser } from '@/services/follow';
import { fetchUserReviews } from '@/services/reviews';
import { getUserProfile } from '@/services/user';
import { fetchWatchesByIds } from '@/services/watches';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { CollectionItem, Review, UserProfile, Watch } from '@/types';

type Tab = 'shelf' | 'posts' | 'reviews';
type ShelfView = 'orbit' | 'grid';

const SCREEN_WIDTH = Dimensions.get('window').width;
const GRID_GAP = 10;
const GRID_H_PAD = 16;
const GRID_CELL_W = Math.floor((SCREEN_WIDTH - GRID_H_PAD * 2 - GRID_GAP) / 2);

type ShelfEntry = { item: CollectionItem; watch: Watch };

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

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

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [following, setFollowing] = useState<boolean | null>(null);
  const [followBusy, setFollowBusy] = useState(false);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [tab, setTab] = useState<Tab>('shelf');
  // Orbit is the first thing a visitor sees; the grid is one tap away.
  const [shelfView, setShelfView] = useState<ShelfView>('orbit');
  const [followerDelta, setFollowerDelta] = useState(0);
  const [shelfItems, setShelfItems] = useState<CollectionItem[]>([]);
  const [shelfWatches, setShelfWatches] = useState<Record<string, Watch>>({});
  const [shelfLoading, setShelfLoading] = useState(true);
  const [mutual, setMutual] = useState<boolean | null>(null);

  const { posts } = useUserPosts(uid);

  const isSelf = user?.uid === uid;

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    setLoading(true);
    getUserProfile(uid)
      .then((p) => { if (!cancelled) setProfile(p); })
      .finally(() => { if (!cancelled) setLoading(false); });
    fetchUserReviews(uid).then((r) => { if (!cancelled) setReviews(r); });

    setShelfLoading(true);
    fetchVisibleCollection(uid)
      .then(async (items) => {
        if (cancelled) return;
        setShelfItems(items);
        const uniqueWatchIds = [...new Set(items.map((i) => i.watchId))];
        if (uniqueWatchIds.length === 0) return;
        const watches = await fetchWatchesByIds(uniqueWatchIds);
        if (cancelled) return;
        const map: Record<string, Watch> = {};
        for (const w of watches) map[w.id] = w;
        setShelfWatches(map);
      })
      .finally(() => { if (!cancelled) setShelfLoading(false); });

    return () => { cancelled = true; };
  }, [uid]);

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
        // Prefer what the owner actually paid, then catalog market price,
        // then MSRP — so older zero-priced catalog rows still contribute
        // a real number when the owner filled in a purchase price.
        const v =
          e.item.purchasePriceUsd ??
          (e.watch.price.marketPriceUsd > 0 ? e.watch.price.marketPriceUsd : null) ??
          e.watch.price.msrp ??
          0;
        return s + v;
      }, 0),
    [shelf],
  );

  useEffect(() => {
    if (!user?.uid || !uid || isSelf) {
      setFollowing(null);
      setMutual(isSelf ? true : null);
      return;
    }
    let cancelled = false;
    isFollowing(user.uid, uid).then((v) => {
      if (!cancelled) setFollowing(v);
    });
    isMutualFollow(user.uid, uid).then((v) => {
      if (!cancelled) setMutual(v);
    });
    return () => { cancelled = true; };
  }, [user?.uid, uid, isSelf]);

  // When mutual flips on/off, re-fetch — RLS will now return (or hide) the shelf.
  useEffect(() => {
    if (!uid || mutual == null) return;
    let cancelled = false;
    setShelfLoading(true);
    fetchVisibleCollection(uid)
      .then(async (items) => {
        if (cancelled) return;
        setShelfItems(items);
        const uniqueWatchIds = [...new Set(items.map((i) => i.watchId))];
        if (uniqueWatchIds.length === 0) return;
        const watches = await fetchWatchesByIds(uniqueWatchIds);
        if (cancelled) return;
        const map: Record<string, Watch> = {};
        for (const w of watches) map[w.id] = w;
        setShelfWatches(map);
      })
      .finally(() => { if (!cancelled) setShelfLoading(false); });
    return () => { cancelled = true; };
  }, [uid, mutual]);

  async function toggleFollow() {
    if (!user || !profile || followBusy || isSelf) return;
    setFollowBusy(true);
    try {
      if (following) {
        await unfollowUser(user.uid, profile.uid);
        setFollowing(false);
        setFollowerDelta((d) => d - 1);
        setMutual(false);
      } else {
        await followUser(user.uid, {
          uid: profile.uid,
          username: profile.username,
          displayName: profile.displayName,
        });
        setFollowing(true);
        setFollowerDelta((d) => d + 1);
        // Recompute — mutual only flips on if the other side follows back.
        const nowMutual = await isMutualFollow(user.uid, profile.uid);
        setMutual(nowMutual);
      }
    } catch {
      Alert.alert('Error', 'Could not update follow.');
    } finally {
      setFollowBusy(false);
    }
  }

  if (loading) {
    return (
      <Screen padded={false}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.gold} />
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
            title="Profile not found"
            description="This collector does not exist or is no longer available."
          />
        </View>
      </Screen>
    );
  }

  const followers = Math.max(0, (profile.followersCount ?? 0) + followerDelta);
  const followingCount = profile.followingCount ?? 0;

  return (
    <Screen padded={false}>
      <ProfileTopBar onBack={() => router.back()} />

      {(() => {
        const header = (
          <View key="header">
            <View style={styles.headerCard}>
              <View style={styles.identityRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initials(profile.displayName)}</Text>
                </View>
                <View style={styles.identityMeta}>
                  <Text style={styles.displayName} numberOfLines={1}>
                    {profile.displayName}
                  </Text>
                  <Text style={styles.handle} numberOfLines={1}>
                    @{profile.username}
                  </Text>
                  {profile.location ? (
                    <View style={styles.locationRow}>
                      <Icon name="location-outline" size={11} color={colors.textMuted} />
                      <Text style={styles.locationText} numberOfLines={1}>
                        {profile.location}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {profile.bio ? (
                <Text style={styles.bio}>{profile.bio}</Text>
              ) : null}

              <View style={styles.statsRow}>
                <Pressable
                  onPress={() =>
                    router.push({ pathname: '/users/[uid]/followers', params: { uid: profile.uid } })
                  }
                  style={({ pressed }) => [styles.statBlock, pressed && styles.pressed]}
                >
                  <Text style={styles.statNum}>{formatCount(followers)}</Text>
                  <Text style={styles.statLabel}>Followers</Text>
                </Pressable>
                <View style={styles.statDivider} />
                <Pressable
                  onPress={() =>
                    router.push({ pathname: '/users/[uid]/following', params: { uid: profile.uid } })
                  }
                  style={({ pressed }) => [styles.statBlock, pressed && styles.pressed]}
                >
                  <Text style={styles.statNum}>{formatCount(followingCount)}</Text>
                  <Text style={styles.statLabel}>Following</Text>
                </Pressable>
                <View style={styles.statDivider} />
                <View style={styles.statBlock}>
                  <Text style={styles.statNum}>{formatCount(shelf.length)}</Text>
                  <Text style={styles.statLabel}>Watches</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statBlock}>
                  {isSelf || mutual ? (
                    <Text style={styles.statNum}>
                      {shelfValue > 0 ? formatCompactUsd(shelfValue) : '-'}
                    </Text>
                  ) : (
                    <View style={styles.statLockRow}>
                      <Icon name="lock-closed" size={13} color={colors.textMuted} />
                      <Text style={styles.statLockText}>Private</Text>
                    </View>
                  )}
                  <Text style={styles.statLabel}>Shelf value</Text>
                </View>
              </View>

              {!isSelf && following != null ? (
                <Pressable
                  onPress={toggleFollow}
                  disabled={followBusy}
                  style={({ pressed }) => [
                    styles.followBtn,
                    following && styles.followingBtn,
                    pressed && styles.pressed,
                    followBusy && styles.disabled,
                  ]}
                >
                  {followBusy ? (
                    <ActivityIndicator
                      size="small"
                      color={following ? colors.textPrimary : colors.textInverse}
                    />
                  ) : (
                    <>
                      <Icon
                        name={following ? 'checkmark' : 'person-add-outline'}
                        size={14}
                        color={following ? colors.textPrimary : colors.textInverse}
                      />
                      <Text
                        style={[
                          styles.followText,
                          following && styles.followingText,
                        ]}
                      >
                        {following ? 'Following' : 'Follow'}
                      </Text>
                    </>
                  )}
                </Pressable>
              ) : null}
            </View>

            <View style={styles.tabsRow}>
              {(['shelf', 'posts', 'reviews'] as const).map((t) => {
                const active = tab === t;
                const label = t === 'shelf' ? 'Shelf' : t === 'posts' ? 'Posts' : 'Reviews';
                const count =
                  t === 'shelf' ? shelf.length : t === 'posts' ? posts.length : reviews.length;
                return (
                  <Pressable
                    key={t}
                    onPress={() => setTab(t)}
                    style={[styles.tabBtn, active && styles.tabBtnActive]}
                  >
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                      {label}
                      {count > 0 ? `  ${count}` : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );

        if (tab === 'shelf') {
          const shelfHeader = (
            <View>
              {header}
              {shelf.length > 0 ? (
                <View style={styles.viewToggleRow}>
                  {(['orbit', 'grid'] as const).map((v) => {
                    const active = shelfView === v;
                    return (
                      <Pressable
                        key={v}
                        onPress={() => setShelfView(v)}
                        hitSlop={6}
                        style={[styles.viewToggleBtn, active && styles.tabBtnActive]}
                        accessibilityLabel={v === 'orbit' ? 'Orbit view' : 'Grid view'}
                      >
                        <Icon
                          name={v === 'orbit' ? 'planet-outline' : 'grid-outline'}
                          size={16}
                          color={active ? colors.goldMuted : colors.textMuted}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </View>
          );

          const shelfEmpty = shelfLoading ? (
            <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
              <ActivityIndicator color={colors.gold} />
            </View>
          ) : isSelf ? (
            <EmptyState
              title="Nothing on your shelf yet"
              description="Add watches from Explore or by photo to fill your shelf."
            />
          ) : mutual ? (
            <EmptyState
              title="Empty shelf"
              description="This collector hasn't added any watches yet."
            />
          ) : (
            <EmptyState
              title="Shelf is private"
              description={
                following
                  ? `${profile.displayName} needs to follow you back to share their shelf.`
                  : `Follow ${profile.displayName}. When you both follow each other, their shelf shows here.`
              }
            />
          );

          if (shelfView === 'orbit' && shelf.length > 0) {
            return (
              <ScrollView key="shelf-orbit" contentContainerStyle={styles.gridList}>
                {shelfHeader}
                <WatchOrbit
                  watches={orbitWatches}
                  avatarUri={profile.photoURL}
                  initials={initials(profile.displayName)}
                  width={SCREEN_WIDTH - GRID_H_PAD * 2}
                  onPressWatch={(watchId) =>
                    router.push({ pathname: '/watch/[id]', params: { id: watchId } })
                  }
                />
              </ScrollView>
            );
          }

          return (
            <FlatList
              key="shelf"
              data={shelf}
              keyExtractor={(e) => e.item.id}
              contentContainerStyle={styles.gridList}
              ListHeaderComponent={shelfHeader}
              numColumns={2}
              columnWrapperStyle={{ gap: GRID_GAP }}
              ItemSeparatorComponent={() => <View style={{ height: GRID_GAP }} />}
              renderItem={({ item }) => (
                <ShelfCard
                  entry={item}
                  onPress={() =>
                    router.push({ pathname: '/watch/[id]', params: { id: item.watch.id } })
                  }
                />
              )}
              ListEmptyComponent={shelfEmpty}
            />
          );
        }

        if (tab === 'posts') {
          return (
            <FlatList
              key="posts"
              data={posts}
              keyExtractor={(p) => p.id}
              contentContainerStyle={styles.list}
              ListHeaderComponent={header}
              renderItem={({ item }) => (
                <PostCard post={item} currentUserId={user?.uid ?? ''} />
              )}
              ListEmptyComponent={
                <EmptyState
                  title="No posts yet"
                  description="When this collector posts, it shows up here."
                />
              }
            />
          );
        }
        return (
          <FlatList
            key="reviews"
            data={reviews}
            keyExtractor={(r) => r.id}
            contentContainerStyle={styles.list}
            ListHeaderComponent={header}
            renderItem={({ item }) => <ReviewRow review={item} />}
            ListEmptyComponent={
              <EmptyState
                title="No reviews yet"
                description="Ratings and reviews will appear here as they add them."
              />
            }
          />
        );
      })()}
    </Screen>
  );
}

function ShelfCard({
  entry,
  onPress,
}: {
  entry: ShelfEntry;
  onPress: () => void;
}) {
  const { item, watch } = entry;
  const ownerPhoto = item.photos.find((p) => p.id === item.coverPhotoId) ?? item.photos[0];
  const imageUri = ownerPhoto?.uri ?? watch.community.communityPhotoUrl ?? null;
  const value =
    item.purchasePriceUsd ??
    (watch.price.marketPriceUsd > 0 ? watch.price.marketPriceUsd : null) ??
    watch.price.msrp ??
    0;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.shelfCard, pressed && styles.pressed]}
    >
      <View style={styles.shelfThumbWrap}>
        {imageUri ? (
          <Image
            source={{ uri: imageUri }}
            style={styles.shelfThumb}
            contentFit="cover"
            transition={150}
          />
        ) : (
          <View style={[styles.shelfThumb, styles.shelfThumbEmpty]}>
            <Icon name="watch-outline" size={22} color={colors.textMuted} />
          </View>
        )}
      </View>
      <View style={styles.shelfMeta}>
        <Text style={styles.shelfBrand} numberOfLines={1}>
          {watch.brand.toUpperCase()}
        </Text>
        <Text style={styles.shelfModel} numberOfLines={2}>
          {watch.model}
        </Text>
        <View style={styles.shelfFoot}>
          <Text style={styles.shelfRef} numberOfLines={1}>
            {watch.reference || 'Ref. -'}
          </Text>
          {value > 0 ? (
            <Text style={styles.shelfValue}>{formatCompactUsd(value)}</Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function formatCompactUsd(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${Math.round(n)}`;
}

function ProfileTopBar({ onBack }: { onBack: () => void }) {
  return (
    <View style={styles.topBar}>
      <Pressable
        onPress={onBack}
        style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        hitSlop={8}
      >
        <Icon name="chevron-back" size={22} color={colors.textPrimary} />
      </Pressable>
      <Text style={styles.topBarTitle}>Profile</Text>
      <View style={{ width: 40 }} />
    </View>
  );
}

function ReviewRow({ review }: { review: Review }) {
  return (
    <View style={styles.reviewCard}>
      <View style={styles.reviewHead}>
        <View style={styles.ratingPill}>
          <Icon name="star" size={11} color={colors.goldMuted} />
          <Text style={styles.ratingPillText}>{review.rating}/10</Text>
        </View>
        <Text style={styles.reviewTitle} numberOfLines={1}>
          {review.title}
        </Text>
      </View>
      {review.review ? (
        <Text style={styles.reviewBody} numberOfLines={3}>
          {review.review}
        </Text>
      ) : null}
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
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    ...typography.micro,
    color: colors.goldMuted,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md },
  gridList: {
    paddingHorizontal: GRID_H_PAD,
    paddingBottom: spacing.xxxl,
  },
  viewToggleRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  viewToggleBtn: {
    width: 34,
    height: 30,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statLockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 26,
  },
  statLockText: {
    ...typography.caption,
    color: colors.textMuted,
    fontFamily: 'Geist_600SemiBold',
    fontSize: 12,
    letterSpacing: 0.4,
  },
  shelfCard: {
    width: GRID_CELL_W,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
    ...shadows.sm,
  },
  shelfThumbWrap: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: colors.surfaceElevated,
  },
  shelfThumb: {
    width: '100%',
    height: '100%',
  },
  shelfThumbEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  shelfMeta: {
    padding: spacing.sm,
    gap: 3,
  },
  shelfBrand: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 10,
    color: colors.goldMuted,
    letterSpacing: 1,
  },
  shelfModel: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 15,
    lineHeight: 18,
    color: colors.textPrimary,
  },
  shelfFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginTop: 4,
  },
  shelfRef: {
    ...typography.micro,
    color: colors.textMuted,
    flexShrink: 1,
  },
  shelfValue: {
    fontFamily: 'Geist_700Bold',
    fontSize: 11,
    color: colors.goldMuted,
    letterSpacing: 0.3,
  },
  headerCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.sm,
  },
  identityRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 2,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: 'Geist_700Bold',
    fontSize: 22,
    color: colors.gold,
    letterSpacing: 1,
  },
  identityMeta: { flex: 1, gap: 2 },
  displayName: { ...typography.heading, color: colors.textPrimary },
  handle: { ...typography.caption, color: colors.textMuted },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4 },
  locationText: { ...typography.micro, color: colors.textMuted },
  bio: { ...typography.body, color: colors.textSecondary, lineHeight: 22 },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  statBlock: { flex: 1, alignItems: 'center', gap: 2 },
  statNum: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 22,
    color: colors.textPrimary,
  },
  statLabel: {
    ...typography.micro,
    color: colors.goldMuted,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    backgroundColor: colors.borderSubtle,
  },
  followBtn: {
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  followingBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  followText: {
    fontFamily: 'Geist_700Bold',
    fontSize: 13,
    color: colors.textInverse,
    letterSpacing: 0.5,
  },
  followingText: { color: colors.textPrimary },
  tabsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  tabBtn: {
    flex: 1,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: { backgroundColor: colors.goldWash, borderColor: colors.gold },
  tabText: {
    ...typography.caption,
    color: colors.textMuted,
    fontFamily: 'Geist_600SemiBold',
    letterSpacing: 0.4,
  },
  tabTextActive: { color: colors.goldMuted },
  reviewCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    gap: spacing.xs,
  },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.goldWash,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
  ratingPillText: {
    fontFamily: 'Geist_700Bold',
    fontSize: 11,
    color: colors.goldMuted,
    letterSpacing: 0.4,
  },
  reviewTitle: { ...typography.bodyStrong, color: colors.textPrimary, flex: 1 },
  reviewBody: { ...typography.caption, color: colors.textSecondary, lineHeight: 20 },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.6 },
});
