import { addWatchPhoto } from '@/services/collection';
import { submitCommunityPhoto } from '@/services/communityPhotos';
import { supabase } from '@/lib/supabase';
import { communityPhotoPath, deletePhoto, uploadPhoto, watchPhotoPath } from '@/services/storage';
import { CommunityPhoto, WatchPhoto } from '@/types';

/** "Add as Private Photo" — the owner's own gallery only, never touches Community Photos. */
export async function addPrivatePhoto(
  uid: string,
  itemId: string,
  localUri: string,
): Promise<WatchPhoto> {
  const photoId = `${Date.now()}`;
  const downloadUrl = await uploadPhoto(localUri, watchPhotoPath(uid, itemId, photoId));
  const photo: WatchPhoto = { id: photoId, uri: downloadUrl, addedAt: Date.now() };
  await addWatchPhoto(uid, itemId, photo);
  return photo;
}

/**
 * "Add & Share to Community" — adds the photo to the owner's private gallery
 * (same as addPrivatePhoto) AND publishes a separately-uploaded copy to
 * Community Photos. If the community_photos insert fails after the public
 * storage upload succeeds, the orphaned public object is deleted and the
 * error is rethrown — the private add above it is NOT rolled back (it already
 * genuinely succeeded), but nothing is ever left in a state where a public
 * storage object exists with no database row backing it.
 */
export async function addAndSharePhoto(
  uid: string,
  watchId: string,
  itemId: string,
  localUri: string,
): Promise<{ photo: WatchPhoto; communityPhoto: CommunityPhoto }> {
  const photo = await addPrivatePhoto(uid, itemId, localUri);

  const communityStoragePath = communityPhotoPath(uid, watchId, `${Date.now()}`);
  const communityUrl = await uploadPhoto(localUri, communityStoragePath);

  try {
    const communityPhoto = await submitCommunityPhoto(uid, watchId, communityUrl);
    return { photo, communityPhoto };
  } catch (err) {
    await deletePhoto(communityStoragePath);
    throw new Error(
      `Added to your collection, but sharing to Community Photos failed: ${
        err instanceof Error ? err.message : 'unknown error'
      }`,
    );
  }
}

/**
 * "Share Existing Photo to Community" — publishes a photo the owner already
 * has (their own collection photo, or the catalog's legacy display photo if
 * it's theirs) without ever reusing that private storage URL directly: the
 * bytes are re-uploaded to a dedicated public community_photos storage object
 * first, so the public copy has its own independent lifecycle. Requires an
 * explicit confirmation from the caller before this runs — this function
 * itself performs no confirmation UI, only the actual publish.
 */
export async function shareExistingCollectionPhoto(
  uid: string,
  watchId: string,
  existingPhotoUrl: string,
): Promise<CommunityPhoto> {
  // Defense in depth beneath the UI's own gating: never let this user end up
  // with two community_photos rows for the same watch from this action.
  const { data: existing } = await supabase
    .from('community_photos')
    .select('id')
    .eq('user_id', uid)
    .eq('watch_id', watchId)
    .limit(1)
    .maybeSingle();
  if (existing) {
    throw new Error('You have already shared a photo for this watch.');
  }

  const communityStoragePath = communityPhotoPath(uid, watchId, `${Date.now()}`);
  // uploadPhoto reads whatever URI it's given via XHR — a public https:// URL
  // works exactly like a local file:// one, so this re-fetches the existing
  // photo's bytes and writes them to the new dedicated public object rather
  // than inserting a row that points at the old private/legacy URL.
  const communityUrl = await uploadPhoto(existingPhotoUrl, communityStoragePath);

  try {
    return await submitCommunityPhoto(uid, watchId, communityUrl);
  } catch (err) {
    await deletePhoto(communityStoragePath);
    throw err;
  }
}
