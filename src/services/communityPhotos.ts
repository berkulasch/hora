import {
  addDoc,
  collection,
  getDocs,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '@/lib/firebase';
import { waitForFirestoreAuth } from '@/lib/waitForFirestoreAuth';
import { CommunityPhoto } from '@/types';

const COLLECTION = 'communityPhotos';

function fromDoc(id: string, data: Record<string, unknown>): CommunityPhoto {
  return {
    id,
    userId: String(data.userId ?? ''),
    watchId: String(data.watchId ?? ''),
    imageUrl: String(data.imageUrl ?? ''),
    status: (data.status as CommunityPhoto['status']) ?? 'pending',
    uploadedAt: Number(data.uploadedAt ?? 0),
  };
}

// Only returns approved photos — pending/rejected are not surfaced to the app.
export async function fetchApprovedPhotosForWatch(watchId: string): Promise<CommunityPhoto[]> {
  if (!isFirebaseConfigured || !db) return [];

  await waitForFirestoreAuth();
  const snap = await getDocs(
    query(
      collection(db, COLLECTION),
      where('watchId', '==', watchId),
      where('status', '==', 'approved'),
      orderBy('uploadedAt', 'desc'),
    ),
  );
  return snap.docs.map((d) => fromDoc(d.id, d.data()));
}

export async function fetchUserSubmissions(userId: string): Promise<CommunityPhoto[]> {
  if (!isFirebaseConfigured || !db) return [];

  await waitForFirestoreAuth();
  const snap = await getDocs(
    query(
      collection(db, COLLECTION),
      where('userId', '==', userId),
      orderBy('uploadedAt', 'desc'),
    ),
  );
  return snap.docs.map((d) => fromDoc(d.id, d.data()));
}

// Submits a photo for review. Status starts as 'pending'.
// An admin Cloud Function or console action sets status to 'approved' or 'rejected'.
// On approval, a Cloud Function updates watch.communityPhotoUrl.
export async function submitCommunityPhoto(
  userId: string,
  watchId: string,
  imageUrl: string,
): Promise<CommunityPhoto> {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not configured');

  await waitForFirestoreAuth();
  const now = Date.now();
  const payload = {
    userId,
    watchId,
    imageUrl,
    status: 'pending' as const,
    uploadedAt: now,
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return { id: ref.id, ...payload };
}
