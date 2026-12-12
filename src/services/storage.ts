// Photo storage backed by Supabase Storage. The `watch-photos` bucket is
// public-read; writes are restricted by storage RLS to the signed-in user's
// own `users/{uid}/...` folder (see supabase/schema.sql).

import { File, UploadType } from 'expo-file-system';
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
 * Upload a local file URI to Supabase Storage and return the permanent public URL.
 * path example: 'users/uid/watchPhotos/itemId/photoId.jpg'
 *
 * Uses expo-file-system's native upload rather than fetch: the global fetch is
 * expo/fetch (SDK 57), and its POSTs to Storage fail on iOS with
 * NSURLErrorCannotParseResponse (-1017).
 */
export async function uploadPhoto(localUri: string, storagePath: string): Promise<string> {
  requireSupabaseConfig();
  const res = await new File(localUri).upload(
    `${supabaseUrl}/storage/v1/object/${PHOTO_BUCKET}/${storagePath}`,
    {
      httpMethod: 'POST',
      uploadType: UploadType.BINARY_CONTENT,
      headers: await supabaseHeaders('image/jpeg'),
    },
  );
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Photo upload failed (${res.status}). ${res.body.slice(0, 140)}`);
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

/**
 * The storage path of a public URL returned by uploadPhoto, or null when the
 * URL points anywhere else (seeded catalog images, other buckets).
 */
export function storagePathFromPublicUrl(url: string): string | null {
  const prefix = `${supabaseUrl}/storage/v1/object/public/${PHOTO_BUCKET}/`;
  if (!url.startsWith(prefix)) return null;
  return url.slice(prefix.length).split('?')[0] || null;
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

export function roomPostPhotoPath(uid: string, groupId: string, postId: string): string {
  return `users/${uid}/roomPhotos/${groupId}/${postId}.jpg`;
}

export function roomCoverPath(uid: string, groupId: string): string {
  return `users/${uid}/roomCovers/${groupId}.jpg`;
}

export function avatarPath(uid: string): string {
  return `users/${uid}/avatar.jpg`;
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
