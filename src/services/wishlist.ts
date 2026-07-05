import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, FIREBASE_SETUP_MESSAGE } from '@/lib/firebase';
import { stripUndefined } from '@/lib/sanitize';
import { waitForFirestoreAuth } from '@/lib/waitForFirestoreAuth';
import { WishlistItem, WishlistPriority } from '@/types';

function path(uid: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return collection(db, 'users', uid, 'wishlist');
}

function itemRef(uid: string, itemId: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return doc(db, 'users', uid, 'wishlist', itemId);
}

export async function fetchWishlist(uid: string): Promise<WishlistItem[]> {
  const snap = await getDocs(path(uid));
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      watchId: data.watchId as string,
      addedAt: (data.addedAt as { toMillis?: () => number } | null)?.toMillis?.() ?? Date.now(),
      priority: data.priority as WishlistPriority | undefined,
      targetPriceUsd: data.targetPriceUsd as number | undefined,
      notes: data.notes as string | undefined,
      isPublic: data.isPublic as boolean | undefined,
      likesCount: data.likesCount as number | undefined,
    };
  });
}

export async function addToWishlist(uid: string, watchId: string): Promise<string> {
  await waitForFirestoreAuth();
  const writePath = `users/${uid}/wishlist`;
  console.log('[addToWishlist] uid:', uid, '| auth uid:', auth?.currentUser?.uid, '| authenticated:', !!auth?.currentUser, '| path:', writePath);
  const ref = await addDoc(path(uid), { watchId, addedAt: serverTimestamp() });
  console.log('[addToWishlist] success, doc id:', ref.id);
  return ref.id;
}

export async function removeFromWishlistByWatchId(uid: string, watchId: string): Promise<void> {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  const firestore = db;
  const matches = await getDocs(query(path(uid), where('watchId', '==', watchId)));
  await Promise.all(
    matches.docs.map((d) => deleteDoc(doc(firestore, 'users', uid, 'wishlist', d.id))),
  );
}

export async function removeWishlistItem(uid: string, itemId: string): Promise<void> {
  await deleteDoc(itemRef(uid, itemId));
}

export type WishlistItemUpdate = {
  priority?: WishlistPriority;
  targetPriceUsd?: number | null;
  notes?: string;
};

export async function updateWishlistItem(
  uid: string,
  itemId: string,
  update: WishlistItemUpdate,
): Promise<void> {
  await waitForFirestoreAuth();
  const writePath = `users/${uid}/wishlist/${itemId}`;
  console.log('[updateWishlistItem] uid:', uid, '| auth uid:', auth?.currentUser?.uid, '| authenticated:', !!auth?.currentUser, '| path:', writePath);
  const payload = stripUndefined(update as Record<string, unknown>);
  console.log('[updateWishlistItem] payload:', payload);
  await updateDoc(itemRef(uid, itemId), payload);
}
