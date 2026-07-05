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
import { CollectionItem, WatchCondition, WatchPhoto, WarrantyStatus } from '@/types';

function path(uid: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return collection(db, 'users', uid, 'collection');
}

function itemRef(uid: string, itemId: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return doc(db, 'users', uid, 'collection', itemId);
}

function mapDoc(d: { id: string; data: () => Record<string, unknown> }): CollectionItem {
  const data = d.data() as Record<string, unknown>;
  const rawPhotos = Array.isArray(data.photos) ? data.photos : [];
  return {
    id: d.id,
    watchId: data.watchId as string,
    addedAt: (data.addedAt as { toMillis?: () => number } | null)?.toMillis?.() ?? Date.now(),
    collectionId: data.collectionId as string | undefined,

    photos: rawPhotos.map((p: Record<string, unknown>) => ({
      id: p.id as string,
      uri: p.uri as string,
      addedAt: p.addedAt as number,
    })) as WatchPhoto[],
    coverPhotoId: data.coverPhotoId as string | undefined,

    purchaseDate: data.purchaseDate as number | undefined,
    purchasePriceUsd: data.purchasePriceUsd as number | undefined,
    condition: data.condition as WatchCondition | undefined,
    warrantyStatus: data.warrantyStatus as WarrantyStatus | undefined,
    hasBoxAndPapers: data.hasBoxAndPapers as boolean | undefined,
    notes: data.notes as string | undefined,

    isPublic: data.isPublic as boolean | undefined,
    likesCount: data.likesCount as number | undefined,
  };
}

export async function fetchCollection(uid: string): Promise<CollectionItem[]> {
  const snap = await getDocs(path(uid));
  return snap.docs.map(mapDoc);
}

export async function addToCollection(
  uid: string,
  watchId: string,
  collectionId?: string | null,
): Promise<string> {
  await waitForFirestoreAuth();
  const writePath = `users/${uid}/collection`;
  console.log('[addToCollection] uid:', uid, '| auth uid:', auth?.currentUser?.uid, '| authenticated:', !!auth?.currentUser, '| path:', writePath, '| collectionId:', collectionId ?? null);
  const payload = { watchId, addedAt: serverTimestamp(), photos: [], collectionId: collectionId ?? null };
  console.log('[addToCollection] payload:', { watchId, addedAt: '<serverTimestamp>', photos: [], collectionId: collectionId ?? null });
  const ref = await addDoc(path(uid), payload);
  console.log('[addToCollection] success, doc id:', ref.id);
  return ref.id;
}

export async function removeFromCollectionByWatchId(uid: string, watchId: string): Promise<void> {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  const firestore = db;
  const matches = await getDocs(query(path(uid), where('watchId', '==', watchId)));
  await Promise.all(
    matches.docs.map((d) => deleteDoc(doc(firestore, 'users', uid, 'collection', d.id))),
  );
}

export async function removeCollectionItem(uid: string, itemId: string): Promise<void> {
  await deleteDoc(itemRef(uid, itemId));
}

// ─── Photos ────────────────────────────────────────────────────────────────

export async function addWatchPhoto(
  uid: string,
  itemId: string,
  photo: WatchPhoto,
): Promise<void> {
  const snap = await getDocs(query(path(uid), where('__name__', '==', itemId)));
  if (snap.empty) return;
  const existing = (snap.docs[0].data().photos ?? []) as WatchPhoto[];
  await updateDoc(itemRef(uid, itemId), { photos: [...existing, photo] });
}

export async function removeWatchPhoto(
  uid: string,
  itemId: string,
  photoId: string,
): Promise<void> {
  const snap = await getDocs(query(path(uid), where('__name__', '==', itemId)));
  if (snap.empty) return;
  const existing = (snap.docs[0].data().photos ?? []) as WatchPhoto[];
  const updated = existing.filter((p) => p.id !== photoId);
  const data: Record<string, unknown> = { photos: updated };
  // If the removed photo was the cover, clear coverPhotoId
  if (snap.docs[0].data().coverPhotoId === photoId) {
    data.coverPhotoId = null;
  }
  await updateDoc(itemRef(uid, itemId), data);
}

export async function setCoverPhoto(
  uid: string,
  itemId: string,
  photoId: string,
): Promise<void> {
  await updateDoc(itemRef(uid, itemId), { coverPhotoId: photoId });
}

// ─── Ownership details ──────────────────────────────────────────────────────

export type OwnershipDetails = {
  purchaseDate?: number;
  purchasePriceUsd?: number;
  condition?: WatchCondition;
  warrantyStatus?: WarrantyStatus;
  hasBoxAndPapers?: boolean;
  notes?: string;
};

export async function updateOwnershipDetails(
  uid: string,
  itemId: string,
  details: OwnershipDetails,
): Promise<void> {
  await waitForFirestoreAuth();
  const writePath = `users/${uid}/collection/${itemId}`;
  console.log('[updateOwnershipDetails] uid:', uid, '| auth uid:', auth?.currentUser?.uid, '| authenticated:', !!auth?.currentUser, '| path:', writePath);
  const payload = stripUndefined(details as Record<string, unknown>);
  console.log('[updateOwnershipDetails] payload:', payload);
  await updateDoc(itemRef(uid, itemId), payload);
}

// ─── Collection grouping ────────────────────────────────────────────────────

export async function moveToCollection(
  uid: string,
  itemId: string,
  collectionId: string | null,
): Promise<void> {
  await updateDoc(itemRef(uid, itemId), { collectionId: collectionId ?? null });
}

// ─── Visibility ─────────────────────────────────────────────────────────────

export async function setItemPublic(
  uid: string,
  itemId: string,
  isPublic: boolean,
): Promise<void> {
  await updateDoc(itemRef(uid, itemId), { isPublic });
}
