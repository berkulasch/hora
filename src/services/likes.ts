import {
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, FIREBASE_SETUP_MESSAGE } from '@/lib/firebase';
import { waitForFirestoreAuth } from '@/lib/waitForFirestoreAuth';

function likeRef(postId: string, uid: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return doc(db, 'posts', postId, 'likes', uid);
}

function postRef(postId: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return doc(db, 'posts', postId);
}

export async function likePost(postId: string, uid: string): Promise<void> {
  await waitForFirestoreAuth();
  await setDoc(likeRef(postId, uid), { uid, createdAt: serverTimestamp() });
  await updateDoc(postRef(postId), { likesCount: increment(1) });
}

export async function unlikePost(postId: string, uid: string): Promise<void> {
  await waitForFirestoreAuth();
  await deleteDoc(likeRef(postId, uid));
  await updateDoc(postRef(postId), { likesCount: increment(-1) });
}

export async function hasLiked(postId: string, uid: string): Promise<boolean> {
  await waitForFirestoreAuth();
  const snap = await getDoc(likeRef(postId, uid));
  return snap.exists();
}

/** Ids of top-level posts the given user has liked, newest-liked first. */
export function listenMyLikedPostIds(uid: string, onData: (postIds: string[]) => void): () => void {
  if (!db) {
    onData([]);
    return () => {};
  }
  const q = query(
    collectionGroup(db, 'likes'),
    where('uid', '==', uid),
    orderBy('createdAt', 'desc'),
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.ref.parent.parent!.id)),
    () => onData([]),
  );
}
