import { addToCollection, addWatchPhoto } from '@/services/collection';
import { submitCommunityPhoto } from '@/services/communityPhotos';
import { shareWatchToCommunity } from '@/services/shareWatchCommunity';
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
   * fail without undoing that: publishing the submitted photo to this watch's
   * Community Photos. A caller must not report a plain "success" when this is
   * true — the product requirement is that every catalog add gains a
   * Community Photo, not just an entry in the owner's private collection.
   */
  communityPhotoFailed: boolean;
  communityPhotoError?: string;
};

/**
 * The single orchestration point behind both "Add to Catalog" and "Add to
 * Catalog & Share":
 *  - Resolves the exact catalog watch (linking to an existing record instead
 *    of creating a duplicate) unless the caller already resolved one.
 *  - Adds it to the user's collection and stores their photo privately.
 *  - Always publishes that same photo to the watch's public Community Photos —
 *    this is not specific to "& Share"; every catalog addition creates a
 *    Community Photo. Failure here is reported via `communityPhotoFailed` /
 *    `communityPhotoError` rather than thrown, since the private add above it
 *    already genuinely succeeded and should not be discarded.
 *  - Only when `shareToCommunity` is true, and only once the Community Photo
 *    itself exists: additionally posts to the Home feed. That announcement is
 *    a best-effort nice-to-have — its own failure is swallowed silently, same
 *    as before this change.
 */
export async function addIdentifiedWatchToCollection(params: {
  uid: string;
  attributes: WatchIdentificationAttributes;
  photoLocalUri: string;
  shareToCommunity: boolean;
  existingWatch?: Watch | null;
}): Promise<AddWatchOutcome> {
  const { uid, attributes, photoLocalUri, shareToCommunity, existingWatch } = params;

  const { watch, isNew } = existingWatch
    ? { watch: existingWatch, isNew: false }
    : await resolveOrCreateCatalogWatch(uid, attributes, photoLocalUri);

  const itemId = await addToCollection(uid, watch.id);
  const photoId = `${Date.now()}`;
  const downloadUrl = await uploadPhoto(photoLocalUri, watchPhotoPath(uid, itemId, photoId));
  await addWatchPhoto(uid, itemId, {
    id: photoId,
    uri: downloadUrl,
    addedAt: Date.now(),
  });

  // Uploaded to its own storage object (not the private collection-photo one
  // above) so the public Community Photo has an independent lifecycle:
  // deleting the owner's private copy later can never break or remove it.
  //
  // Exception: for a brand-new catalog watch, resolveOrCreateCatalogWatch()
  // already uploaded this exact photo as the watch's catalog-creation image
  // (watch.community.communityPhotoUrl). Reuse that URL instead of uploading
  // a second, visually-duplicate copy — one photo, one storage object, one
  // Community Photo row, never two.
  const communityStoragePath = communityPhotoPath(uid, watch.id, `${Date.now()}`);
  let communityUrl: string | null = null;
  let uploadedNewCommunityStorageObject = false;
  let communityPhotoFailed = false;
  let communityPhotoError: string | undefined;
  try {
    if (isNew && watch.community.communityPhotoUrl) {
      communityUrl = watch.community.communityPhotoUrl;
    } else {
      communityUrl = await uploadPhoto(photoLocalUri, communityStoragePath);
      uploadedNewCommunityStorageObject = true;
    }
    // Public Community Photos gallery + count (watch_catalog.photo_count is
    // recomputed by a DB trigger once this insert succeeds).
    await submitCommunityPhoto(uid, watch.id, communityUrl);
  } catch (err) {
    // Either the upload or the DB insert failed. If a new storage object was
    // created for this call and the DB row didn't follow, delete the
    // now-orphaned public object rather than leaving a photo nothing ever
    // references. Never delete the reused catalog-creation photo — that one
    // belongs to the catalog row regardless of this insert's outcome.
    if (uploadedNewCommunityStorageObject) await deletePhoto(communityStoragePath);
    communityUrl = null;
    communityPhotoFailed = true;
    communityPhotoError =
      err instanceof Error ? err.message : 'Could not add this photo to Community Photos.';
  }

  if (shareToCommunity && communityUrl) {
    const profile = await getUserProfile(uid).catch(() => null);
    if (profile) {
      await shareWatchToCommunity({
        authorId: uid,
        authorUsername: profile.username,
        authorDisplayName: profile.displayName,
        watch,
        imageUrl: communityUrl,
        isNewToCatalog: isNew,
      }).catch(() => {});
    }
  }

  return { watch, isNew, communityPhotoFailed, communityPhotoError };
}
