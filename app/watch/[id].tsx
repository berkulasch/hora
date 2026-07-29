import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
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
import { PhotoViewerModal } from '@/components/PhotoViewerModal';
import { PrimaryButton } from '@/components/PrimaryButton';
import { RatingSheet } from '@/components/RatingSheet';
import { ReviewCard } from '@/components/ReviewCard';
import { ReviewSheet } from '@/components/ReviewSheet';
import { useAuth } from '@/hooks/useAuth';
import { useCollection } from '@/hooks/useCollection';
import { useUserCollections } from '@/hooks/useUserCollections';
import { useWatch } from '@/hooks/useWatch';
import { useWishlist } from '@/hooks/useWishlist';
import { isSupabaseConfigured } from '@/lib/supabase';
import {
  addToCollection,
  removeFromCollectionByWatchId,
  setSelectedPhoto,
} from '@/services/collection';
import { fetchCommunityPhotosForWatch } from '@/services/communityPhotos';
import {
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
import { addAndSharePhoto, addPrivatePhoto, shareExistingCollectionPhoto } from '@/services/watchPhotoUpload';
import {
  addToWishlist,
  removeFromWishlistByWatchId,
} from '@/services/wishlist';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { CommunityPhoto, Review, UserCollection, Watch } from '@/types';
import { formatPrice } from '@/utils/format';
import { getErrorMessage } from '@/utils/errorMessage';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const HERO_HEIGHT = Math.round(SCREEN_HEIGHT * 0.40);

// The stable identity of an uploaded photo, independent of which URL shape
// points at it (legacy watch_catalog.community_photo_url and a migrated
// community_photos.image_url both resolve to the same storage object once the
// backfill runs) — used to dedupe the client-side legacy-fallback merge below.
function storageObjectKey(url: string | null | undefined): string | null {
  if (!url) return null;
  const marker = '/object/public/watch-photos/';
  const idx = url.indexOf(marker);
  return idx >= 0 ? url.slice(idx + marker.length) : url;
}

const ICON_MAP: Record<string, keyof typeof Ionicons.glyphMap> = {
  watch: 'watch-outline',
  star: 'star-outline',
  diamond: 'diamond-outline',
  ring: 'ellipse-outline',
  crown: 'trophy-outline',
};

// ─── Main Screen ──────────────────────────────────────────────────────────────

const FALLBACK_ROUTE_BY_ORIGIN: Record<string, string> = {
  collection: '/(tabs)/collection',
  explore: '/(tabs)/explore',
  wishlist: '/(tabs)/collection?tab=wishlist',
};

export default function WatchDetailScreen() {
  const params = useLocalSearchParams();
  const { id, from } = params as { id: string; from?: string };
  const router = useRouter();
  const { user } = useAuth();
  const { items: userCollections } = useUserCollections();
  const { watch, loading, refresh: refreshWatch } = useWatch(id);
  // Shared source of truth — same provider Explore/Collection/Wishlist read from,
  // so membership stays in sync everywhere without a private one-off query here.
  const { items: collectionEntries, refresh: refreshCollectionItems } = useCollection();
  const { items: wishlistEntries, refresh: refreshWishlistItems } = useWishlist();
  const inCollection = useMemo(
    () => collectionEntries.some((i) => i.watchId === id),
    [collectionEntries, id],
  );
  const inWishlist = useMemo(
    () => wishlistEntries.some((i) => i.watchId === id),
    [wishlistEntries, id],
  );
  const myCollectionEntry = useMemo(
    () => collectionEntries.find((i) => i.watchId === id) ?? null,
    [collectionEntries, id],
  );
  const [busy, setBusy] = useState<'collection' | 'wishlist' | null>(null);
  const [communityPhotos, setCommunityPhotos] = useState<CommunityPhoto[]>([]);
  const [selectingPhoto, setSelectingPhoto] = useState(false);
  const [pickedPhotoUri, setPickedPhotoUri] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [shareExistingOpen, setShareExistingOpen] = useState(false);
  const [sharingExisting, setSharingExisting] = useState(false);
  const [photoErrorMessage, setPhotoErrorMessage] = useState<string | null>(null);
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

  const refreshCommunityPhotos = useCallback(() => {
    if (!id) return;
    // Includes the viewer's own not-yet-approved submissions alongside everyone's
    // approved ones — the gallery and the public count both derive from this
    // exact same fetch, so they can never disagree with each other.
    fetchCommunityPhotosForWatch(id, user?.uid)
      .then(setCommunityPhotos)
      .catch(() => {});
  }, [id, user?.uid]);

  useEffect(() => {
    refreshCommunityPhotos();
  }, [refreshCommunityPhotos]);

  // Refetch on focus too — sharing a photo happens from a different screen
  // (Add by Photo), so returning here should show it without a manual refresh.
  useFocusEffect(refreshCommunityPhotos);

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
    if (busy) return;
    if (inCollection) {
      doRemove();
    } else {
      setSheetSelected(null);
      setShowSheet(true);
    }
  }

  async function doRemove() {
    if (!id || busy) return;
    setBusy('collection');
    try {
      if (!isSupabaseConfigured) {
        await localRemoveFromCollectionByWatchId(id);
        Alert.alert('Removed', 'Watch removed from your collection.');
      } else {
        if (!user) return;
        await removeFromCollectionByWatchId(user.uid, id);
        await refreshCollectionItems();
      }
      await refreshWatch();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not remove from collection.');
    } finally {
      setBusy(null);
    }
  }

  async function doAdd(collectionId: string | null) {
    if (!id || busy) return;
    setShowSheet(false);
    setBusy('collection');
    try {
      if (!isSupabaseConfigured) {
        await localAddToCollection(id, collectionId);
      } else {
        if (!user) return;
        await addToCollection(user.uid, id, collectionId);
        await refreshCollectionItems();
      }
      await refreshWatch();
      router.push('/(tabs)/collection');
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not add to collection.');
    } finally {
      setBusy(null);
    }
  }

  async function toggleWishlist() {
    if (!id || busy) return;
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
        return;
      }
      if (!user) return;
      if (inWishlist) {
        await removeFromWishlistByWatchId(user.uid, id);
      } else {
        await addToWishlist(user.uid, id);
      }
      await refreshWishlistItems();
      await refreshWatch();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not update wishlist.');
    } finally {
      setBusy(null);
    }
  }

  async function handleSelectCommunityPhoto(photo: { id: string; url: string }) {
    if (!user || !myCollectionEntry || selectingPhoto) return;
    setSelectingPhoto(true);
    try {
      await setSelectedPhoto(user.uid, myCollectionEntry.id, photo);
      await refreshCollectionItems();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not update your display photo.');
    } finally {
      setSelectingPhoto(false);
    }
  }

  async function pickPhoto(source: 'camera' | 'library'): Promise<string | null> {
    if (source === 'camera') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission required', 'Camera access is needed to take photos.');
        return null;
      }
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission required', 'Photo library access is needed to select photos.');
        return null;
      }
    }
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: 'images', quality: 0.85, allowsEditing: true, aspect: [1, 1] })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 0.85, allowsEditing: true, aspect: [1, 1] });
    if (result.canceled || !result.assets[0]) return null;
    return result.assets[0].uri;
  }

  function handleUploadPhoto() {
    if (!myCollectionEntry) return;
    Alert.alert('Add Photo', 'Choose a source', [
      { text: 'Camera', onPress: async () => { const uri = await pickPhoto('camera'); if (uri) setPickedPhotoUri(uri); } },
      { text: 'Photo Library', onPress: async () => { const uri = await pickPhoto('library'); if (uri) setPickedPhotoUri(uri); } },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  async function confirmUploadChoice(share: boolean) {
    if (!user || !myCollectionEntry || !pickedPhotoUri) return;
    const localUri = pickedPhotoUri;
    setPickedPhotoUri(null);
    setUploadingPhoto(true);
    try {
      if (share) {
        await addAndSharePhoto(user.uid, myCollectionEntry.watchId, myCollectionEntry.id, localUri);
        refreshCommunityPhotos();
      } else {
        await addPrivatePhoto(user.uid, myCollectionEntry.id, localUri);
      }
      await refreshCollectionItems();
    } catch (e) {
      setPhotoErrorMessage(getErrorMessage(e, 'Could not add this photo.'));
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function confirmShareExisting() {
    if (!user || !myCollectionEntry || sharingExisting) return;
    const existingUrl = myEffectivePersonalPhotoUri;
    if (!existingUrl) return;
    setShareExistingOpen(false);
    setSharingExisting(true);
    try {
      await shareExistingCollectionPhoto(user.uid, myCollectionEntry.watchId, existingUrl);
      refreshCommunityPhotos();
    } catch (e) {
      setPhotoErrorMessage(getErrorMessage(e, 'Could not share this photo.'));
    } finally {
      setSharingExisting(false);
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

  // The owner's current effective personal photo — same cover-first resolution
  // as everywhere else in the app. This is "the exact existing photo" the
  // Share Existing Photo confirmation previews and publishes.
  const myEffectivePersonalPhotoUri =
    (myCollectionEntry?.coverPhotoId
      ? myCollectionEntry.photos.find((p) => p.id === myCollectionEntry.coverPhotoId)?.uri
      : null) ??
    myCollectionEntry?.photos[0]?.uri ??
    null;

  // Hero prefers the owner's personal photo(s) — a selected community photo first
  // (pinned to the front), then their own uploads, then falls back to the
  // catalog's canonical photo when nothing personal exists yet.
  const ownPhotoUris = myCollectionEntry?.photos.map((p) => p.uri) ?? [];
  const selectedPhotoUrl = myCollectionEntry?.selectedPhotoUrl;
  const personalPhotos = selectedPhotoUrl
    ? [selectedPhotoUrl, ...ownPhotoUris.filter((u) => u !== selectedPhotoUrl)]
    : ownPhotoUris;
  const heroPhotos =
    personalPhotos.length > 0
      ? personalPhotos
      : watch.community.communityPhotoUrl
        ? [watch.community.communityPhotoUrl]
        : [];

  // Merges real community_photos rows with the catalog's legacy display photo
  // (watch_catalog.community_photo_url) as a deduplicated fallback — until the
  // legacy backfill runs for every watch, this is what keeps a photo that was
  // always publicly visible from disappearing out of the gallery. Dedup is by
  // storage object key (the path after /public/watch-photos/), not the full
  // URL, so the same image is never shown twice even if one copy came through
  // a differently-shaped URL than the other.
  const legacyPhotoUrl = watch.community.communityPhotoUrl;
  const legacyStorageKey = storageObjectKey(legacyPhotoUrl);
  const legacyAlreadyMigrated =
    legacyStorageKey != null &&
    communityPhotos.some((p) => storageObjectKey(p.imageUrl) === legacyStorageKey);
  const displayedCommunityPhotos: CommunityPhoto[] =
    legacyPhotoUrl && !legacyAlreadyMigrated
      ? [
          ...communityPhotos,
          {
            id: `legacy-${watch.id}`,
            userId: '',
            watchId: watch.id,
            imageUrl: legacyPhotoUrl,
            status: 'approved',
            uploadedAt: 0,
          },
        ]
      : communityPhotos;

  // Ownership gates — all community contributions require the watch to be in the user's collection.
  const canContribute = inCollection;
  const selectedPhotoId = myCollectionEntry?.selectedPhotoId;
  // Derived from the exact same merged list the gallery renders — can never
  // disagree with it, unlike watch.community.photoCount (a separately-maintained
  // DB counter that a not-yet-backfilled watch may still have stale).
  const approvedPhotoCount = displayedCommunityPhotos.filter((p) => p.status === 'approved').length;
  const alreadySharedByMe = communityPhotos.some((p) => p.userId === user?.uid);
  // One-time action for a photo that predates the sharing fix — only offered
  // while the owner has a personal photo and hasn't already shared one of their own.
  const canShareExisting = canContribute && !alreadySharedByMe && myEffectivePersonalPhotoUri != null;

  function handleBack() {
    // A direct URL open / browser refresh (or any deep link) has no history to
    // pop — canGoBack() catches that on both web and native, instead of
    // crashing with "GO_BACK was not handled by any navigator."
    if (router.canGoBack()) {
      router.back();
      return;
    }
    const fallback = (from && FALLBACK_ROUTE_BY_ORIGIN[from]) || FALLBACK_ROUTE_BY_ORIGIN.explore;
    router.replace(fallback as never);
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* HERO */}
        <HeroSection
          photos={heroPhotos}
          onBack={handleBack}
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
                label={uploadingPhoto ? 'Uploading…' : 'Upload Photo'}
                icon="camera-outline"
                onPress={handleUploadPhoto}
                loading={uploadingPhoto}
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
            <SectionHeader title="Community Photos" count={approvedPhotoCount} />
            <CommunityPhotosSection
              photos={displayedCommunityPhotos}
              canContribute={canContribute}
              inCollection={inCollection}
              currentUserId={user?.uid}
              selectedPhotoId={selectedPhotoId}
              selecting={selectingPhoto}
              onSelectPhoto={handleSelectCommunityPhoto}
              onUploadPhoto={handleUploadPhoto}
              uploading={uploadingPhoto}
              canShareExisting={canShareExisting}
              onShareExisting={() => setShareExistingOpen(true)}
            />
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

      <UploadChoiceSheet
        visible={pickedPhotoUri != null}
        photoUri={pickedPhotoUri}
        onCancel={() => setPickedPhotoUri(null)}
        onChoose={confirmUploadChoice}
      />

      <ShareExistingPhotoSheet
        visible={shareExistingOpen}
        photoUri={myEffectivePersonalPhotoUri}
        loading={sharingExisting}
        onCancel={() => setShareExistingOpen(false)}
        onConfirm={confirmShareExisting}
      />

      <MessageSheet
        visible={photoErrorMessage != null}
        title="Error"
        message={photoErrorMessage ?? undefined}
        onClose={() => setPhotoErrorMessage(null)}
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
            <View style={styles.heroImage}>
              <Image source={item} style={styles.heroImageInner} contentFit="contain" transition={200} />
            </View>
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

function CommunityPhotosSection({
  photos,
  canContribute,
  inCollection,
  currentUserId,
  selectedPhotoId,
  selecting,
  onSelectPhoto,
  onUploadPhoto,
  uploading,
  canShareExisting,
  onShareExisting,
}: {
  photos: CommunityPhoto[];
  canContribute: boolean;
  inCollection: boolean;
  currentUserId?: string;
  selectedPhotoId?: string;
  selecting: boolean;
  onSelectPhoto: (photo: { id: string; url: string }) => void;
  onUploadPhoto: () => void;
  uploading: boolean;
  canShareExisting: boolean;
  onShareExisting: () => void;
}) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  if (photos.length === 0) {
    return (
      <View style={{ gap: spacing.sm }}>
        <EmptyState
          icon="camera-outline"
          title="No community photos yet"
          subtitle={
            canContribute
              ? 'Be the first to share a photo of this watch.'
              : 'Photos shared by collectors will appear here.'
          }
          {...(canContribute && {
            actionLabel: uploading ? 'Uploading…' : 'Upload Photo',
            actionIcon: 'camera-outline' as const,
            onAction: uploading ? undefined : onUploadPhoto,
          })}
        />
        {canShareExisting && (
          <Pressable
            onPress={onShareExisting}
            style={({ pressed }) => [styles.shareExistingLink, pressed && styles.pressed]}
          >
            <Text style={styles.shareExistingLinkText}>Share Existing Photo to Community</Text>
          </Pressable>
        )}
      </View>
    );
  }

  const urls = photos.map((p) => p.imageUrl);
  const ids = photos.map((p) => p.id);

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.galleryContent}
        style={styles.galleryScroll}
      >
        {photos.map((photo, i) => {
          const isOwnPending = photo.status !== 'approved' && photo.userId === currentUserId;
          return (
            <Pressable
              key={photo.id}
              onPress={() => setViewerIndex(i)}
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <Image source={photo.imageUrl} style={styles.galleryThumb} contentFit="cover" transition={150} />
              {isOwnPending && (
                <View style={styles.pendingBadge}>
                  <Text style={styles.pendingBadgeText}>Pending approval</Text>
                </View>
              )}
            </Pressable>
          );
        })}
        {canContribute && (
          <Pressable
            onPress={uploading ? undefined : onUploadPhoto}
            style={({ pressed }) => [styles.galleryAddTile, pressed && !uploading && styles.pressed]}
          >
            {uploading ? (
              <ActivityIndicator color={colors.gold} size="small" />
            ) : (
              <>
                <Ionicons name="camera-outline" size={22} color={colors.textMuted} />
                <Text style={styles.galleryAddLabel}>Add Photo</Text>
              </>
            )}
          </Pressable>
        )}
      </ScrollView>

      {canShareExisting && (
        <Pressable
          onPress={onShareExisting}
          style={({ pressed }) => [styles.shareExistingLink, pressed && styles.pressed]}
        >
          <Text style={styles.shareExistingLinkText}>Share Existing Photo to Community</Text>
        </Pressable>
      )}

      <PhotoViewerModal
        visible={viewerIndex != null}
        photos={urls}
        photoIds={ids}
        initialIndex={viewerIndex ?? 0}
        onClose={() => setViewerIndex(null)}
        selectedId={selectedPhotoId}
        selecting={selecting}
        onSelect={inCollection ? onSelectPhoto : undefined}
      />
    </>
  );
}

// ─── Upload Choice Sheet ───────────────────────────────────────────────────────
// The two explicit choices after picking a photo. A real Modal (not
// Alert.alert, which is a no-op on the web target) so this works everywhere.

function UploadChoiceSheet({
  visible,
  photoUri,
  onCancel,
  onChoose,
}: {
  visible: boolean;
  photoUri: string | null;
  onCancel: () => void;
  onChoose: (share: boolean) => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={sheetStyles.overlay}>
        <Pressable style={{ flex: 1 }} onPress={onCancel} />
        <View style={sheetStyles.panel}>
          <View style={sheetStyles.handle} />
          {photoUri && (
            <Image source={photoUri} style={sheetStyles.preview} contentFit="cover" transition={150} />
          )}
          <Text style={sheetStyles.title}>Add this photo</Text>
          <Text style={sheetStyles.subtitle}>How would you like to add it?</Text>
          <Pressable
            onPress={() => onChoose(false)}
            style={({ pressed }) => [sheetStyles.choiceBtn, pressed && sheetStyles.pressed]}
          >
            <Ionicons name="lock-closed-outline" size={18} color={colors.textPrimary} />
            <View style={{ flex: 1 }}>
              <Text style={sheetStyles.choiceTitle}>Add as Private Photo</Text>
              <Text style={sheetStyles.choiceSub}>Only visible to you.</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => onChoose(true)}
            style={({ pressed }) => [sheetStyles.choiceBtn, sheetStyles.choiceBtnPrimary, pressed && sheetStyles.pressed]}
          >
            <Ionicons name="people-outline" size={18} color={colors.textInverse} />
            <View style={{ flex: 1 }}>
              <Text style={[sheetStyles.choiceTitle, { color: colors.textInverse }]}>Add & Share to Community</Text>
              <Text style={[sheetStyles.choiceSub, { color: colors.textInverse, opacity: 0.85 }]}>
                Visible to everyone in Community Photos.
              </Text>
            </View>
          </Pressable>
          <Pressable onPress={onCancel} style={({ pressed }) => [sheetStyles.cancelLink, pressed && sheetStyles.pressed]}>
            <Text style={sheetStyles.cancelLinkText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// ─── Share Existing Photo Sheet ─────────────────────────────────────────────────
// One-time action for a photo that predates the sharing fix — previews the
// exact photo and requires explicit confirmation before it becomes public.

function ShareExistingPhotoSheet({
  visible,
  photoUri,
  loading,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  photoUri: string | null;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={loading ? () => {} : onCancel}>
      <View style={sheetStyles.overlay}>
        <Pressable style={{ flex: 1 }} onPress={loading ? undefined : onCancel} />
        <View style={sheetStyles.panel}>
          <View style={sheetStyles.handle} />
          {photoUri && (
            <Image source={photoUri} style={sheetStyles.preview} contentFit="cover" transition={150} />
          )}
          <Text style={sheetStyles.title}>Share this photo to Community?</Text>
          <Text style={sheetStyles.subtitle}>
            This exact photo will become visible to everyone in Community Photos. A separate public copy
            is created — your private photo is unaffected.
          </Text>
          <Pressable
            onPress={onConfirm}
            disabled={loading}
            style={({ pressed }) => [
              sheetStyles.choiceBtn,
              sheetStyles.choiceBtnPrimary,
              pressed && !loading && sheetStyles.pressed,
              loading && sheetStyles.disabled,
            ]}
          >
            {loading ? (
              <ActivityIndicator color={colors.textInverse} />
            ) : (
              <Text style={[sheetStyles.choiceTitle, { color: colors.textInverse, textAlign: 'center', flex: 1 }]}>
                Share to Community
              </Text>
            )}
          </Pressable>
          <Pressable
            onPress={onCancel}
            disabled={loading}
            style={({ pressed }) => [sheetStyles.cancelLink, pressed && !loading && sheetStyles.pressed]}
          >
            <Text style={sheetStyles.cancelLinkText}>Cancel</Text>
          </Pressable>
        </View>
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
  heroImage: { width: SCREEN_WIDTH, height: HERO_HEIGHT, backgroundColor: colors.textPrimary },
  heroImageInner: { width: '100%', height: '100%' },
  heroPlaceholder: { backgroundColor: colors.surfaceElevated, alignItems: 'center', justifyContent: 'center' },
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
  pendingBadge: {
    position: 'absolute',
    bottom: spacing.xs,
    left: 4,
    right: spacing.sm + 4,
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: radius.sm,
    paddingVertical: 2,
    alignItems: 'center',
  },
  pendingBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '600' },
  galleryAddTile: {
    width: 110,
    height: 110,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  galleryAddLabel: { ...typography.caption, color: colors.textMuted },
  shareExistingLink: { alignSelf: 'flex-start', paddingVertical: spacing.xs },
  shareExistingLinkText: { ...typography.caption, color: colors.goldMuted, textDecorationLine: 'underline' },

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

// ─── Upload/Share confirmation sheets ──────────────────────────────────────────

const sheetStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  panel: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.sm,
  },
  preview: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceElevated,
    marginBottom: spacing.sm,
  },
  title: { ...typography.heading, color: colors.textPrimary },
  subtitle: { ...typography.body, color: colors.textMuted, marginBottom: spacing.sm, lineHeight: 20 },
  choiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  choiceBtnPrimary: { backgroundColor: colors.gold, borderColor: colors.gold },
  choiceTitle: { ...typography.bodyStrong, color: colors.textPrimary },
  choiceSub: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  cancelLink: { alignSelf: 'center', paddingVertical: spacing.md },
  cancelLinkText: { ...typography.body, color: colors.textMuted },
  disabled: { opacity: 0.6 },
  pressed: { opacity: 0.85 },
});
