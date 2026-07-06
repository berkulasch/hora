import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, FIREBASE_SETUP_MESSAGE } from '@/lib/firebase';
import { waitForFirestoreAuth } from '@/lib/waitForFirestoreAuth';
import { Comment } from '@/types';

function commentsCollection(postId: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return collection(db, 'posts', postId, 'comments');
}

function postRef(postId: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return doc(db, 'posts', postId);
}

function commentRef(postId: string, commentId: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return doc(db, 'posts', postId, 'comments', commentId);
}

function mapComment(id: string, postId: string, data: Record<string, unknown>): Comment {
  return {
    id,
    postId,
    authorId: String(data.authorId ?? ''),
    authorUsername: String(data.authorUsername ?? ''),
    authorDisplayName: String(data.authorDisplayName ?? ''),
    content: String(data.content ?? ''),
    createdAt: (data.createdAt as { toMillis?: () => number })?.toMillis?.() ?? Date.now(),
  };
}

export async function addComment(
  postId: string,
  input: { authorId: string; authorUsername: string; authorDisplayName: string; content: string },
): Promise<void> {
  const trimmed = input.content.trim();
  if (!trimmed) throw new Error('Write a comment first.');
  await waitForFirestoreAuth();
  await addDoc(commentsCollection(postId), {
    authorId: input.authorId,
    authorUsername: input.authorUsername,
    authorDisplayName: input.authorDisplayName,
    content: trimmed.slice(0, 500),
    createdAt: serverTimestamp(),
  });
  await updateDoc(postRef(postId), { commentsCount: increment(1) });
}

export async function deleteComment(postId: string, commentId: string): Promise<void> {
  await waitForFirestoreAuth();
  await deleteDoc(commentRef(postId, commentId));
  await updateDoc(postRef(postId), { commentsCount: increment(-1) });
}

export function listenComments(
  postId: string,
  onData: (comments: Comment[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  if (!db) {
    onData([]);
    onLoading(false);
    return () => {};
  }
  const q = query(commentsCollection(postId), orderBy('createdAt', 'asc'));
  onLoading(true);
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapComment(d.id, postId, d.data())));
      onLoading(false);
    },
    () => {
      onData([]);
      onLoading(false);
    },
  );
}
