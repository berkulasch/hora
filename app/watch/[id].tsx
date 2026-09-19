import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Icon, IconName } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ReviewEditorModal } from '@/components/ReviewEditorModal';
import { useAuth } from '@/hooks/useAuth';
import { useHiddenContent } from '@/hooks/useHiddenContent';
import { useUserCollections } from '@/hooks/useUserCollections';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  findCollectionItemForWatch,
  removeFromCollectionByWatchId,
  setSelectedCommunityPhoto,
} from '@/services/collection';
import { fetchCommunityPhotosForWatch } from '@/services/communityPhotos';
import { reportContent } from '@/services/moderation';
import {
  ensureLocalInitialized,
  getLocalCollection,
  getLocalWishlist,
  localAddToCollection,
  localAddToWishlist,
  localRemoveFromCollectionByWatchId,
  localRemoveFromWishlistByWatchId,
} from '@/services/localStore';
import { setUserPriceOnCatalogWatch } from '@/services/submitWatchCatalog';
import { fetchReviewsForWatch } from '@/services/reviews';
import { fetchUserRating, rateWatch, removeRating } from '@/services/watchRatings';
import { fetchWatch } from '@/services/watches';
import {
  addToWishlist,
  removeFromWishlistByWatchId,
} from '@/services/wishlist';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { CollectionItem, CommunityPhoto, UserCollection, Watch, Review } from '@/types';
import { formatPrice } from '@/utils/format';
import { resolveWatchCoverUri } from '@/utils/watchCover';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const HERO_HEIGHT = Math.round(SCREEN_HEIGHT * 0.40);

const ICON_MAP: Record<string, IconName> = {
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
  const { hiddenSet, hide } = useHiddenContent();
  const [watch, setWatch] = useState<Watch | null>(null);
  const [loading, setLoading] = useState(true);
  const [inCollection, setInCollection] = useState(false);
  const [inWishlist, setInWishlist] = useState(false);
  const [busy, setBusy] = useState<'collection' | 'wishlist' | null>(null);
  const [showSheet, setShowSheet] = useState(false);
  const [sheetSelected, setSheetSelected] = useState<string | null>(null);
  const [pendingCreateReturn, setPendingCreateReturn] = useState(false);
  const collectionsSnapshot = useRef<string[]>([]);
  const [myRating, setMyRating] = useState<number | null>(null);
  const [rateOpen, setRateOpen] = useState(false);
  const [rateBusy, setRateBusy] = useState(false);
  const [priceOpen, setPriceOpen] = useState(false);
  const [priceBusy, setPriceBusy] = useState(false);
  const [communityPhotos, setCommunityPhotos] = useState<CommunityPhoto[]>([]);
  const [myCollectionItem, setMyCollectionItem] = useState<CollectionItem | null>(null);
  const [viewerPhoto, setViewerPhoto] = useState<CommunityPhoto | null>(null);
  const [settingCover, setSettingCover] = useState(false);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewOpen, setReviewOpen] = useState(false);

  const refreshReviews = useCallback(() => {
    if (!id) return;
    fetchReviewsForWatch(id).then(setReviews).catch(() => {});
  }, [id]);

  useEffect(() => {
    refreshReviews();
  }, [refreshReviews]);

  const myReview = user ? (reviews.find((r) => r.userId === user.uid) ?? null) : null;

  const refreshCommunityPhotos = useCallback(() => {
    if (!id) return;
    // Includes the viewer's own not-yet-approved submissions alongside
    // everyone's approved ones — the gallery and the header count both derive
    // from this exact same fetch, so they can never disagree with each other.
    fetchCommunityPhotosForWatch(id, user?.uid)
      .then(setCommunityPhotos)
      .catch(() => {});
  }, [id, user?.uid]);

  useEffect(() => {
    refreshCommunityPhotos();
  }, [refreshCommunityPhotos]);

  // Refetch on focus too — Add by Photo happens on a different screen, so
  // returning here (e.g. after "Add to Catalog") shows the new photo
  // immediately, with no app restart or manual refresh needed.
  useFocusEffect(refreshCommunityPhotos);

  const refreshFlags = useCallback(async () => {
    if (!id) return;
    if (!isSupabaseConfigured) {
      await ensureLocalInitialized();
      setInCollection(getLocalCollection().some((i) => i.watchId === id));
      setInWishlist(getLocalWishlist().some((i) => i.watchId === id));
      setMyCollectionItem(null);
      return;
    }
    if (!user) {
      setInCollection(false);
      setInWishlist(false);
      setMyCollectionItem(null);
      return;
    }
    try {
      // Fetching the full item (not just an existence check) gives us its
      // cover-photo fields too, so the hero and My Collection card resolve
      // the same cover from the same data — see resolveWatchCoverUri.
      const [item, wishRes] = await Promise.all([
        findCollectionItemForWatch(user.uid, id),
        supabase
          .from('wishlist_items')
          .select('id')
          .eq('user_id', user.uid)
          .eq('watch_id', id)
          .limit(1),
      ]);
      setInCollection(Boolean(item));
      setMyCollectionItem(item);
      setInWishlist((wishRes.data ?? []).length > 0);
    } catch {
      setInCollection(false);
      setInWishlist(false);
      setMyCollectionItem(null);
    }
  }, [user, id]);

  useEffect(() => {
    let cancelled = false;
    if (!id) return;
    setLoading(true);
    fetchWatch(id)
      .then((w) => {
        if (!cancelled) setWatch(w);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    refreshFlags();
    return () => {
      cancelled = true;
    };
  }, [id, refreshFlags]);

  useEffect(() => {
    if (!user?.uid || !id || !isSupabaseConfigured) return;
    let cancelled = false;
    fetchUserRating(user.uid, id).then((r) => {
      if (!cancelled) setMyRating(r);
    });
    return () => { cancelled = true; };
  }, [user?.uid, id]);

  async function submitRating(value: number) {
    if (!user || !id) return;
    setRateBusy(true);
    try {
      await rateWatch(user.uid, id, value);
      setMyRating(value);
      const fresh = await fetchWatch(id);
      if (fresh) setWatch(fresh);
      setRateOpen(false);
    } catch (e) {
      Alert.alert('Could not save rating', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setRateBusy(false);
    }
  }

  async function submitMarketPrice(priceUsd: number) {
    if (!user || !id) return;
    setPriceBusy(true);
    try {
      const updated = await setUserPriceOnCatalogWatch(id, priceUsd, watch?.price.currency ?? 'USD');
      setWatch(updated);
      setPriceOpen(false);
    } catch (e) {
      Alert.alert('Could not save price', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setPriceBusy(false);
    }
  }

  async function clearRating() {
    if (!user || !id || myRating == null) return;
    setRateBusy(true);
    try {
      await removeRating(user.uid, id);
      setMyRating(null);
      const fresh = await fetchWatch(id);
      if (fresh) setWatch(fresh);
      setRateOpen(false);
    } catch (e) {
      Alert.alert('Could not remove rating', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setRateBusy(false);
    }
  }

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
        Alert.alert('Removed', 'Watch removed from your shelf.');
      } else {
        if (!user) return;
        await removeFromCollectionByWatchId(user.uid, id);
      }
      await refreshFlags();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not remove from shelf.');
    } finally {
      setBusy(null);
    }
  }

  async function doAdd(collectionId: string | null) {
    if (!id) return;
    setShowSheet(false);
    // Local (Supabase-not-configured) dev/offline path keeps the direct add
    // since there is no storage backing to upload a photo to; the production
    // path always routes through the photo-capture flow before anything is
    // written — the shelf is your watches, not the catalog.
    if (!isSupabaseConfigured) {
      setBusy('collection');
      try {
        await localAddToCollection(id, collectionId);
        await refreshFlags();
        router.push('/(tabs)/collection');
      } catch (e) {
        Alert.alert('Error', e instanceof Error ? e.message : 'Could not add to collection.');
      } finally {
        setBusy(null);
      }
      return;
    }
    // First adds always go through identification — see the same rule in
     // Explore's toggleCollection. The known-watchId shortcut is reserved for
     // adding another photo to a watch already on the shelf, not for the
     // first add, because that path can attach the wrong photo to the wrong
     // catalog row if the user's tap and their photo disagree.
    router.push('/collection/add');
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
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not update wishlist.');
    } finally {
      setBusy(null);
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

  const approvedCommunityPhotos = communityPhotos.filter(
    (p) => p.status === 'approved' && !hiddenSet.has(p.id),
  );

  function hidePhoto(photoId: string) {
    void hide(photoId);
  }

  function reportPhoto(photoId: string) {
    Alert.alert(
      'Report this photo?',
      'A reviewer will look at it. This photo stays hidden from you in the meantime.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Report',
          style: 'destructive',
          onPress: async () => {
            await hide(photoId);
            setViewerPhoto(null);
            if (!user) return;
            try {
              await reportContent({
                reporterUid: user.uid,
                targetKind: 'community_photo',
                targetId: photoId,
              });
              Alert.alert('Thanks — we’ll review.');
            } catch (e) {
              Alert.alert(
                'Could not send report',
                e instanceof Error ? e.message : 'Try again.',
              );
            }
          },
        },
      ],
    );
  }

  // Ownership gates — all community contributions require the watch to be in the user's collection.
  const canContribute = inCollection;

  const selectedCommunityPhoto = myCollectionItem?.selectedCommunityPhotoId
    ? (communityPhotos.find((p) => p.id === myCollectionItem.selectedCommunityPhotoId) ?? null)
    : null;

  // The one fixed hero image — never swipeable, never a gallery. Community
  // Photos live only in the section below; this is purely: does this owner
  // have an explicit cover choice, else their own photo, else the
  // catalog/stock photo. Shared with My Collection's card via the same
  // helper so the two screens can never disagree.
  const heroUri = resolveWatchCoverUri({
    communityPhotoUrl: watch.community.communityPhotoUrl,
    userPhotos: myCollectionItem?.photos,
    coverPhotoId: myCollectionItem?.coverPhotoId,
    selectedCommunityPhotoUrl: selectedCommunityPhoto?.imageUrl ?? null,
  });

  async function handleSetCommunityPhotoAsCover(photo: CommunityPhoto) {
    if (!user || !myCollectionItem || !watch) return;
    setSettingCover(true);
    try {
      await setSelectedCommunityPhoto(user.uid, myCollectionItem.id, watch.id, photo.id);
      setMyCollectionItem((prev) =>
        prev ? { ...prev, selectedCommunityPhotoId: photo.id } : prev,
      );
      Alert.alert('Cover updated', 'This photo is now your collection cover for this watch.');
    } catch (e) {
      Alert.alert('Could not update cover', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSettingCover(false);
    }
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* HERO — single fixed image, never swipeable */}
        <HeroSection
          photoUri={heroUri}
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
              value={
                watch.community.ratingCount > 0
                  ? `${watch.community.ratingAverage.toFixed(1)}/10`
                  : null
              }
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
                label="On my shelf"
                icon="checkmark-circle"
                active
                onPress={handleCollectionPress}
                loading={busy === 'collection'}
              />
              <ActionBtn
                label="Upload Photo"
                icon="camera-outline"
                onPress={() =>
                  router.push({ pathname: '/collection/capture', params: { watchId: id } })
                }
              />
              <ActionBtn
                label={myRating != null ? `Your rating: ${myRating}/10` : 'Rate 0–10'}
                icon={myRating != null ? 'star' : 'star-outline'}
                active={myRating != null}
                onPress={() => setRateOpen(true)}
              />
            </View>
          ) : (
            <View style={styles.actionsRow}>
              <ActionBtn
                label="Add to Shelf"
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
              <Icon name="lock-closed-outline" size={14} color={colors.textMuted} style={{ opacity: 0.6, marginTop: 1 }} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.ownershipGateTitle}>Community contributions require ownership</Text>
                <Text style={styles.ownershipGateSubtitle}>
                  Add this watch to your Collection to upload photos, write reviews and rate it.
                </Text>
              </View>
            </View>
          )}

          {/* ESTIMATED MARKET VALUE — msrp is a distinct, official-retail-price
              slot that nothing currently populates; marketPriceUsd is the
              canonical field for both an AI estimate and a user's "Edit
              details" correction (price.source records which, so this never
              mislabels one as the other). Prefer msrp only if it's ever
              actually set. */}
          <View style={styles.marketValueCard}>
            <View style={styles.marketValueHeader}>
              <Icon name="trending-up-outline" size={13} color={colors.gold} />
              <Text style={[styles.marketValueLabel, { flex: 1 }]}>
                {watch.price.msrp && watch.price.msrp > 0
                  ? 'Estimated Market Value'
                  : watch.price.source === 'user'
                    ? 'Owner-Submitted Value'
                    : 'Estimated Market Value'}
              </Text>
              {inCollection ? (
                <Pressable
                  onPress={() => setPriceOpen(true)}
                  hitSlop={8}
                  style={({ pressed }) => [styles.marketValueEdit, pressed && styles.pressed]}
                >
                  <Icon name="create-outline" size={12} color={colors.goldMuted} />
                  <Text style={styles.marketValueEditText}>Edit</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.marketValueDivider} />
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
              <Text
                style={styles.marketValuePrice}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                {formatPrice(
                  watch.price.msrp && watch.price.msrp > 0 ? watch.price.msrp : watch.price.marketPriceUsd,
                  watch.price.currency,
                )}
              </Text>
              <Text style={styles.marketValueCurrency}>{watch.price.currency ?? 'USD'}</Text>
            </View>
            <Text style={styles.marketValueCaption}>
              {watch.price.msrp && watch.price.msrp > 0
                ? "Manufacturer's suggested retail price"
                : watch.price.source === 'user'
                  ? 'Manually entered by the collector who added this watch'
                  : 'Based on AI analysis of the submitted photo'}
            </Text>
          </View>

          {/* COMMUNITY PHOTOS */}
          <View style={styles.section}>
            <SectionHeader title="Community Photos" count={approvedCommunityPhotos.length} />
            <CommunityPhotosSection
              photos={approvedCommunityPhotos}
              canContribute={canContribute}
              selectedPhotoId={myCollectionItem?.selectedCommunityPhotoId}
              onSelectPhoto={setViewerPhoto}
              onUpload={() =>
                router.push({ pathname: '/collection/capture', params: { watchId: id } })
              }
            />
          </View>

          {/* RATINGS */}
          <View style={styles.section}>
            <SectionHeader title="Ratings" />
            <RatingsSection
              community={watch.community}
              canContribute={canContribute}
              myRating={myRating}
              onRate={() => setRateOpen(true)}
            />
          </View>

          {/* SPECIFICATIONS */}
          <View style={styles.section}>
            <SectionHeader title="Specifications" />
            <SpecificationsSection watch={watch} />
          </View>

          {/* REVIEWS */}
          <View style={styles.section}>
            <SectionHeader title="Reviews" count={reviews.length > 0 ? reviews.length : undefined} />
            <ReviewsSection
              reviews={reviews}
              myReview={myReview}
              canContribute={canContribute}
              onWrite={() => setReviewOpen(true)}
            />
          </View>

        </View>
      </ScrollView>

      {user && id ? (
        <ReviewEditorModal
          visible={reviewOpen}
          userId={user.uid}
          watchId={id}
          existing={myReview}
          initialRating={myRating}
          onClose={() => setReviewOpen(false)}
          onChanged={() => {
            refreshReviews();
            // review_count on the catalog row is trigger-maintained.
            fetchWatch(id).then((fresh) => fresh && setWatch(fresh)).catch(() => {});
          }}
        />
      ) : null}

      <RateWatchSheet
        visible={rateOpen}
        current={myRating}
        busy={rateBusy}
        onSelect={submitRating}
        onClear={clearRating}
        onClose={() => setRateOpen(false)}
      />

      <EditMarketPriceSheet
        visible={priceOpen}
        currentPrice={watch.price.marketPriceUsd}
        currency={watch.price.currency ?? 'USD'}
        busy={priceBusy}
        onSubmit={submitMarketPrice}
        onClose={() => setPriceOpen(false)}
      />

      <PhotoViewerModal
        visible={viewerPhoto != null}
        photo={viewerPhoto}
        isCover={viewerPhoto != null && viewerPhoto.id === myCollectionItem?.selectedCommunityPhotoId}
        canSetCover={inCollection && myCollectionItem != null}
        settingCover={settingCover}
        viewerUid={user?.uid}
        onClose={() => setViewerPhoto(null)}
        onSetCover={() => viewerPhoto && handleSetCommunityPhotoAsCover(viewerPhoto)}
        onHide={(photoId) => hidePhoto(photoId)}
        onReport={(photoId) => reportPhoto(photoId)}
      />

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
    </View>
  );
}

// ─── Hero Section ─────────────────────────────────────────────────────────────

function HeroSection({
  photoUri,
  onBack,
  inWishlist,
  onWishlist,
  wishlistBusy,
}: {
  photoUri: string | null;
  onBack: () => void;
  inWishlist: boolean;
  onWishlist: () => void;
  wishlistBusy: boolean;
}) {
  return (
    <View style={styles.heroContainer}>
      {photoUri ? (
        <Image source={photoUri} style={styles.heroImage} contentFit="cover" transition={200} />
      ) : (
        <View style={[styles.heroImage, styles.heroPlaceholder]}>
          <Icon name="camera-outline" size={48} color={colors.textMuted} />
        </View>
      )}

      <Pressable
        onPress={onBack}
        style={({ pressed }) => [styles.heroBack, pressed && styles.pressed]}
        hitSlop={8}
      >
        <Icon name="chevron-back" size={22} color={colors.goldMuted} />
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
            <Icon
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
          <Icon name="ellipsis-horizontal" size={19} color={colors.goldMuted} />
        </Pressable>
      </View>
    </View>
  );
}

// ─── Stat Item ────────────────────────────────────────────────────────────────

function StatItem({
  icon,
  value,
  label,
}: {
  icon: IconName;
  value: string | null;
  label: string;
}) {
  return (
    <View style={styles.statItem}>
      <View style={styles.statValueRow}>
        <Icon name={icon} size={18} color={colors.gold} />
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
  icon: IconName;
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
          <Icon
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
  icon: IconName;
  title: string;
  subtitle: string;
  actionLabel?: string;
  actionIcon?: IconName;
  onAction?: () => void;
}) {
  return (
    <View style={styles.emptyState}>
      <Icon name={icon} size={28} color={colors.textMuted} style={{ opacity: 0.45 }} />
      <View style={styles.emptyStateText}>
        <Text style={styles.emptyStateTitle}>{title}</Text>
        <Text style={styles.emptyStateSubtitle}>{subtitle}</Text>
      </View>
      {actionLabel != null && actionIcon != null && onAction != null && (
        <Pressable
          style={({ pressed }) => [styles.emptyStateBtn, pressed && styles.pressed]}
          onPress={onAction}
        >
          <Icon name={actionIcon} size={13} color={colors.gold} />
          <Text style={styles.emptyStateBtnText}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

// ─── Community Photos Section ─────────────────────────────────────────────────

function CommunityPhotosSection({
  photos,
  canContribute,
  selectedPhotoId,
  onSelectPhoto,
  onUpload,
}: {
  photos: CommunityPhoto[];
  canContribute: boolean;
  selectedPhotoId?: string;
  onSelectPhoto: (photo: CommunityPhoto) => void;
  onUpload: () => void;
}) {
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
          onAction: onUpload,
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
      {photos.map((photo) => (
        <Pressable
          key={photo.id}
          onPress={() => onSelectPhoto(photo)}
          style={({ pressed }) => [styles.galleryThumbWrap, pressed && styles.pressed]}
        >
          <Image source={photo.imageUrl} style={styles.galleryThumb} contentFit="cover" transition={150} />
          {photo.id === selectedPhotoId && (
            <View style={styles.galleryThumbCoverBadge}>
              <Icon name="checkmark-circle" size={16} color={colors.gold} />
            </View>
          )}
        </Pressable>
      ))}
    </ScrollView>
  );
}

// ─── Community Photo Viewer ────────────────────────────────────────────────────

function PhotoViewerModal({
  visible,
  photo,
  isCover,
  canSetCover,
  settingCover,
  viewerUid,
  onClose,
  onSetCover,
  onHide,
  onReport,
}: {
  visible: boolean;
  photo: CommunityPhoto | null;
  isCover: boolean;
  canSetCover: boolean;
  settingCover: boolean;
  viewerUid: string | undefined;
  onClose: () => void;
  onSetCover: () => void;
  onHide: (photoId: string) => void;
  onReport: (photoId: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!visible) setMenuOpen(false);
  }, [visible]);

  if (!photo) return null;

  const isForeignPhoto = viewerUid != null && photo.userId !== viewerUid;
  const showMenu = canSetCover || isForeignPhoto;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={viewer.container}>
        <Pressable style={viewer.backdrop} onPress={onClose} />

        <Image source={photo.imageUrl} style={viewer.image} contentFit="contain" transition={150} />

        <Pressable onPress={onClose} style={({ pressed }) => [viewer.closeBtn, pressed && styles.pressed]} hitSlop={10}>
          <Icon name="close" size={22} color={colors.textInverse} />
        </Pressable>

        {isCover && (
          <View style={viewer.coverBadge}>
            <Icon name="checkmark-circle" size={13} color={colors.textInverse} />
            <Text style={viewer.coverBadgeText}>Current cover</Text>
          </View>
        )}

        {showMenu && (
          <View style={viewer.menuWrap}>
            <Pressable
              onPress={() => setMenuOpen((v) => !v)}
              style={({ pressed }) => [viewer.menuBtn, pressed && styles.pressed]}
              hitSlop={10}
            >
              <Icon name="ellipsis-horizontal" size={20} color={colors.textInverse} />
            </Pressable>
            {menuOpen && (
              <View style={viewer.menuSheet}>
                {canSetCover && (
                  <Pressable
                    onPress={() => {
                      setMenuOpen(false);
                      onSetCover();
                    }}
                    disabled={isCover || settingCover}
                    style={({ pressed }) => [viewer.menuItem, pressed && styles.pressed]}
                  >
                    {settingCover ? (
                      <ActivityIndicator size="small" color={colors.gold} />
                    ) : (
                      <Icon
                        name={isCover ? 'checkmark-circle' : 'image-outline'}
                        size={16}
                        color={isCover ? colors.gold : colors.textPrimary}
                      />
                    )}
                    <Text style={viewer.menuItemText}>
                      {isCover ? 'Current cover' : 'Set as shelf cover'}
                    </Text>
                  </Pressable>
                )}
                {isForeignPhoto && (
                  <>
                    <Pressable
                      onPress={() => {
                        setMenuOpen(false);
                        onHide(photo.id);
                        onClose();
                      }}
                      style={({ pressed }) => [viewer.menuItem, pressed && styles.pressed]}
                    >
                      <Icon name="close" size={16} color={colors.textPrimary} />
                      <Text style={viewer.menuItemText}>Hide this photo</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setMenuOpen(false);
                        onReport(photo.id);
                      }}
                      style={({ pressed }) => [viewer.menuItem, pressed && styles.pressed]}
                    >
                      <Icon name="alert-circle-outline" size={16} color={colors.danger} />
                      <Text style={[viewer.menuItemText, { color: colors.danger }]}>Report</Text>
                    </Pressable>
                  </>
                )}
              </View>
            )}
          </View>
        )}
      </View>
    </Modal>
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
  myRating: number | null;
  onRate: () => void;
}) {
  const total = community.ratingCount;
  const avg = community.ratingAverage;
  const dist = community.ratingDistribution;

  if (total === 0) {
    return (
      <EmptyState
        icon="star-outline"
        title="No ratings yet"
        subtitle={
          canContribute
            ? 'You own this watch. Rate it from 0 to 10.'
            : 'Add this watch to your shelf to rate it.'
        }
        {...(canContribute && {
          actionLabel: 'Rate 0–10',
          actionIcon: 'star-outline' as const,
          onAction: onRate,
        })}
      />
    );
  }

  const scores = Array.from({ length: 11 }, (_, k) => k);
  const counts = scores.map((s) => dist[String(s) as keyof typeof dist] ?? 0);
  const maxCount = Math.max(1, ...counts);
  const avgPct = Math.max(0, Math.min(1, avg / 10));

  return (
    <View style={styles.ratingsCard}>
      <View style={styles.ratingsTopRow}>
        <View style={styles.ratingsHeadline}>
          <Text style={styles.ratingsAvgNum}>{avg.toFixed(1)}</Text>
          <Text style={styles.ratingsAvgScale}>/10</Text>
        </View>
        <View style={styles.ratingsMetaBlock}>
          <Text style={styles.ratingsCountText}>
            {total} rating{total !== 1 ? 's' : ''}
          </Text>
          {canContribute && myRating != null ? (
            <Text style={styles.ratingsYours}>Your score · {myRating}</Text>
          ) : null}
        </View>
      </View>

      {/* Minute-track histogram — one column per score, muted stubs for zeros */}
      <View style={styles.ratingTrack}>
        <View style={styles.ratingTrackBars}>
          {counts.map((count, i) => {
            const filled = count > 0;
            const height = filled ? Math.max(6, Math.round((count / maxCount) * 44)) : 4;
            const dominant = count === maxCount && filled;
            return (
              <View key={i} style={styles.ratingTrackCol}>
                <View style={styles.ratingBarSlot}>
                  <View
                    style={[
                      styles.ratingBar,
                      { height },
                      filled
                        ? dominant
                          ? styles.ratingBarDominant
                          : styles.ratingBarFilled
                        : styles.ratingBarEmpty,
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.ratingAxisLine} />

        {/* Average marker sits under the axis */}
        <View style={styles.ratingAxisRow}>
          <View
            style={[
              styles.ratingAvgMarker,
              { left: `${avgPct * 100}%` },
            ]}
          />
          {scores.map((s) => (
            <View key={s} style={styles.ratingTrackCol}>
              <Text style={styles.ratingAxisLabel}>{s}</Text>
            </View>
          ))}
        </View>
      </View>

      {canContribute ? (
        <Pressable
          onPress={onRate}
          style={({ pressed }) => [styles.rateCta, pressed && styles.pressed]}
        >
          <Icon
            name={myRating != null ? 'star' : 'add-outline'}
            size={13}
            color={colors.goldMuted}
          />
          <Text style={styles.rateCtaText}>
            {myRating != null ? 'Edit your rating' : 'Rate this watch'}
          </Text>
        </Pressable>
      ) : null}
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

function ReviewsSection({
  reviews,
  myReview,
  canContribute,
  onWrite,
}: {
  reviews: Review[];
  myReview: Review | null;
  canContribute: boolean;
  onWrite: () => void;
}) {
  const canWrite = canContribute || myReview != null;

  if (reviews.length === 0) {
    return (
      <EmptyState
        icon="chatbubble-outline"
        title="No reviews yet"
        subtitle={
          canContribute
            ? 'Be the first to review this watch.'
            : 'Reviews from collectors who own this watch will appear here.'
        }
        {...(canContribute && {
          actionLabel: 'Write Review',
          actionIcon: 'create-outline' as const,
          onAction: onWrite,
        })}
      />
    );
  }

  return (
    <View style={styles.reviewsList}>
      {reviews.map((r) => {
        const isMine = myReview?.id === r.id;
        const name = r.authorDisplayName || r.authorUsername || 'Collector';
        return (
          <View key={r.id} style={[styles.reviewCard, isMine && styles.reviewCardMine]}>
            <View style={styles.reviewTop}>
              <View style={styles.reviewAvatar}>
                <Text style={styles.reviewAvatarText}>{initialsFor(name)}</Text>
              </View>
              <View style={styles.reviewMeta}>
                <Text style={styles.reviewName} numberOfLines={1}>
                  {name}
                  {isMine ? ' · You' : ''}
                </Text>
                <Text style={styles.reviewDate}>{formatReviewDate(r.createdAt)}</Text>
              </View>
              <View style={styles.reviewScore}>
                <Icon name="star" size={11} color={colors.gold} />
                <Text style={styles.reviewScoreText}>{r.rating}/10</Text>
              </View>
            </View>
            <Text style={styles.reviewTitle}>{r.title}</Text>
            <Text style={styles.reviewBody}>{r.review}</Text>
          </View>
        );
      })}

      {canWrite ? (
        <Pressable onPress={onWrite} style={({ pressed }) => [styles.rateCta, pressed && styles.pressed]}>
          <Icon
            name={myReview ? 'create-outline' : 'add-outline'}
            size={13}
            color={colors.goldMuted}
          />
          <Text style={styles.rateCtaText}>{myReview ? 'Edit your review' : 'Write a review'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function initialsFor(name: string): string {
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

function formatReviewDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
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
        <Text style={sheet.title}>Add to Shelf</Text>
        <Text style={sheet.subtitle}>
          Always added to All Watches. Optionally place in a group.
        </Text>

        <ScrollView style={sheet.list} showsVerticalScrollIndicator={false}>
          <Pressable
            style={[sheet.option, selected === null && sheet.optionActive]}
            onPress={() => onSelect(null)}
          >
            <View style={[sheet.optionIcon, { backgroundColor: colors.surfaceElevated }]}>
              <Icon name="apps-outline" size={16} color={colors.textMuted} />
            </View>
            <Text style={sheet.optionName}>All Watches</Text>
            {selected === null && (
              <Icon name="checkmark-circle" size={20} color={colors.gold} />
            )}
          </Pressable>

          {collections.map((c) => (
            <Pressable
              key={c.id}
              style={[sheet.option, selected === c.id && sheet.optionActive]}
              onPress={() => onSelect(c.id)}
            >
              <View style={[sheet.optionIcon, { backgroundColor: c.color + '22' }]}>
                <Icon
                  name={ICON_MAP[c.icon] ?? 'watch-outline'}
                  size={16}
                  color={c.color}
                />
              </View>
              <Text style={sheet.optionName}>{c.name}</Text>
              {selected === c.id && (
                <Icon name="checkmark-circle" size={20} color={colors.gold} />
              )}
            </Pressable>
          ))}

          <Pressable
            style={({ pressed }) => [sheet.createRow, pressed && styles.pressed]}
            onPress={onCreateNew}
          >
            <Icon name="add-circle-outline" size={18} color={colors.gold} />
            <Text style={sheet.createText}>Create New Collection</Text>
          </Pressable>
        </ScrollView>

        <View style={sheet.footer}>
          <PrimaryButton label="Add to my shelf" onPress={() => onConfirm(selected)} />
        </View>
      </View>
    </Modal>
  );
}

// ─── Rate Watch Sheet ─────────────────────────────────────────────────────────

function RateWatchSheet({
  visible,
  current,
  busy,
  onSelect,
  onClear,
  onClose,
}: {
  visible: boolean;
  current: number | null;
  busy: boolean;
  onSelect: (v: number) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<number | null>(current);

  useEffect(() => {
    if (visible) setDraft(current);
  }, [visible, current]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={rateSheet.overlay}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View style={rateSheet.sheet}>
          <View style={rateSheet.handle} />
          <Text style={rateSheet.title}>Rate this watch</Text>
          <Text style={rateSheet.sub}>Pick a score from 0 to 10.</Text>

          <View style={rateSheet.scaleRow}>
            {(Array.from({ length: 11 }, (_, k) => k) as number[]).map((n) => {
              const active = draft === n;
              return (
                <Pressable
                  key={n}
                  onPress={() => setDraft(n)}
                  disabled={busy}
                  style={({ pressed }) => [
                    rateSheet.chip,
                    active && rateSheet.chipActive,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Text style={[rateSheet.chipText, active && rateSheet.chipTextActive]}>
                    {n}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={rateSheet.actions}>
            {current != null ? (
              <Pressable
                onPress={onClear}
                disabled={busy}
                style={({ pressed }) => [rateSheet.secondary, pressed && { opacity: 0.85 }]}
              >
                <Text style={rateSheet.secondaryText}>Remove rating</Text>
              </Pressable>
            ) : (
              <View style={{ flex: 1 }} />
            )}
            <Pressable
              onPress={() => draft != null && onSelect(draft)}
              disabled={busy || draft == null}
              style={({ pressed }) => [
                rateSheet.primary,
                (busy || draft == null) && { opacity: 0.5 },
                pressed && { opacity: 0.85 },
              ]}
            >
              {busy ? (
                <ActivityIndicator color={colors.textInverse} />
              ) : (
                <Text style={rateSheet.primaryText}>
                  {current != null ? 'Update rating' : 'Save rating'}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ─── Edit Market Price Sheet ──────────────────────────────────────────────────

function EditMarketPriceSheet({
  visible,
  currentPrice,
  currency,
  busy,
  onSubmit,
  onClose,
}: {
  visible: boolean;
  currentPrice: number;
  currency: string;
  busy: boolean;
  onSubmit: (priceUsd: number) => void;
  onClose: () => void;
}) {
  const [raw, setRaw] = useState('');

  useEffect(() => {
    if (visible) setRaw(currentPrice > 0 ? String(currentPrice) : '');
  }, [visible, currentPrice]);

  const parsed = Number(raw.replace(/[^0-9.]/g, ''));
  const valid = Number.isFinite(parsed) && parsed > 0 && parsed < 10_000_000;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={priceSheet.overlay}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View style={priceSheet.sheet}>
          <View style={priceSheet.handle} />
          <Text style={priceSheet.title}>Edit market price</Text>
          <Text style={priceSheet.sub}>
            Everyone will see this as the shared market value for this reference. Your update stays
            attributed to you.
          </Text>

          <View style={priceSheet.inputRow}>
            <Text style={priceSheet.currency}>{currency}</Text>
            <TextInput
              value={raw}
              onChangeText={setRaw}
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              style={priceSheet.input}
              autoFocus
            />
          </View>

          <View style={priceSheet.actions}>
            <Pressable
              onPress={onClose}
              disabled={busy}
              style={({ pressed }) => [priceSheet.secondary, pressed && { opacity: 0.85 }]}
            >
              <Text style={priceSheet.secondaryText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => valid && onSubmit(Math.round(parsed))}
              disabled={busy || !valid}
              style={({ pressed }) => [
                priceSheet.primary,
                (busy || !valid) && { opacity: 0.5 },
                pressed && { opacity: 0.85 },
              ]}
            >
              {busy ? (
                <ActivityIndicator color={colors.textInverse} />
              ) : (
                <Text style={priceSheet.primaryText}>Save price</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const priceSheet = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderBottomWidth: 0,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.sm,
  },
  title: { ...typography.heading, color: colors.textPrimary },
  sub: { ...typography.caption, color: colors.textMuted, lineHeight: 20 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.bgElevated,
  },
  currency: {
    fontFamily: 'Geist_700Bold',
    fontSize: 13,
    color: colors.goldMuted,
    letterSpacing: 1,
  },
  input: {
    flex: 1,
    fontFamily: 'Geist_600SemiBold',
    fontSize: 28,
    color: colors.textPrimary,
    paddingVertical: spacing.md,
  },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
  secondary: {
    flex: 1,
    height: 46,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: {
    ...typography.caption,
    color: colors.textPrimary,
    fontFamily: 'Geist_600SemiBold',
  },
  primary: {
    flex: 1,
    height: 46,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    fontFamily: 'Geist_700Bold',
    fontSize: 13,
    color: colors.textInverse,
    letterSpacing: 0.5,
  },
});

// ─── Styles ───────────────────────────────────────────────────────────────────

const rateSheet = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderBottomWidth: 0,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.sm,
  },
  title: { ...typography.heading, color: colors.textPrimary },
  sub: { ...typography.caption, color: colors.textMuted },
  scaleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  chip: {
    minWidth: 42,
    height: 42,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.gold,
    borderColor: colors.gold,
  },
  chipText: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 20,
    color: colors.textPrimary,
  },
  chipTextActive: { color: colors.textInverse },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  secondary: {
    flex: 1,
    height: 46,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { ...typography.caption, color: colors.textPrimary, fontFamily: 'Geist_600SemiBold' },
  primary: {
    flex: 1,
    height: 46,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    fontFamily: 'Geist_700Bold',
    fontSize: 13,
    color: colors.textInverse,
    letterSpacing: 0.5,
  },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { paddingBottom: spacing.xxxl },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  notFound: { ...typography.body, color: colors.textMuted },
  pressed: { opacity: 0.7 },
  body: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, gap: spacing.xl },
  section: { gap: spacing.md },
  reviewsList: { gap: spacing.sm },
  reviewCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
  },
  reviewCardMine: { borderColor: colors.goldBorder },
  reviewTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  reviewAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.goldSubtle,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewAvatarText: { fontFamily: 'Geist_700Bold', fontSize: 11, color: colors.goldMuted },
  reviewMeta: { flex: 1 },
  reviewName: { ...typography.bodyStrong, fontSize: 13, color: colors.textPrimary },
  reviewDate: { ...typography.caption, fontSize: 11, color: colors.textMuted },
  reviewScore: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.goldSubtle,
  },
  reviewScoreText: { fontFamily: 'Geist_600SemiBold', fontSize: 11, color: colors.goldMuted },
  reviewTitle: { fontFamily: 'Geist_700Bold', fontSize: 18, color: colors.textPrimary, marginTop: 2 },
  reviewBody: { ...typography.body, fontSize: 13, lineHeight: 19, color: colors.textSecondary },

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
  marketValueEdit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  marketValueEditText: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 10,
    color: colors.goldMuted,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },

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
  galleryThumbWrap: {
    marginRight: spacing.sm,
  },
  galleryThumb: {
    width: 110,
    height: 110,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
  },
  galleryThumbCoverBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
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
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  ratingsTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  ratingsHeadline: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  ratingsAvgNum: {
    ...typography.display,
    color: colors.textPrimary,
    fontSize: 52,
    lineHeight: 54,
    letterSpacing: -1,
  },
  ratingsAvgScale: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 20,
    color: colors.goldMuted,
    letterSpacing: 0.5,
  },
  ratingsMetaBlock: {
    alignItems: 'flex-end',
    gap: 4,
    paddingBottom: 6,
  },
  ratingsCountText: {
    ...typography.micro,
    color: colors.goldMuted,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  ratingsYours: {
    fontFamily: 'Geist_500Medium',
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 0.3,
  },

  // Minute-track histogram
  ratingTrack: {
    marginTop: spacing.xs,
  },
  ratingTrackBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 48,
  },
  ratingTrackCol: {
    flex: 1,
    alignItems: 'center',
  },
  ratingBarSlot: {
    width: '100%',
    height: 48,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  ratingBar: {
    width: 6,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  ratingBarEmpty: {
    backgroundColor: colors.border,
    opacity: 0.7,
  },
  ratingBarFilled: {
    backgroundColor: colors.goldMuted,
  },
  ratingBarDominant: {
    backgroundColor: colors.gold,
  },
  ratingAxisLine: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginTop: 2,
  },
  ratingAxisRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 6,
    position: 'relative',
  },
  ratingAxisLabel: {
    fontFamily: 'Geist_500Medium',
    fontSize: 10,
    color: colors.textMuted,
    letterSpacing: 0.4,
  },
  ratingAvgMarker: {
    position: 'absolute',
    top: -3,
    width: 6,
    height: 6,
    marginLeft: -3,
    borderRadius: 3,
    backgroundColor: colors.gold,
    borderWidth: 1,
    borderColor: colors.surface,
  },

  rateCta: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: radius.pill,
    backgroundColor: 'transparent',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  rateCtaText: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 11,
    color: colors.goldMuted,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },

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
  overlay: { flex: 1, backgroundColor: colors.overlay },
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

const viewer = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)' },
  backdrop: { ...StyleSheet.absoluteFill },
  image: { flex: 1, width: SCREEN_WIDTH },
  closeBtn: {
    position: 'absolute',
    top: 56,
    left: spacing.lg,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverBadge: {
    position: 'absolute',
    top: 64,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  coverBadgeText: { ...typography.micro, color: colors.textInverse, letterSpacing: 0.4 },
  menuWrap: {
    position: 'absolute',
    top: 56,
    right: spacing.lg,
    alignItems: 'flex-end',
  },
  menuBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuSheet: {
    marginTop: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    minWidth: 200,
    ...shadows.md,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  menuItemText: { ...typography.caption, color: colors.textPrimary },
});
