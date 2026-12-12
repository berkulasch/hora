import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Dimensions, StyleSheet, Text, View } from 'react-native';
import { PressableScale } from '@/components/ui/PressableScale';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { Aperture } from '@/components/Aperture';
import { Icon } from '@/components/Icon';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ReviewEditorModal } from '@/components/ReviewEditorModal';
import { FadeInView } from '@/components/ui/FadeInView';
import { useToast } from '@/components/ui/Toast';
import {
  ActionTile,
  CommunityPhotosStrip,
  InlineEmpty,
  OwnershipNotice,
  RatingsPanel,
  ReviewsList,
  SectionHeader,
  SpecsGrid,
  StatsRow,
} from '@/features/watch/sections';
import {
  PhotoViewerModal,
  SelectCollectionSheet,
} from '@/features/watch/sheets';
import { WatchHero, WatchTopBar } from '@/features/watch/WatchHero';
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
import { cleanModelName } from '@/utils/watchName';
import { useSendToRoom } from '@/features/rooms/SendToRoom';
import { BrandRail } from '@/features/watch/BrandRail';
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
import { fetchReviewsForWatch } from '@/services/reviews';
import { fetchUserRating, rateWatch, removeRating } from '@/services/watchRatings';
import { fetchWatch } from '@/services/watches';
import {
  addToWishlist,
  removeFromWishlistByWatchId,
} from '@/services/wishlist';
import { colors, spacing, typography } from '@/theme';
import { CollectionItem, CommunityPhoto, Watch, Review } from '@/types';
import { resolveWatchCoverUri } from '@/utils/watchCover';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const HERO_HEIGHT = Math.round(SCREEN_HEIGHT * 0.56);
// How far the content sheet tucks over the bottom of the hero.
const SHEET_OVERLAP = 28;

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function WatchDetailScreen() {
  const params = useLocalSearchParams();
  const { id } = params as { id: string };
  const router = useRouter();
  const { user } = useAuth();
  const { items: userCollections } = useUserCollections();
  const { hiddenSet, hide } = useHiddenContent();
  const toast = useToast();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.set(e.contentOffset.y);
  });
  const [watch, setWatch] = useState<Watch | null>(null);
  // Which watch id the current `watch` was loaded for; loading is derived.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const loading = !!id && loadedId !== id;
  const [inCollection, setInCollection] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [inWishlist, setInWishlist] = useState(false);
  const [busy, setBusy] = useState<'collection' | null>(null);
  const [showSheet, setShowSheet] = useState(false);
  const [sheetSelected, setSheetSelected] = useState<string | null>(null);
  const [pendingCreateReturn, setPendingCreateReturn] = useState(false);
  const collectionsSnapshot = useRef<string[]>([]);
  const [myRating, setMyRating] = useState<number | null>(null);
  const [rateBusy, setRateBusy] = useState(false);
  const [communityPhotos, setCommunityPhotos] = useState<CommunityPhoto[]>([]);
  const [myCollectionItem, setMyCollectionItem] = useState<CollectionItem | null>(null);
  const [viewerPhoto, setViewerPhoto] = useState<CommunityPhoto | null>(null);
  const { sendToRoom } = useSendToRoom();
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
    // Signed out: flags keep their initial false values (AuthGate redirects
    // to login anyway), so there is nothing to reset synchronously here.
    if (!user) return;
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
    fetchWatch(id)
      .then((w) => {
        if (!cancelled) setWatch(w);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadedId(id);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Ownership/wishlist flags: every state write in refreshFlags happens after
  // an await, so kick it off as a promise rather than calling it inline.
  useEffect(() => {
    void Promise.resolve().then(refreshFlags);
  }, [refreshFlags]);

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
    } catch (e) {
      toast.error('Could not save rating', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setRateBusy(false);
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
    } catch (e) {
      toast.error('Could not remove rating', e instanceof Error ? e.message : 'Try again.');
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
      setRemoveOpen(true);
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
        toast.success('Removed from your shelf');
      } else {
        if (!user) return;
        await removeFromCollectionByWatchId(user.uid, id);
        // If you created this catalog entry and nobody else uses it, the
        // removal deleted it too — there is no page left to stay on.
        if ((await fetchWatch(id)) == null) {
          toast.success('Removed from your shelf');
          router.back();
          return;
        }
      }
      await refreshFlags();
    } catch (e) {
      toast.error('Could not remove from shelf', e instanceof Error ? e.message : undefined);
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
        toast.error('Could not add to shelf', e instanceof Error ? e.message : undefined);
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

  // Guards double taps without showing a spinner — the button flips at once.
  const wishlistInFlight = useRef(false);

  async function toggleWishlist() {
    if (!id || wishlistInFlight.current) return;
    wishlistInFlight.current = true;
    const wasWishlisted = inWishlist;
    try {
      if (!isSupabaseConfigured) {
        if (inWishlist) {
          await localRemoveFromWishlistByWatchId(id);
          toast.success('Removed from your wishlist');
        } else {
          await localAddToWishlist(id);
          toast.success('Added to your wishlist');
        }
        await refreshFlags();
        return;
      }
      if (!user) return;
      // Optimistic: flip now, write in the background, roll back on failure.
      // No refetch afterwards — a successful write already tells us the state.
      setInWishlist(!wasWishlisted);
      if (wasWishlisted) {
        await removeFromWishlistByWatchId(user.uid, id);
      } else {
        await addToWishlist(user.uid, id);
      }
    } catch (e) {
      setInWishlist(wasWishlisted);
      toast.error('Could not update wishlist', e instanceof Error ? e.message : undefined);
    } finally {
      wishlistInFlight.current = false;
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <Aperture size={44} motion="loading" />
      </View>
    );
  }

  if (!watch) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFound}>Watch not found.</Text>
        <PrimaryButton label="Go back" variant="secondary" size="sm" onPress={() => router.back()} />
      </View>
    );
  }

  // Photos from *other* owners: your own already shows as the hero.
  const approvedCommunityPhotos = communityPhotos.filter(
    (p) => p.status === 'approved' && !hiddenSet.has(p.id) && p.userId !== user?.uid,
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
              toast.success('Thanks — we’ll review it');
            } catch (e) {
              toast.error('Could not send report', e instanceof Error ? e.message : 'Try again.');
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
      toast.success('Cover updated', 'This photo is now your shelf cover for this watch.');
    } catch (e) {
      toast.error('Could not update cover', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSettingCover(false);
    }
  }

  // Owners keep every photo here so they can pick a cover; everyone else
  // never sees the hero photo repeated in the gallery.
  const galleryPhotos = inCollection
    ? approvedCommunityPhotos
    : approvedCommunityPhotos.filter((p) => p.imageUrl !== heroUri);

  // No parenthetical asides in the name ("The Boxy (two-tone, rectangular)").
  const displayName = cleanModelName(
    watch.collection && watch.model.includes(watch.collection)
      ? watch.model
      : [watch.collection, watch.model].filter(Boolean).join(' '),
  );

  const sendLabel = `${watch.brand} ${displayName}`;

  // Whose picture the hero is: one of your own photos, or a community photo.
  function heroOwnerId(): string | null {
    if (!heroUri) return null;
    if (user && myCollectionItem?.photos.some((p) => p.uri === heroUri)) return user.uid;
    return communityPhotos.find((p) => p.imageUrl === heroUri)?.userId ?? null;
  }

  function sendHero() {
    if (!heroUri || !watch) return;
    sendToRoom({ photoUrl: heroUri, watchId: String(watch.id), label: sendLabel, ownerId: heroOwnerId() });
  }

  function sendCommunityPhoto(photo: CommunityPhoto) {
    if (!watch) return;
    setViewerPhoto(null);
    // Let the viewer's modal finish closing before the room sheet presents.
    setTimeout(() => {
      sendToRoom({ photoUrl: photo.imageUrl, watchId: String(watch.id), label: sendLabel, ownerId: photo.userId });
    }, 420);
  }

  return (
    <View style={styles.container}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <WatchHero
          scrollY={scrollY}
          height={HERO_HEIGHT}
          photoUri={heroUri}
          brand={watch.brand}
          name={displayName}
          onLongPress={heroUri && user ? sendHero : undefined}
        />

        <View style={styles.body}>
          <FadeInView index={0}>
            <StatsRow community={watch.community} />
          </FadeInView>

          <FadeInView index={1}>
            {inCollection ? (
              <View style={styles.tiles}>
                <ActionTile
                  label="On shelf"
                  icon="checkmark-circle"
                  active
                  onPress={handleCollectionPress}
                  loading={busy === 'collection'}
                />
                <ActionTile
                  label={myReview ? 'Reviewed' : 'Review'}
                  icon="chatbubble-outline"
                  active={myReview != null}
                  onPress={() => setReviewOpen(true)}
                />
              </View>
            ) : (
              <View style={styles.ctaRow}>
                <PrimaryButton
                  label="Add to Shelf"
                  icon={<Icon name="add" size={18} color={colors.textInverse} />}
                  onPress={handleCollectionPress}
                  loading={busy === 'collection'}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  label={inWishlist ? 'Wishlisted' : 'Wishlist'}
                  variant="secondary"
                  icon={
                    <Icon
                      name={inWishlist ? 'heart' : 'heart-outline'}
                      size={17}
                      color={inWishlist ? colors.gold : colors.textPrimary}
                    />
                  }
                  onPress={toggleWishlist}
                  style={{ flex: 0.8 }}
                />
              </View>
            )}
          </FadeInView>

          {!inCollection ? (
            <FadeInView index={2}>
              <OwnershipNotice />
            </FadeInView>
          ) : null}

          <View style={styles.section}>
            <SectionHeader
              title="Reviews"
              count={reviews.length > 0 ? reviews.length : undefined}
            />
            <ReviewsList
              reviews={reviews}
              myReview={myReview}
              canContribute={canContribute}
              onWrite={() => setReviewOpen(true)}
            />
          </View>

          {/* Community: other owners' photos of this watch (never the one already
              in the hero), then more pieces from the same brand. */}
          <View style={styles.section}>
            <SectionHeader title="Community" count={galleryPhotos.length > 0 ? galleryPhotos.length : undefined} />
            {galleryPhotos.length > 0 ? (
              <CommunityPhotosStrip
                photos={galleryPhotos}
                selectedPhotoId={myCollectionItem?.selectedCommunityPhotoId}
                onSelectPhoto={setViewerPhoto}
                onLongPressPhoto={
                  user
                    ? (photo) =>
                        sendToRoom({
                          photoUrl: photo.imageUrl,
                          watchId: String(watch.id),
                          label: sendLabel,
                          ownerId: photo.userId,
                        })
                    : undefined
                }
              />
            ) : null}
            <View style={galleryPhotos.length > 0 ? styles.brandRail : undefined}>
              <BrandRail
                brand={watch.brand}
                excludeId={String(watch.id)}
                onOpenWatch={(wid) => router.push(`/watch/${wid}`)}
                onOpenOwner={(uid) => router.push({ pathname: '/users/[uid]', params: { uid } })}
                fallback={
                  galleryPhotos.length === 0 ? (
                    <InlineEmpty
                      icon="camera-outline"
                      title="Nothing from the community yet"
                      subtitle={`Other owners' photos and more ${watch.brand} pieces will appear here.`}
                    />
                  ) : null
                }
              />
            </View>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Ratings" />
            <RatingsPanel
              community={watch.community}
              canContribute={canContribute}
              myRating={myRating}
              busy={rateBusy}
              onRate={submitRating}
              onClear={clearRating}
            />
          </View>

          <View style={styles.section}>
            <SectionHeader title="Specifications" />
            <SpecsGrid watch={watch} />
          </View>


          {inCollection ? (
            <PressableScale
              onPress={() => setRemoveOpen(true)}
              disabled={busy === 'collection'}
              hitSlop={12}
              style={styles.removeLink}
              accessibilityRole="button"
              accessibilityLabel="Remove from shelf"
            >
              <Text style={styles.removeText}>Remove from shelf</Text>
            </PressableScale>
          ) : null}
        </View>
      </Animated.ScrollView>

      <WatchTopBar
        scrollY={scrollY}
        revealAt={HERO_HEIGHT - 120}
        title={displayName}
        onBack={() => router.back()}
        // Your own watch is on your shelf — wishlisting it makes no sense.
        showWishlist={!inCollection}
        inWishlist={inWishlist}
        wishlistBusy={false}
        onWishlist={toggleWishlist}
        onSend={heroUri && user ? sendHero : undefined}
      />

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
        onSend={user ? sendCommunityPhoto : undefined}
      />

      <ConfirmSheet
        visible={removeOpen}
        title="Remove from your shelf?"
        message={`${watch.brand} ${displayName} and your photos of it will be removed from your shelf.`}
        confirmLabel="Remove"
        destructive
        onConfirm={() => {
          setRemoveOpen(false);
          void doRemove();
        }}
        onCancel={() => setRemoveOpen(false)}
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  notFound: { ...typography.title, color: colors.textPrimary },
  content: { paddingBottom: spacing.xxxl * 2 },
  // Opaque sheet that slides over the receding hero photo, so stats and
  // ratings never sit on top of the image.
  body: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    gap: spacing.xl,
    marginTop: -SHEET_OVERLAP,
    backgroundColor: colors.bg,
    borderTopLeftRadius: SHEET_OVERLAP,
    borderTopRightRadius: SHEET_OVERLAP,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineGold,
  },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  ctaRow: { flexDirection: 'row', gap: spacing.sm },
  section: { marginTop: spacing.lg },
  brandRail: { marginTop: spacing.lg },
  removeLink: { alignSelf: 'center', marginTop: spacing.xl, paddingVertical: spacing.sm },
  removeText: { ...typography.caption, color: colors.textMuted, textDecorationLine: 'underline' },
});
