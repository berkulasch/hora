import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '@/lib/firebase';
import { waitForFirestoreAuth } from '@/lib/waitForFirestoreAuth';
import { Review } from '@/types';

const COLLECTION = 'reviews';

function fromDoc(id: string, data: Record<string, unknown>): Review {
  return {
    id,
    userId: String(data.userId ?? ''),
    watchId: String(data.watchId ?? ''),
    rating: Number(data.rating ?? 0),
    title: String(data.title ?? ''),
    review: String(data.review ?? ''),
    photos: Array.isArray(data.photos) ? (data.photos as string[]) : [],
    status: (data.status as Review['status']) ?? 'published',
    createdAt: Number(data.createdAt ?? 0),
    updatedAt: Number(data.updatedAt ?? 0),
  };
}

export async function fetchReviewsForWatch(watchId: string): Promise<Review[]> {
  if (!isFirebaseConfigured || !db) return [];

  await waitForFirestoreAuth();
  const snap = await getDocs(
    query(
      collection(db, COLLECTION),
      where('watchId', '==', watchId),
      where('status', '==', 'published'),
      orderBy('createdAt', 'desc'),
    ),
  );
  return snap.docs.map((d) => fromDoc(d.id, d.data()));
}

export async function fetchUserReviews(userId: string): Promise<Review[]> {
  if (!isFirebaseConfigured || !db) return [];

  await waitForFirestoreAuth();
  const snap = await getDocs(
    query(
      collection(db, COLLECTION),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc'),
    ),
  );
  return snap.docs.map((d) => fromDoc(d.id, d.data()));
}

export async function addReview(
  userId: string,
  watchId: string,
  data: { rating: number; title: string; review: string; photos?: string[] },
): Promise<Review> {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not configured');

  await waitForFirestoreAuth();
  const now = Date.now();
  const payload = {
    userId,
    watchId,
    rating: data.rating,
    title: data.title,
    review: data.review,
    photos: data.photos ?? [],
    status: 'published' as const,
    createdAt: now,
    updatedAt: now,
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return { id: ref.id, ...payload };
}

export async function updateReview(
  reviewId: string,
  data: Partial<Pick<Review, 'rating' | 'title' | 'review' | 'photos'>>,
): Promise<void> {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not configured');

  await waitForFirestoreAuth();
  await updateDoc(doc(db, COLLECTION, reviewId), { ...data, updatedAt: Date.now() });
}

export async function deleteReview(reviewId: string): Promise<void> {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not configured');

  await waitForFirestoreAuth();
  await deleteDoc(doc(db, COLLECTION, reviewId));
}
