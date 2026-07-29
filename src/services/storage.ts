// Photo storage backed by Supabase Storage. The `watch-photos` bucket is
// public-read; writes are restricted by storage RLS to the signed-in user's
// own `users/{uid}/...` folder (see supabase/schema.sql).

import {
  isSupabaseConfigured,
  supabase,
  supabaseAnonKey,
  SUPABASE_SETUP_MESSAGE,
  supabaseUrl,
} from '@/lib/supabase';

const PHOTO_BUCKET = 'watch-photos';

function requireSupabaseConfig() {
  if (!isSupabaseConfigured) {
    throw new Error(SUPABASE_SETUP_MESSAGE);
  }
}

async function supabaseHeaders(contentType?: string): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token ?? supabaseAnonKey;
  return {
    Authorization: `Bearer ${token}`,
    apikey: supabaseAnonKey,
    ...(contentType ? { 'Content-Type': contentType } : {}),
  };
}

/**
 * Read a local file URI as a native Blob. React Native's fetch().blob()
 * constructs the Blob from an ArrayBuffer, which RN's Blob does not support
 * ("Creating blobs from 'ArrayBuffer' ... are not supported"). XMLHttpRequest
 * with responseType 'blob' returns a natively-backed Blob instead.
 */
function localUriToBlob(localUri: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.responseType = 'blob';
    xhr.onload = () => resolve(xhr.response as Blob);
    xhr.onerror = () => reject(new Error('Could not read the photo file.'));
    xhr.open('GET', localUri, true);
    xhr.send(null);
  });
}

/**
 * Upload a local file URI to Supabase Storage and return the permanent public URL.
 * path example: 'users/uid/watchPhotos/itemId/photoId.jpg'
 */
export async function uploadPhoto(localUri: string, storagePath: string): Promise<string> {
  requireSupabaseConfig();
  const blob = await localUriToBlob(localUri);
  const res = await fetch(`${supabaseUrl}/storage/v1/object/${PHOTO_BUCKET}/${storagePath}`, {
    method: 'POST',
    headers: await supabaseHeaders(blob.type || 'image/jpeg'),
    body: blob,
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Photo upload failed (${res.status}). ${body.slice(0, 140)}`);
  }
  return `${supabaseUrl}/storage/v1/object/public/${PHOTO_BUCKET}/${storagePath}`;
}

export async function deletePhoto(storagePath: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    await fetch(`${supabaseUrl}/storage/v1/object/${PHOTO_BUCKET}/${storagePath}`, {
      method: 'DELETE',
      headers: await supabaseHeaders(),
    });
  } catch {
    // Best-effort cleanup — ignore missing files.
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

export function catalogPhotoPath(uid: string, watchSlug: string): string {
  return `users/${uid}/catalogPhotos/${watchSlug}.jpg`;
}

/**
 * A distinct storage object from the owner's private watchPhotoPath copy, even
 * though it's the same source image — a public Community Photo must have its
 * own independent lifecycle so deleting the owner's private collection photo
 * later can never break (or silently delete) the public copy everyone else sees.
 */
export function communityPhotoPath(uid: string, watchId: string, photoId: string): string {
  return `users/${uid}/communityPhotos/${watchId}/${photoId}.jpg`;
}
