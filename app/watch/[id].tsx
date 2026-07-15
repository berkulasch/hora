import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ConfirmSheet, MessageSheet } from '@/components/ConfirmSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { RatingSheet } from '@/components/RatingSheet';
import { ReviewCard } from '@/components/ReviewCard';
import { ReviewSheet } from '@/components/ReviewSheet';
import { useAuth } from '@/hooks/useAuth';
import { useUserCollections } from '@/hooks/useUserCollections';
import { useWatch } from '@/hooks/useWatch';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  addToCollection,
  removeFromCollectionByWatchId,
} from '@/services/collection';
import {
  ensureLocalInitialized,
  getLocalCollection,
  getLocalWishlist,
  localAddToCollection,
  localAddToWishlist,
  localRemoveFromCollectionByWatchId,
  localRemoveFromWishlistByWatchId,
} from '@/services/localStore';
import {
  deleteReview,
  fetchMyReview,
  fetchReviewsForWatch,
  rateWatch,
  submitReview,
} from '@/services/reviews';
import {
  addToWishlist,
  removeFromWishlistByWatchId,
} from '@/services/wishlist';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { Review, UserCollection, Watch } from '@/types';
import { formatPrice } from '@/utils/format';
import { getErrorMessage } from '@/utils/errorMessage';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const HERO_HEIGHT = Math.round(SCREEN_HEIGHT * 0.40);

const ICON_MAP: Record<string, keyof typeof Ionicons.glyphMap> = {
  watch: 'watch-outline',
  star: 'star-outline',
  diamond: 'diamond-outline',
  ring: 'ellipse-outline',
  crown: 'trophy-outline',
};

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function WatchDetailScreen() {
  const params = useLocalSearchParams();
  const { id } = params as { id: string };
  const router = useRouter();
  const { user } = useAuth();
  const { items: userCollections } = useUserCollections();
  const { watch, loading, refresh: refreshWatch } = useWatch(id);
  const [inCollection, setInCollection] = useState(false);
  const [inWishlist, setInWishlist] = useState(false);
  const [busy, setBusy] = useState<'collection' | 'wishlist' | null>(null);
  const [showSheet, setShowSheet] = useState(false);
  const [sheetSelected, setSheetSelected] = useState<string | null>(null);
  const [pendingCreateReturn, setPendingCreateReturn] = useState(false);
  const collectionsSnapshot = useRef<string[]>([]);

  const [myReview, setMyReview] = useState<Review | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [ratingSheetOpen, setRatingSheetOpen] = useState(false);
  const [reviewSheetOpen, setReviewSheetOpen] = useState(false);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [deleteReviewTarget, setDeleteReviewTarget] = useState<Review | null>(null);
  const [reviewErrorMessage, setReviewErrorMessage] = useState<string | null>(null);

  const writtenReviews = useMemo(
    () => reviews.filter((r) => r.review.trim().length > 0),
    [reviews],
  );

  const refreshReviewData = useCallback(async () => {
    if (!id) return;
    const [mine, all] = await Promise.all([
      user ? fetchMyReview(user.uid, id) : Promise.resolve(null),
      fetchReviewsForWatch(id),
    ]);
    setMyReview(mine);
    setReviews(all);
    await refreshWatch();
  }, [id, user, refreshWatch]);

  useEffect(() => {
    if (!id) return;
    fetchReviewsForWatch(id).then(setReviews).catch(() => {});
  }, [id]);

  useEffect(() => {
    if (!id || !user) {
      setMyReview(null);
      return;
    }
    fetchMyReview(user.uid, id).then(setMyReview).catch(() => {});
  }, [id, user]);

  const refreshFlags = useCallback(async () => {
    if (!id) return;
    if (!isSupabaseConfigured) {
      await ensureLocalInitialized();
      setInCollection(getLocalCollection().some((i) => i.watchId === id));
      setInWishlist(getLocalWishlist().some((i) => i.watchId === id));
      return;
    }
    if (!user) {
      setInCollection(false);
      setInWishlist(false);
      return;
    }
    try {
      const [collRes, wishRes] = await Promise.all([
        supabase
          .from('collection_items')
          .select('id')
          .eq('user_id', user.uid)
          .eq('watch_id', id)
          .limit(1),
        supabase
          .from('wishlist_items')
          .select('id')
          .eq('user_id', user.uid)
          .eq('watch_id', id)
          .limit(1),
      ]);
      setInCollection((collRes.data ?? []).length > 0);
      setInWishlist((wishRes.data ?? []).length > 0);
    } catch {
      setInCollection(false);
      setInWishlist(false);
    }
  }, [user, id]);

  useEffect(() => {
    if (!id) return;
    refreshFlags();
  }, [id, refreshFlags]);

  useFocusEffect(
    useCallback(() => {
      if (!pendingCreateReturn) return;
      setPendingCreateReturn(false);
      const prevIds = new Set(collectionsSnapshot.current);
      const newCol = userCollections.find((c) => !prevIds.has(c.id));
      setSheetSelected(newCol ? newCol.id : null);
      setShowSheet(true);
    }, [pendingCreateReturn, userCollections]),
  );

  function handleCollectionPress() {
    if (inCollection) {
      doRemove();
    } else {
      setSheetSelected(null);
      setShowSheet(true);
    }
  }

  async function doRemove() {
    if (!id) return;
    setBusy('collection');
    try {
      if (!isSupabaseConfigured) {
        await localRemoveFromCollectionByWatchId(id);
        Alert.alert('Removed', 'Watch removed from your collection.');
      } else {
        if (!user) return;
        await removeFromCollectionByWatchId(user.uid, id);
      }
      await refreshFlags();
      await refreshWatch();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not remove from collection.');
    } finally {
      setBusy(null);
    }
  }

  async function doAdd(collectionId: string | null) {
    if (!id) return;
    setShowSheet(false);
    setBusy('collection');
    try {
      if (!isSupabaseConfigured) {
        await localAddToCollection(id, collectionId);
      } else {
        if (!user) return;
        await addToCollection(user.uid, id, collectionId);
      }
      await refreshFlags();
      await refreshWatch();
      router.push('/(tabs)/collection');
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not add to collection.');
    } finally {
      setBusy(null);
    }
  }

  async function toggleWishlist() {
    if (!id) return;
    setBusy('wishlist');
    try {
      if (!isSupabaseConfigured) {
        if (inWishlist) {
          await localRemoveFromWishlistByWatchId(id);
          Alert.alert('Removed', 'Watch removed from your wishlist.');
        } else {
          await localAddToWishlist(id);
          Alert.alert('Added', 'Watch added to your wishlist.');
        }
        await refreshFlags();
        return;
      }
      if (!user) return;
      if (inWishlist) {
        await removeFromWishlistByWatchId(user.uid, id);
      } else {
        await addToWishlist(user.uid, id);
      }
      await refreshFlags();
      await refreshWatch();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not update wishlist.');
    } finally {
      setBusy(null);
    }
  }

  async function handleRateSubmit(rating: number): Promise<{ ok: boolean; error?: string }> {
    if (!user || !id) return { ok: false, error: 'Sign in to rate this watch.' };
    setRatingBusy(true);
    try {
      await rateWatch(user.uid, id, rating);
      await refreshReviewData();
      setRatingSheetOpen(false);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: getErrorMessage(e, 'Could not save your rating.') };
    } finally {
      setRatingBusy(false);
    }
  }

  async function handleReviewSubmit(rating: number, text: string): Promise<{ ok: boolean; error?: string }> {
    if (!user || !id) return { ok: false, error: 'Sign in to review this watch.' };
    setReviewBusy(true);
    try {
      await submitReview(user.uid, id, { rating, review: text });
      await refreshReviewData();
      setReviewSheetOpen(false);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: getErrorMessage(e, 'Could not publish this review.') };
    } finally {
      setReviewBusy(false);
    }
  }

  async function handleDeleteReviewConfirmed() {
    if (!deleteReviewTarget) return;
    const target = deleteReviewTarget;
    setDeleteReviewTarget(null);
    try {
      await deleteReview(target.id);
      await refreshReviewData();
    } catch (e) {
      setReviewErrorMessage(getErrorMessage(e, 'Could not delete this review.'));
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  if (!watch) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFound}>Watch not found.</Text>
      </View>
    );
  }

  const heroPhotos = watch.community.communityPhotoUrl
    ? [watch.community.communityPhotoUrl]
    : [];

  // Ownership gates — all community contributions require the watch to be in the user's collection.
  const canContribute = inCollection;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* HERO */}
        <HeroSection
          photos={heroPhotos}
          onBack={() => router.back()}
          inWishlist={inWishlist}
          onWishlist={toggleWishlist}
          wishlistBusy={busy === 'wishlist'}
        />

        <View style={styles.body}>

          {/* WATCH HEADER */}
          <View style={styles.watchHeader}>
            <Text style={styles.brand}>{watch.brand.toUpperCase()}</Text>
            <Text style={styles.watchName}>
              {watch.collection && watch.model.includes(watch.collection)
                ? watch.model
                : [watch.collection, watch.model].filter(Boolean).join(' ')}
            </Text>
            <Text style={styles.reference}>Ref. {watch.reference}</Text>
          </View>

          {/* COMMUNITY STATS */}
          <View style={styles.statsRow}>
            <StatItem
              icon="star"
              value={watch.community.ratingAverage > 0 ? `${watch.community.ratingAverage.toFixed(1)}/10` : null}
              label="Rating"
            />
            <View style={styles.statDivider} />
            <StatItem
              icon="people-outline"
              value={String(watch.community.collectorsCount)}
              label="Collectors"
            />
            <View style={styles.statDivider} />
            <StatItem
              icon="heart-outline"
              value={String(watch.community.wishlistCount)}
              label="Wishlists"
            />
            <View style={styles.statDivider} />
            <StatItem
              icon="chatbubble-outline"
              value={String(watch.community.reviewCount)}
              label="Reviews"
            />
          </View>

          {/* PRIMARY ACTIONS */}
          {inCollection ? (
            <View style={styles.actionsRow}>
              <ActionBtn
                label="In Collection"
                icon="checkmark-circle"
                active
                onPress={handleCollectionPress}
                loading={busy === 'collection'}
              />
              <ActionBtn
                label="Upload Photo"
                icon="camera-outline"
                onPress={() => Alert.alert('Coming Soon', 'Photo uploads will be available soon.')}
              />
              <ActionBtn
                label={myReview ? 'Edit Review' : 'Write Review'}
                icon="create-outline"
                onPress={() => setReviewSheetOpen(true)}
              />
            </View>
          ) : (
            <View style={styles.actionsRow}>
              <ActionBtn
                label="Add to Collection"
                icon="add-circle-outline"
                primary
                onPress={handleCollectionPress}
                loading={busy === 'collection'}
              />
              <ActionBtn
                label={inWishlist ? 'In Wishlist' : 'Add to Wishlist'}
                icon={inWishlist ? 'heart' : 'heart-outline'}
                active={inWishlist}
                onPress={toggleWishlist}
                loading={busy === 'wishlist'}
              />
            </View>
          )}

          {/* OWNERSHIP GATE */}
          {!inCollection && (
            <View style={styles.ownershipGate}>
              <Ionicons name="lock-closed-outline" size={14} color={colors.textMuted} style={{ opacity: 0.6, marginTop: 1 }} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.ownershipGateTitle}>Community contributions require ownership</Text>
                <Text style={styles.ownershipGateSubtitle}>
                  Add this watch to your Collection to upload photos, write reviews and rate it.
                </Text>
              </View>
            </View>
          )}

          {/* ESTIMATED MARKET VALUE */}
          <View style={styles.marketValueCard}>
            <View style={styles.marketValueHeader}>
              <Ionicons name="trending-up-outline" size={13} color={colors.gold} />
              <Text style={styles.marketValueLabel}>Estimated Market Value</Text>
            </View>
            <View style={styles.marketValueDivider} />
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
              <Text
                style={styles.marketValuePrice}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                {formatPrice(watch.price.msrp, watch.price.currency)}
              </Text>
              <Text style={styles.marketValueCurrency}>{watch.price.currency ?? 'USD'}</Text>
            </View>
            <Text style={styles.marketValueCaption}>Based on MSRP and market data</Text>
          </View>

          {/* COMMUNITY PHOTOS */}
          <View style={styles.section}>
            <SectionHeader title="Community Photos" count={watch.community.photoCount} />
            <CommunityPhotosSection photos={heroPhotos} canContribute={canContribute} />
          </View>

          {/* RATINGS */}
          <View style={styles.section}>
            <SectionHeader title="Ratings" />
            <RatingsSection
              community={watch.community}
              canContribute={canContribute}
              myRating={myReview?.rating ?? 0}
              onRate={() => setRatingSheetOpen(true)}
            />
          </View>

          {/* SPECIFICATIONS */}
          <View style={styles.section}>
            <SectionHeader title="Specifications" />
            <SpecificationsSection watch={watch} />
          </View>

          {/* REVIEWS */}
          <View style={styles.section}>
            <SectionHeader
              title="Reviews"
              count={writtenReviews.length > 0 ? writtenReviews.length : undefined}
            />
            <RecentReviewsSection
              reviews={writtenReviews}
              canContribute={canContribute}
              currentUserId={user?.uid}
              onWriteReview={() => setReviewSheetOpen(true)}
              onEditReview={() => setReviewSheetOpen(true)}
              onDeleteReview={(r) => setDeleteReviewTarget(r)}
            />
          </View>

        </View>
      </ScrollView>

      <SelectCollectionSheet
        visible={showSheet}
        collections={userCollections}
        selected={sheetSelected}
        onSelect={setSheetSelected}
        onConfirm={doAdd}
        onClose={() => setShowSheet(false)}
        onCreateNew={() => {
          collectionsSnapshot.current = userCollections.map((c) => c.id);
          setPendingCreateReturn(true);
          setShowSheet(false);
          router.push('/collections/create');
        }}
      />

      <RatingSheet
        visible={ratingSheetOpen}
        initialRating={myReview?.rating ?? 0}
        loading={ratingBusy}
        onCancel={() => setRatingSheetOpen(false)}
        onSubmit={handleRateSubmit}
      />

      <ReviewSheet
        visible={reviewSheetOpen}
        initialRating={myReview?.rating ?? 0}
        initialText={myReview?.review ?? ''}
        editing={Boolean(myReview?.review)}
        loading={reviewBusy}
        onCancel={() => setReviewSheetOpen(false)}
        onSubmit={handleReviewSubmit}
      />

      <ConfirmSheet
        visible={deleteReviewTarget != null}
        title="Delete review?"
        message="This will remove your review from this watch. This action cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDeleteReviewConfirmed}
        onCancel={() => setDeleteReviewTarget(null)}
      />

      <MessageSheet
        visible={reviewErrorMessage != null}
        title="Error"
        message={reviewErrorMessage ?? undefined}
        onClose={() => setReviewErrorMessage(null)}
      />
    </View>
  );
}

// ─── Hero Section ─────────────────────────────────────────────────────────────

function HeroSection({
  photos,
  onBack,
  inWishlist,
  onWishlist,
  wishlistBusy,
}: {
  photos: string[];
  onBack: () => void;
  inWishlist: boolean;
  onWishlist: () => void;
  wishlistBusy: boolean;
}) {
  const [activeIndex, setActiveIndex] = useState(0);

  return (
    <View style={styles.heroContainer}>
      {photos.length > 0 ? (
        <FlatList
          horizontal
          pagingEnabled
          data={photos}
          keyExtractor={(_, i) => String(i)}
          renderItem={({ item }) => (
            <Image source={item} style={styles.heroImage} contentFit="cover" transition={200} />
          )}
          showsHorizontalScrollIndicator={false}
          scrollEnabled={photos.length > 1}
          onMomentumScrollEnd={(e) => {
            const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
            setActiveIndex(idx);
          }}
        />
      ) : (
        <View style={[styles.heroImage, styles.heroPlaceholder]}>
          <Ionicons name="camera-outline" size={48} color={colors.textMuted} />
        </View>
      )}

      <Pressable
        onPress={onBack}
        style={({ pressed }) => [styles.heroBack, pressed && styles.pressed]}
        hitSlop={8}
      >
        <Ionicons name="chevron-back" size={22} color={colors.goldMuted} />
      </Pressable>

      <View style={styles.heroRight}>
        <Pressable
          onPress={onWishlist}
          style={({ pressed }) => [
            styles.heroBtn,
            inWishlist && styles.heroBtnActive,
            pressed && styles.pressed,
          ]}
          hitSlop={8}
          disabled={wishlistBusy}
        >
          {wishlistBusy ? (
            <ActivityIndicator size="small" color={colors.gold} />
          ) : (
            <Ionicons
              name={inWishlist ? 'heart' : 'heart-outline'}
              size={19}
              color={inWishlist ? colors.gold : colors.goldMuted}
            />
          )}
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.heroBtn, pressed && styles.pressed]}
          hitSlop={8}
          onPress={() => Alert.alert('Options', 'More options coming soon.')}
        >
          <Ionicons name="ellipsis-horizontal" size={19} color={colors.goldMuted} />
        </Pressable>
      </View>

      {photos.length > 1 && (
        <View style={styles.photoCounter}>
          <Text style={styles.photoCounterText}>{activeIndex + 1} / {photos.length}</Text>
        </View>
      )}
    </View>
  );
}

// ─── Stat Item ────────────────────────────────────────────────────────────────

function StatItem({
  icon,
  value,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  value: string | null;
  label: string;
}) {
  return (
    <View style={styles.statItem}>
      <View style={styles.statValueRow}>
        <Ionicons name={icon} size={18} color={colors.gold} />
        {value !== null && <Text style={styles.statValue}>{value}</Text>}
      </View>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// ─── Action Button ────────────────────────────────────────────────────────────

function ActionBtn({
  label,
  icon,
  primary = false,
  active = false,
  onPress,
  loading = false,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  primary?: boolean;
  active?: boolean;
  onPress: () => void;
  loading?: boolean;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.actionBtn,
        primary && styles.actionBtnPrimary,
        active && styles.actionBtnActive,
        pressed && styles.pressed,
      ]}
      onPress={onPress}
      disabled={loading}
    >
      {loading ? (
        <ActivityIndicator size="small" color={primary ? colors.textInverse : colors.gold} />
      ) : (
        <>
          <Ionicons
            name={icon}
            size={20}
            color={primary ? colors.textInverse : active ? colors.gold : colors.textMuted}
          />
          <Text
            style={[
              styles.actionBtnLabel,
              primary && styles.actionBtnLabelPrimary,
              active && styles.actionBtnLabelActive,
            ]}
            numberOfLines={1}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

// ─── Section Header ───────────────────────────────────────────────────────────

function SectionHeader({ title, count }: { title: string; count?: number }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionTitleRow}>
        <View style={styles.sectionAccent} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {count != null && count > 0 && (
        <View style={styles.sectionBadge}>
          <Text style={styles.sectionBadgeText}>{count}</Text>
        </View>
      )}
    </View>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────

function EmptyState({
  icon,
  title,
  subtitle,
  actionLabel,
  actionIcon,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  actionLabel?: string;
  actionIcon?: keyof typeof Ionicons.glyphMap;
  onAction?: () => void;
}) {
  return (
    <View style={styles.emptyState}>
      <Ionicons name={icon} size={28} color={colors.textMuted} style={{ opacity: 0.45 }} />
      <View style={styles.emptyStateText}>
        <Text style={styles.emptyStateTitle}>{title}</Text>
        <Text style={styles.emptyStateSubtitle}>{subtitle}</Text>
      </View>
      {actionLabel != null && actionIcon != null && onAction != null && (
        <Pressable
          style={({ pressed }) => [styles.emptyStateBtn, pressed && styles.pressed]}
          onPress={onAction}
        >
          <Ionicons name={actionIcon} size={13} color={colors.gold} />
          <Text style={styles.emptyStateBtnText}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

// ─── Community Photos Section ─────────────────────────────────────────────────

function CommunityPhotosSection({ photos, canContribute }: { photos: string[]; canContribute: boolean }) {
  if (photos.length === 0) {
    return (
      <EmptyState
        icon="camera-outline"
        title="No community photos yet"
        subtitle={
          canContribute
            ? 'Be the first to share a photo of this watch.'
            : 'Photos shared by collectors will appear here.'
        }
        {...(canContribute && {
          actionLabel: 'Upload Photo',
          actionIcon: 'camera-outline' as const,
          onAction: () => Alert.alert('Coming Soon', 'Photo uploads will be available soon.'),
        })}
      />
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.galleryContent}
      style={styles.galleryScroll}
    >
      {photos.map((url, i) => (
        <Pressable key={i} style={({ pressed }) => [pressed && styles.pressed]}>
          <Image source={url} style={styles.galleryThumb} contentFit="cover" transition={150} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

// ─── Ratings Section ──────────────────────────────────────────────────────────

function RatingsSection({
  community,
  canContribute,
  myRating,
  onRate,
}: {
  community: Watch['community'];
  canContribute: boolean;
  myRating: number;
  onRate: () => void;
}) {
  if (community.ratingCount === 0) {
    return (
      <EmptyState
        icon="star-outline"
        title="No ratings yet"
        subtitle={
          canContribute
            ? 'Be the first collector to rate this watch.'
            : 'Ratings from collectors will appear here.'
        }
        {...(canContribute && {
          actionLabel: 'Rate Watch',
          actionIcon: 'star-outline' as const,
          onAction: onRate,
        })}
      />
    );
  }

  const avg = community.ratingAverage;
  const total = community.ratingCount;
  const dist = community.ratingDistribution;

  return (
    <View style={styles.ratingsCard}>
      <View style={styles.ratingsSummaryRow}>
        <View style={styles.ratingsAvgBlock}>
          <Text style={styles.ratingsAvgNum}>
            {avg.toFixed(1)}
            <Text style={styles.ratingsAvgSuffix}> / 10</Text>
          </Text>
          <Text style={styles.ratingsCountText}>
            {total} rating{total !== 1 ? 's' : ''}
          </Text>
        </View>
        <View style={styles.ratingBarsBlock}>
          {([10, 9, 8, 7, 6, 5, 4, 3, 2, 1] as const).map((score) => {
            const count = dist[score];
            const pct = total > 0 ? count / total : 0;
            return (
              <View key={score} style={styles.ratingBarRow}>
                <Text style={styles.ratingBarLabel}>{score}</Text>
                <View style={styles.ratingBarTrack}>
                  <View
                    style={{
                      height: '100%',
                      backgroundColor: colors.gold,
                      borderRadius: 2,
                      width: `${Math.round(pct * 100)}%`,
                    }}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {canContribute && (
        <Pressable
          onPress={onRate}
          style={({ pressed }) => [styles.myRatingRow, pressed && styles.pressed]}
        >
          <Ionicons name={myRating > 0 ? 'star' : 'star-outline'} size={14} color={colors.gold} />
          <Text style={styles.myRatingText}>
            {myRating > 0 ? `Your rating: ${myRating} / 10` : 'Rate this watch'}
          </Text>
          <Text style={styles.myRatingEdit}>{myRating > 0 ? 'Edit' : 'Rate'}</Text>
        </Pressable>
      )}
    </View>
  );
}

// ─── Specifications Section ───────────────────────────────────────────────────

function SpecificationsSection({ watch }: { watch: Watch }) {
  const specs: Array<{ label: string; value: string }> = [];

  if (watch.specifications.movementType)
    specs.push({ label: 'Movement', value: watch.specifications.movementType });
  if (watch.specifications.caliber)
    specs.push({ label: 'Caliber', value: watch.specifications.caliber });
  if (watch.specifications.diameter)
    specs.push({ label: 'Case size', value: `${watch.specifications.diameter} mm` });
  if (watch.specifications.caseMaterial)
    specs.push({ label: 'Case material', value: watch.specifications.caseMaterial });
  if (watch.specifications.crystal)
    specs.push({ label: 'Crystal', value: watch.specifications.crystal });
  if (watch.specifications.dialColor)
    specs.push({ label: 'Dial', value: watch.specifications.dialColor });
  if (watch.specifications.bracelet)
    specs.push({ label: 'Bracelet', value: watch.specifications.bracelet });
  if (watch.specifications.waterResistance)
    specs.push({ label: 'Water resistance', value: `${watch.specifications.waterResistance} m` });
  if (watch.specifications.powerReserve)
    specs.push({ label: 'Power reserve', value: `${watch.specifications.powerReserve} h` });

  if (specs.length === 0) return null;

  return (
    <View style={styles.specSheet}>
      <View style={styles.specSheetAccent} />
      {specs.map((spec, index) => (
        <View key={spec.label}>
          <View style={styles.specRow}>
            <Text style={styles.specLabel}>{spec.label}</Text>
            <Text style={styles.specValue} numberOfLines={2}>
              {spec.value}
            </Text>
          </View>
          {index < specs.length - 1 ? <View style={styles.specDivider} /> : null}
        </View>
      ))}
    </View>
  );
}

// ─── Recent Reviews Section ───────────────────────────────────────────────────

function RecentReviewsSection({
  reviews,
  canContribute,
  currentUserId,
  onWriteReview,
  onEditReview,
  onDeleteReview,
}: {
  reviews: Review[];
  canContribute: boolean;
  currentUserId: string | undefined;
  onWriteReview: () => void;
  onEditReview: () => void;
  onDeleteReview: (review: Review) => void;
}) {
  if (reviews.length === 0) {
    return (
      <EmptyState
        icon="chatbubble-outline"
        title="No reviews yet"
        subtitle={
          canContribute
            ? 'Be the first to review this watch.'
            : 'Reviews from collectors will appear here.'
        }
        {...(canContribute && {
          actionLabel: 'Write Review',
          actionIcon: 'create-outline' as const,
          onAction: onWriteReview,
        })}
      />
    );
  }

  return (
    <View style={{ gap: spacing.sm }}>
      {reviews.map((review) => {
        const isOwn = review.userId === currentUserId;
        return (
          <ReviewCard
            key={review.id}
            review={review}
            currentUserId={currentUserId}
            onEdit={isOwn ? onEditReview : undefined}
            onDelete={isOwn ? () => onDeleteReview(review) : undefined}
          />
        );
      })}
    </View>
  );
}

// ─── Select Collection Sheet ──────────────────────────────────────────────────

function SelectCollectionSheet({
  visible,
  collections,
  selected,
  onSelect,
  onConfirm,
  onClose,
  onCreateNew,
}: {
  visible: boolean;
  collections: UserCollection[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  onConfirm: (collectionId: string | null) => void;
  onClose: () => void;
  onCreateNew: () => void;
}) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={sheet.overlay} onPress={onClose} />
      <View style={sheet.container}>
        <View style={sheet.handle} />
        <Text style={sheet.title}>Add to Collection</Text>
        <Text style={sheet.subtitle}>
          Always added to All Watches. Optionally place in a group.
        </Text>

        <ScrollView style={sheet.list} showsVerticalScrollIndicator={false}>
          <Pressable
            style={[sheet.option, selected === null && sheet.optionActive]}
            onPress={() => onSelect(null)}
          >
            <View style={[sheet.optionIcon, { backgroundColor: colors.surfaceElevated }]}>
              <Ionicons name="apps-outline" size={16} color={colors.textMuted} />
            </View>
            <Text style={sheet.optionName}>All Watches</Text>
            {selected === null && (
              <Ionicons name="checkmark-circle" size={20} color={colors.gold} />
            )}
          </Pressable>

          {collections.map((c) => (
            <Pressable
              key={c.id}
              style={[sheet.option, selected === c.id && sheet.optionActive]}
              onPress={() => onSelect(c.id)}
            >
              <View style={[sheet.optionIcon, { backgroundColor: c.color + '22' }]}>
                <Ionicons
                  name={ICON_MAP[c.icon] ?? 'watch-outline'}
                  size={16}
                  color={c.color}
                />
              </View>
              <Text style={sheet.optionName}>{c.name}</Text>
              {selected === c.id && (
                <Ionicons name="checkmark-circle" size={20} color={colors.gold} />
              )}
            </Pressable>
          ))}

          <Pressable
            style={({ pressed }) => [sheet.createRow, pressed && styles.pressed]}
            onPress={onCreateNew}
          >
            <Ionicons name="add-circle-outline" size={18} color={colors.gold} />
            <Text style={sheet.createText}>Create New Collection</Text>
          </Pressable>
        </ScrollView>

        <View style={sheet.footer}>
          <PrimaryButton label="Add to My Collection" onPress={() => onConfirm(selected)} />
        </View>
      </View>
    </Modal>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { paddingBottom: spacing.xxxl },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  notFound: { ...typography.body, color: colors.textMuted },
  pressed: { opacity: 0.7 },
  body: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, gap: spacing.xl },
  section: { gap: spacing.md },

  // Hero
  heroContainer: { position: 'relative', backgroundColor: colors.surfaceElevated },
  heroImage: { width: SCREEN_WIDTH, height: HERO_HEIGHT },
  heroPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  heroBack: {
    position: 'absolute',
    top: 56,
    left: spacing.lg,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceOverlay,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  heroRight: {
    position: 'absolute',
    top: 56,
    right: spacing.lg,
    flexDirection: 'row',
    gap: spacing.sm,
  },
  heroBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceOverlay,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  heroBtnActive: {
    backgroundColor: colors.goldSubtle,
    borderColor: colors.goldMuted,
  },
  photoCounter: {
    position: 'absolute',
    bottom: spacing.md,
    right: spacing.md,
    backgroundColor: colors.surfaceOverlay,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.pill,
    ...shadows.sm,
  },
  photoCounterText: { ...typography.micro, color: colors.goldMuted, letterSpacing: 0.4 },

  // Watch header
  watchHeader: { gap: 4 },
  brand: { ...typography.micro, color: colors.gold, textTransform: 'uppercase', letterSpacing: 1.5 },
  watchName: { ...typography.title, color: colors.textPrimary, fontSize: 19, lineHeight: 25 },
  reference: { ...typography.caption, color: colors.textMuted },

  // Community stats row
  statsRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  statItem: { flex: 1, alignItems: 'center', paddingVertical: spacing.xl, paddingHorizontal: spacing.xs, gap: 7 },
  statValueRow: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 24 },
  statDivider: { width: 1, backgroundColor: colors.border },
  statValue: { ...typography.bodyStrong, color: colors.textPrimary, fontSize: 15 },
  statLabel: { ...typography.micro, color: colors.textMuted, fontSize: 10, letterSpacing: 0.2 },

  // Actions row
  actionsRow: { flexDirection: 'row', gap: spacing.sm },
  actionBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 76,
  },
  actionBtnPrimary: { backgroundColor: colors.gold, borderColor: colors.gold },
  actionBtnActive: { borderColor: colors.goldBorder, backgroundColor: colors.goldSubtle },
  actionBtnLabel: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  actionBtnLabelPrimary: { color: colors.textInverse, fontWeight: '700' },
  actionBtnLabelActive: { color: colors.gold },

  // Market value card
  marketValueCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  marketValueHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  marketValueLabel: {
    ...typography.micro,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  marketValueDivider: { height: 1, backgroundColor: colors.gold, opacity: 0.25 },
  marketValuePrice: { ...typography.display, color: colors.textPrimary, fontSize: 20, flex: 1 },
  marketValueCurrency: { ...typography.caption, color: colors.textMuted, flexShrink: 0 },
  marketValueCaption: { ...typography.micro, color: colors.textMuted, marginTop: spacing.xs },

  // Section header
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  sectionAccent: {
    width: 3,
    height: 18,
    borderRadius: 2,
    backgroundColor: colors.gold,
  },
  sectionTitle: { ...typography.heading, color: colors.textPrimary },
  sectionBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.pill,
  },
  sectionBadgeText: { ...typography.micro, color: colors.textMuted, fontSize: 10, letterSpacing: 0 },

  // Community photo gallery
  galleryScroll: { marginHorizontal: -spacing.lg },
  galleryContent: { paddingHorizontal: spacing.lg },
  galleryThumb: {
    width: 110,
    height: 110,
    borderRadius: radius.md,
    marginRight: spacing.sm,
    backgroundColor: colors.surfaceElevated,
  },

  // Empty state (vertical, centered)
  emptyState: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyStateText: { alignItems: 'center', gap: spacing.xs },
  emptyStateTitle: { ...typography.bodyStrong, color: colors.textPrimary },
  emptyStateSubtitle: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  emptyStateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyStateBtnText: { ...typography.caption, color: colors.gold },

  // Ownership gate
  ownershipGate: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  ownershipGateTitle: { ...typography.caption, color: colors.textPrimary, fontWeight: '500' },
  ownershipGateSubtitle: { ...typography.micro, color: colors.textMuted, letterSpacing: 0, lineHeight: 16 },

  // Ratings card
  ratingsCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  ratingsSummaryRow: { flexDirection: 'row', gap: spacing.lg, alignItems: 'center' },
  ratingsAvgBlock: { alignItems: 'center', gap: 6, minWidth: 70 },
  ratingsAvgNum: { ...typography.display, color: colors.textPrimary, fontSize: 36 },
  ratingsAvgSuffix: { ...typography.body, color: colors.textMuted, fontSize: 14 },
  ratingsCountText: { ...typography.micro, color: colors.textMuted, letterSpacing: 0 },
  ratingBarsBlock: { flex: 1, gap: 5 },
  ratingBarRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  ratingBarLabel: {
    ...typography.micro,
    color: colors.textMuted,
    width: 14,
    textAlign: 'right',
    letterSpacing: 0,
  },
  ratingBarTrack: {
    flex: 1,
    height: 4,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 2,
    overflow: 'hidden',
  },
  myRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  myRatingText: { ...typography.caption, color: colors.textPrimary, flex: 1 },
  myRatingEdit: { ...typography.caption, color: colors.gold, fontWeight: '600' },

  // Spec datasheet
  specSheet: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    overflow: 'hidden',
    ...shadows.sm,
  },
  specSheetAccent: {
    height: 2,
    backgroundColor: colors.gold,
  },
  specRow: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md + 2,
    gap: 4,
  },
  specDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginLeft: spacing.lg,
  },
  specLabel: {
    ...typography.label,
    color: colors.goldMuted,
    letterSpacing: 1.4,
  },
  specValue: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    fontSize: 15,
    lineHeight: 21,
  },
});

const sheet = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  container: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxxl,
    maxHeight: '80%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  title: { ...typography.heading, color: colors.textPrimary, marginBottom: spacing.xs },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.lg },
  list: { flexGrow: 0 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
    backgroundColor: colors.bg,
  },
  optionActive: { borderColor: colors.gold, backgroundColor: colors.surfaceElevated },
  optionIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionName: { ...typography.body, color: colors.textPrimary, flex: 1 },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  createText: { ...typography.body, color: colors.gold },
  footer: { marginTop: spacing.md },
});
