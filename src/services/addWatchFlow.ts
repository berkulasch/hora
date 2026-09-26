import { newId } from '@/lib/supabase';
import { insertCollectionItem, addWatchPhoto, findCollectionItemForWatch } from '@/services/collection';
import { submitCommunityPhoto } from '@/services/communityPhotos';
import { newPostRef, createPost } from '@/services/social';
import { resolveOrCreateCatalogWatch } from '@/services/submitWatchCatalog';
import { communityPhotoPath, deletePhoto, uploadPhoto, watchPhotoPath } from '@/services/storage';
import { getUserProfile } from '@/services/user';
import { Watch, WatchIdentificationAttributes } from '@/types';

export type AddWatchOutcome = {
  watch: Watch;
  isNew: boolean;
  /**
   * The private collection-add always succeeds if this function resolves.
   * `communityPhotoFailed` reflects the one thing that's still allowed to
   * fail without undoing that: publishing the submitted photo to this
   * watch's Community Photos. A caller must not report a plain "success"
   * when this is true — every catalog add is supposed to gain a Community
   * Photo, not just an entry in the owner's private collection.
   */
  communityPhotoFailed: boolean;
  communityPhotoError?: string;
};

/**
 * The single orchestration point behind both "Add to Catalog" and "Add to
 * Catalog & Share" — the only place that talks to the catalog, collection,
 * Community Photos, and Home-feed services together, so nothing builds a
 * second parallel upload/submission path.
 *
 *  - Resolves the exact catalog watch (linking to an existing record instead
 *    of creating a duplicate) unless the caller already resolved one (e.g.
 *    the user explicitly tapped a Catalog Match / possible-match row).
 *  - Adds it to the user's collection — throws "This watch is already in
 *    your shelf." if the user already owns it; identical watches are never
 *    added twice.
 *  - Always adds the submitted photo to the user's own private gallery for
 *    that collection item.
 *  - Always publishes that same photo to the watch's public Community
 *    Photos — this is not specific to "& Share"; every catalog add creates
 *    a Community Photo. For a BRAND NEW catalog watch, this already happened
 *    as part of creating the catalog row (one upload, not two); for an
 *    existing watch, this uploads the submitter's own copy. Failure here is
 *    reported via `communityPhotoFailed` / `communityPhotoError` rather than
 *    thrown, since the private add above it already genuinely succeeded.
 *  - Only when `shareToCommunity` is true, and only once the Community Photo
 *    itself exists: additionally posts to the Home feed. That announcement
 *    is a best-effort nice-to-have — its own failure is swallowed silently.
 */
export async function addIdentifiedWatchToCollection(params: {
  uid: string;
  attributes: WatchIdentificationAttributes;
  photoLocalUri: string;
  shareToCommunity: boolean;
  existingWatch?: Watch | null;
  currency?: string;
  /** Whether the price/currency being submitted is the user's own "Edit
   * details" correction or Gemini's raw, uncorrected guess — recorded on the
   * catalog row so Watch Detail never mislabels one as the other. Only
   * matters when a brand-new catalog watch is actually being created. */
  priceSource?: 'user' | 'ai_estimate';
  /** Which sub-collection the new item belongs to. Only applied when a fresh
   * collection row is being created; a pre-existing item stays where it was. */
  collectionId?: string | null;
}): Promise<AddWatchOutcome> {
  const {
    uid,
    attributes,
    photoLocalUri,
    shareToCommunity,
    existingWatch,
    currency,
    priceSource,
    collectionId,
  } = params;

  const { watch, isNew } = existingWatch
    ? { watch: existingWatch, isNew: false }
    : await resolveOrCreateCatalogWatch(uid, attributes, photoLocalUri, currency, priceSource);

  // A shelf holds each watch once. Checked before any upload, so a rejected
  // duplicate leaves no orphaned photos behind (a brand-new catalog watch
  // can't already be on anyone's shelf, so its catalog upload is never wasted).
  const existingItem = await findCollectionItemForWatch(uid, watch.id);
  if (existingItem) {
    throw new Error('This watch is already in your shelf.');
  }
  const itemId = await insertCollectionItem(uid, watch.id, collectionId ?? null);

  const photoId = `${Date.now()}`;
  const downloadUrl = await uploadPhoto(photoLocalUri, watchPhotoPath(uid, itemId, photoId));
  await addWatchPhoto(uid, itemId, {
    id: photoId,
    uri: downloadUrl,
    addedAt: Date.now(),
  });

  // For a brand-new catalog watch, resolveOrCreateCatalogWatch() already
  // uploaded this exact photo and inserted it as the watch's first Community
  // Photo — uploading and inserting a second, visually-duplicate copy here
  // would both waste storage and double the photo count.
  let communityUrl: string | null = watch.community.communityPhotoUrl;
  let uploadedNewCommunityStorageObject = false;
  let communityPhotoFailed = false;
  let communityPhotoError: string | undefined;
  // Timestamp + a random id, not either alone — guarantees a fresh, unique,
  // never-reused path for every single contribution to this watch, even from
  // the same user in the same millisecond, so one upload can never collide
  // with (and silently appear to replace) another.
  const communityStoragePath = communityPhotoPath(uid, watch.id, `${Date.now()}-${newId()}`);

  if (!isNew) {
    try {
      communityUrl = await uploadPhoto(photoLocalUri, communityStoragePath);
      uploadedNewCommunityStorageObject = true;
      // Public Community Photos gallery + count (watch_catalog.photo_count is
      // recomputed by a DB trigger once this insert succeeds). This is a
      // plain insert — deduped only on the exact (user_id, watch_id,
      // image_url) triple, so a genuinely different photo from the same user
      // for the same watch always lands as its own new row; only a literal
      // repeat of the same upload action (same image_url) is a no-op.
      await submitCommunityPhoto(uid, watch.id, communityUrl);
    } catch (err) {
      if (uploadedNewCommunityStorageObject) await deletePhoto(communityStoragePath);
      communityUrl = null;
      communityPhotoFailed = true;
      communityPhotoError =
        err instanceof Error ? err.message : 'Could not add this photo to Community Photos.';
    }
  }

  if (shareToCommunity && communityUrl) {
    const profile = await getUserProfile(uid).catch(() => null);
    if (profile) {
      const ref = newPostRef();
      await createPost(ref, {
        authorId: uid,
        authorUsername: profile.username,
        authorDisplayName: profile.displayName,
        content: `Added ${watch.brand} ${watch.model} (${watch.reference}) to my shelf`,
        watchId: watch.id,
        imageUrl: communityUrl,
      }).catch(() => {});
    }
  }

  return { watch, isNew, communityPhotoFailed, communityPhotoError };
}
