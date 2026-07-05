import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, FIREBASE_SETUP_MESSAGE } from '@/lib/firebase';
import { stripUndefined } from '@/lib/sanitize';
import { waitForFirestoreAuth } from '@/lib/waitForFirestoreAuth';
import { UserCollection } from '@/types';

function path(uid: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return collection(db, 'users', uid, 'userCollections');
}

function colRef(uid: string, id: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return doc(db, 'users', uid, 'userCollections', id);
}

function mapDoc(d: { id: string; data: () => Record<string, unknown> }): UserCollection {
  const data = d.data();
  return {
    id: d.id,
    name: data.name as string,
    description: data.description as string | undefined,
    icon: (data.icon as string) ?? 'watch',
    color: (data.color as string) ?? '#D4AF37',
    coverPhotoUri: data.coverPhotoUri as string | undefined,
    createdAt: (data.createdAt as { toMillis?: () => number } | null)?.toMillis?.() ?? Date.now(),
    pinned: data.pinned as boolean | undefined,
    isPublic: data.isPublic as boolean | undefined,
    followersCount: data.followersCount as number | undefined,
    likesCount: data.likesCount as number | undefined,
  };
}

export type UserCollectionInput = {
  name: string;
  description?: string;
  icon: string;
  color: string;
  coverPhotoUri?: string;
};

export async function createUserCollection(
  uid: string,
  input: UserCollectionInput,
): Promise<string> {
  await waitForFirestoreAuth();
  const writePath = `users/${uid}/userCollections`;
  console.log('[createUserCollection] uid:', uid, '| auth uid:', auth?.currentUser?.uid, '| authenticated:', !!auth?.currentUser, '| path:', writePath);
  const payload = {
    name: input.name,
    description: input.description ?? '',
    icon: input.icon || 'watch',
    color: input.color || '#D4AF37',
    coverPhotoUri: input.coverPhotoUri ?? null,
    createdAt: serverTimestamp(),
    isPublic: false,
  };
  console.log('[createUserCollection] payload:', payload);
  const ref = await addDoc(path(uid), payload);
  console.log('[createUserCollection] success, doc id:', ref.id);
  return ref.id;
}

export async function updateUserCollection(
  uid: string,
  id: string,
  input: Partial<UserCollectionInput>,
): Promise<void> {
  await waitForFirestoreAuth();
  const writePath = `users/${uid}/userCollections/${id}`;
  console.log('[updateUserCollection] uid:', uid, '| auth uid:', auth?.currentUser?.uid, '| authenticated:', !!auth?.currentUser, '| path:', writePath);
  const payload = stripUndefined(input as Record<string, unknown>);
  console.log('[updateUserCollection] payload:', payload);
  await updateDoc(colRef(uid, id), payload);
  console.log('[updateUserCollection] success');
}

export async function deleteUserCollection(uid: string, id: string): Promise<void> {
  await waitForFirestoreAuth();
  const writePath = `users/${uid}/userCollections/${id}`;
  console.log('[deleteUserCollection] uid:', uid, '| auth uid:', auth?.currentUser?.uid, '| path:', writePath);
  await deleteDoc(colRef(uid, id));
  console.log('[deleteUserCollection] success');
}

export function listenUserCollections(
  uid: string,
  onData: (items: UserCollection[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  if (!db) {
    onData([]);
    onLoading(false);
    return () => {};
  }
  onLoading(true);
  const q = query(path(uid), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map(mapDoc));
      onLoading(false);
    },
    () => {
      onData([]);
      onLoading(false);
    },
  );
}
