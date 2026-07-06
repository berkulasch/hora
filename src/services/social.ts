import {
  collection,
  doc,
  DocumentReference,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, FIREBASE_SETUP_MESSAGE } from '@/lib/firebase';
import { SocialPost } from '@/types';

function postsCollection() {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return collection(db, 'posts');
}

/**
 * Pre-allocates a post id before the doc is written, so a photo can be
 * uploaded to a stable Storage path (`postPhotoPath(uid, ref.id)`) first.
 */
export function newPostRef(): DocumentReference {
  return doc(postsCollection());
}

function mapPost(id: string, data: Record<string, unknown>): SocialPost {
  return {
    id,
    authorId: String(data.authorId ?? ''),
    authorUsername: String(data.authorUsername ?? ''),
    authorDisplayName: String(data.authorDisplayName ?? ''),
    content: String(data.content ?? ''),
    watchId: data.watchId ? String(data.watchId) : undefined,
    imageUrl: data.imageUrl ? String(data.imageUrl) : null,
    likesCount: Number(data.likesCount ?? 0),
    commentsCount: Number(data.commentsCount ?? 0),
    createdAt: (data.createdAt as { toMillis?: () => number })?.toMillis?.() ?? Date.now(),
  };
}

export async function createPost(
  ref: DocumentReference,
  input: {
    authorId: string;
    authorUsername: string;
    authorDisplayName: string;
    content: string;
    watchId?: string;
    imageUrl?: string | null;
  },
): Promise<void> {
  const trimmed = input.content.trim();
  if (!trimmed) throw new Error('Write something to share.');
  await setDoc(ref, {
    authorId: input.authorId,
    authorUsername: input.authorUsername,
    authorDisplayName: input.authorDisplayName,
    content: trimmed.slice(0, 500),
    watchId: input.watchId ?? null,
    imageUrl: input.imageUrl ?? null,
    likesCount: 0,
    commentsCount: 0,
    createdAt: serverTimestamp(),
  });
}

export function listenFeedPosts(
  authorIds: string[],
  onData: (posts: SocialPost[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  if (!db || authorIds.length === 0) {
    onData([]);
    onLoading(false);
    return () => {};
  }

  const unique = [...new Set(authorIds)].slice(0, 30);
  const q = query(
    postsCollection(),
    where('authorId', 'in', unique),
    orderBy('createdAt', 'desc'),
  );

  onLoading(true);
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapPost(d.id, d.data())));
      onLoading(false);
    },
    () => {
      onData([]);
      onLoading(false);
    },
  );
}

/** Fetches posts by id, preserving the order of `postIds`. Skips ids that no longer exist. */
export async function fetchPostsByIds(postIds: string[]): Promise<SocialPost[]> {
  if (!db || postIds.length === 0) return [];
  const snaps = await Promise.all(postIds.map((id) => getDoc(doc(postsCollection(), id))));
  const byId = new Map(
    snaps.filter((s) => s.exists()).map((s) => [s.id, mapPost(s.id, s.data() as Record<string, unknown>)]),
  );
  return postIds.map((id) => byId.get(id)).filter((p): p is SocialPost => p != null);
}

export function listenUserPosts(
  authorId: string,
  onData: (posts: SocialPost[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  if (!db) {
    onData([]);
    onLoading(false);
    return () => {};
  }

  const q = query(postsCollection(), where('authorId', '==', authorId), orderBy('createdAt', 'desc'));

  onLoading(true);
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapPost(d.id, d.data())));
      onLoading(false);
    },
    () => {
      onData([]);
      onLoading(false);
    },
  );
}
