import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage, FIREBASE_SETUP_MESSAGE } from '@/lib/firebase';

function requireStorage() {
  if (!storage) throw new Error(FIREBASE_SETUP_MESSAGE);
  return storage;
}

/**
 * Upload a local file URI to Firebase Storage and return the permanent download URL.
 * path example: 'users/uid/watchPhotos/itemId/photoId.jpg'
 */
export async function uploadPhoto(localUri: string, storagePath: string): Promise<string> {
  const st = requireStorage();
  const response = await fetch(localUri);
  const blob = await response.blob();
  const storageRef = ref(st, storagePath);
  await uploadBytes(storageRef, blob, { contentType: 'image/jpeg' });
  return getDownloadURL(storageRef);
}

export async function deletePhoto(storagePath: string): Promise<void> {
  const st = requireStorage();
  try {
    await deleteObject(ref(st, storagePath));
  } catch {
    // Ignore not-found errors — photo may have already been deleted.
  }
}

export function watchPhotoPath(uid: string, itemId: string, photoId: string): string {
  return `users/${uid}/watchPhotos/${itemId}/${photoId}.jpg`;
}

export function collectionCoverPath(uid: string, collectionId: string): string {
  return `users/${uid}/collectionCovers/${collectionId}.jpg`;
}

export function postPhotoPath(uid: string, postId: string): string {
  return `users/${uid}/postPhotos/${postId}.jpg`;
}

export function groupCoverPhotoPath(uid: string, groupId: string): string {
  return `users/${uid}/groupCovers/${groupId}.jpg`;
}

export function groupPostPhotoPath(uid: string, groupId: string, postId: string): string {
  return `users/${uid}/groupPostPhotos/${groupId}/${postId}.jpg`;
}
