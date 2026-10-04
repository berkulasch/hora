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

  const contribution = await contributePhoto({
    uid,
    watch,
    itemId,
    photoLocalUri,
    shareToCommunity,
    // For a brand-new catalog watch, resolveOrCreateCatalogWatch() already
    // uploaded this exact photo as the watch's first Community Photo —
    // uploading a second, visually-duplicate copy would waste storage and
    // double the photo count.
    reuseCommunityUrl: isNew ? watch.community.communityPhotoUrl : undefined,
  });

  return { watch, isNew, ...contribution };
}

type Contribution = Pick<AddWatchOutcome, 'communityPhotoFailed' | 'communityPhotoError'>;

/**
 * The shared tail of every "I photographed my watch" action:
 *  1. adds the photo to the owner's private gallery for the shelf item;
 *  2. publishes it to the watch's Community Photos (failure reported, not thrown);
 *  3. when sharing, announces it on the Home feed as a watch share.
 */
async function contributePhoto(params: {
  uid: string;
  watch: Watch;
  itemId: string;
  photoLocalUri: string;
  shareToCommunity: boolean;
  /** Skip the community upload and use this URL (new catalog watch). */
  reuseCommunityUrl?: string | null;
}): Promise<Contribution> {
  const { uid, watch, itemId, photoLocalUri, shareToCommunity, reuseCommunityUrl } = params;

  const photoId = `${Date.now()}`;
  const downloadUrl = await uploadPhoto(photoLocalUri, watchPhotoPath(uid, itemId, photoId));
  await addWatchPhoto(uid, itemId, { id: photoId, uri: downloadUrl, addedAt: Date.now() });

  let communityUrl: string | null = reuseCommunityUrl ?? null;
  let communityPhotoFailed = false;
  let communityPhotoError: string | undefined;

  if (reuseCommunityUrl === undefined) {
    // Timestamp + a random id: a fresh, never-reused path for every
    // contribution, so one upload can never collide with another.
    const communityStoragePath = communityPhotoPath(uid, watch.id, `${Date.now()}-${newId()}`);
    let uploaded = false;
    try {
      communityUrl = await uploadPhoto(photoLocalUri, communityStoragePath);
      uploaded = true;
      // photo_count on the catalog row is recomputed by a DB trigger.
      await submitCommunityPhoto(uid, watch.id, communityUrl);
    } catch (err) {
      if (uploaded) await deletePhoto(communityStoragePath);
      communityUrl = null;
      communityPhotoFailed = true;
      communityPhotoError =
        err instanceof Error ? err.message : 'Could not add this photo to Community Photos.';
    }
  }

  if (shareToCommunity && communityUrl) {
    // The feed announcement is a best-effort nice-to-have.
    await shareWatchToFeed({ uid, watch, imageUrl: communityUrl }).catch(() => {});
  }

  return { communityPhotoFailed, communityPhotoError };
}

/**
 * Adds another photo to a watch that is already on the user's shelf — the
 * "Add photo" action on Watch Detail. Never touches the collection row.
 */
export async function addPhotoToShelfWatch(params: {
  uid: string;
  watch: Watch;
  itemId: string;
  photoLocalUri: string;
  shareToCommunity: boolean;
}): Promise<Contribution> {
  return contributePhoto(params);
}

/**
 * Posts a watch from the user's shelf to the Home feed. The feed only shows
 * watch shares, so a post always carries the catalog watch and a photo; the
 * text is generated from the catalog (posts.content is NOT NULL).
 */
export async function shareWatchToFeed(params: {
  uid: string;
  watch: Watch;
  imageUrl: string;
}): Promise<void> {
  const { uid, watch, imageUrl } = params;
  const profile = await getUserProfile(uid);
  if (!profile) throw new Error('Profile not found.');
  await createPost(newPostRef(), {
    authorId: uid,
    authorUsername: profile.username,
    authorDisplayName: profile.displayName,
    content: `Added ${watch.brand} ${watch.model} (${watch.reference}) to my shelf`,
    watchId: watch.id,
    imageUrl,
  });
}
