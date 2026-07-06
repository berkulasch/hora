import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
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
import { FollowingEntry, UserProfile } from '@/types';

function followingPath(uid: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return collection(db, 'users', uid, 'following');
}

export async function followUser(
  uid: string,
  target: Pick<UserProfile, 'uid' | 'username' | 'displayName'>,
): Promise<void> {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  if (uid === target.uid) return;
  await setDoc(doc(followingPath(uid), target.uid), {
    username: target.username,
    displayName: target.displayName,
    followedAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'users', uid), { followingCount: increment(1) });
  await updateDoc(doc(db, 'users', target.uid), { followersCount: increment(1) });
}

export async function unfollowUser(uid: string, targetUid: string): Promise<void> {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  await deleteDoc(doc(db, 'users', uid, 'following', targetUid));
  await updateDoc(doc(db, 'users', uid), { followingCount: increment(-1) });
  await updateDoc(doc(db, 'users', targetUid), { followersCount: increment(-1) });
}

export async function fetchFollowing(uid: string): Promise<FollowingEntry[]> {
  const snap = await getDocs(query(followingPath(uid), orderBy('followedAt', 'desc')));
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      uid: d.id,
      username: data.username ?? '',
      displayName: data.displayName ?? '',
      followedAt: data.followedAt?.toMillis?.() ?? Date.now(),
    };
  });
}

export function listenFollowing(
  uid: string,
  onData: (entries: FollowingEntry[]) => void,
): () => void {
  const firestore = db!;
  const q = query(followingPath(uid), orderBy('followedAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            uid: d.id,
            username: data.username ?? '',
            displayName: data.displayName ?? '',
            followedAt: data.followedAt?.toMillis?.() ?? Date.now(),
          };
        }),
      );
    },
    () => onData([]),
  );
}

export async function isFollowing(uid: string, targetUid: string): Promise<boolean> {
  if (!db) return false;
  const snap = await getDoc(doc(db, 'users', uid, 'following', targetUid));
  return snap.exists();
}

export async function searchUsers(
  term: string,
  excludeUid?: string,
): Promise<UserProfile[]> {
  if (!db) return [];
  const normalized = term.trim().toLowerCase();
  if (normalized.length < 2) return [];

  const snap = await getDocs(
    query(
      collection(db, 'users'),
      where('username', '>=', normalized),
      where('username', '<=', `${normalized}\uf8ff`),
    ),
  );

  return snap.docs
    .map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        username: data.username ?? '',
        displayName: data.displayName ?? '',
        photoURL: data.photoURL ?? undefined,
        createdAt: data.createdAt?.toMillis?.() ?? Date.now(),
      };
    })
    .filter((p) => p.uid !== excludeUid);
}
