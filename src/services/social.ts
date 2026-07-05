import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db, FIREBASE_SETUP_MESSAGE } from '@/lib/firebase';
import { SocialPost } from '@/types';

function postsCollection() {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return collection(db, 'posts');
}

function mapPost(id: string, data: Record<string, unknown>): SocialPost {
  return {
    id,
    authorId: String(data.authorId ?? ''),
    authorUsername: String(data.authorUsername ?? ''),
    authorDisplayName: String(data.authorDisplayName ?? ''),
    content: String(data.content ?? ''),
    watchId: data.watchId ? String(data.watchId) : undefined,
    createdAt: (data.createdAt as { toMillis?: () => number })?.toMillis?.() ?? Date.now(),
  };
}

export async function createPost(input: {
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  content: string;
  watchId?: string;
}): Promise<void> {
  const trimmed = input.content.trim();
  if (!trimmed) throw new Error('Write something to share.');
  await addDoc(postsCollection(), {
    authorId: input.authorId,
    authorUsername: input.authorUsername,
    authorDisplayName: input.authorDisplayName,
    content: trimmed.slice(0, 500),
    watchId: input.watchId ?? null,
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
