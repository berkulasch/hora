import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, FIREBASE_SETUP_MESSAGE } from '@/lib/firebase';
import { UserProfile } from '@/types';

export async function ensureUserProfile(
  uid: string,
  defaults: { displayName?: string | null; email?: string | null },
): Promise<void> {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);

  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return;

  const fallbackName =
    defaults.displayName?.trim() ||
    defaults.email?.split('@')[0] ||
    `collector_${uid.slice(0, 6)}`;

  await setDoc(ref, {
    username: fallbackName.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
    displayName: fallbackName,
    photoURL: null,
    createdAt: serverTimestamp(),
  });
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  if (!db) return null;

  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    uid,
    username: data.username ?? '',
    displayName: data.displayName ?? '',
    photoURL: data.photoURL ?? undefined,
    bio: data.bio ?? undefined,
    location: data.location ?? undefined,
    createdAt: data.createdAt?.toMillis?.() ?? Date.now(),
    followersCount: data.followersCount ?? 0,
    followingCount: data.followingCount ?? 0,
  };
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<Pick<UserProfile, 'displayName' | 'username' | 'photoURL' | 'bio' | 'location'>>,
): Promise<void> {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  await updateDoc(doc(db, 'users', uid), patch);
}
