import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  DocumentReference,
  getDoc,
  increment,
  limit,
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
import { Comment, Group, GroupMember, GroupMemberRole, GroupPost } from '@/types';

function groupsCollection() {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return collection(db, 'groups');
}

function groupRef(groupId: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return doc(db, 'groups', groupId);
}

function memberRef(groupId: string, uid: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return doc(db, 'groups', groupId, 'members', uid);
}

function membersCollection(groupId: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return collection(db, 'groups', groupId, 'members');
}

function groupPostsCollection(groupId: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return collection(db, 'groups', groupId, 'posts');
}

function groupPostRef(groupId: string, postId: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return doc(db, 'groups', groupId, 'posts', postId);
}

function groupPostLikeRef(groupId: string, postId: string, uid: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return doc(db, 'groups', groupId, 'posts', postId, 'likes', uid);
}

function groupPostCommentsCollection(groupId: string, postId: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return collection(db, 'groups', groupId, 'posts', postId, 'comments');
}

function groupPostCommentRef(groupId: string, postId: string, commentId: string) {
  if (!db) throw new Error(FIREBASE_SETUP_MESSAGE);
  return doc(db, 'groups', groupId, 'posts', postId, 'comments', commentId);
}

function mapGroup(id: string, data: Record<string, unknown>): Group {
  return {
    id,
    name: String(data.name ?? ''),
    description: data.description ? String(data.description) : undefined,
    coverPhotoUrl: data.coverPhotoUrl ? String(data.coverPhotoUrl) : null,
    visibility: 'public',
    creatorId: String(data.creatorId ?? ''),
    memberCount: Number(data.memberCount ?? 0),
    postCount: Number(data.postCount ?? 0),
    pinnedPostId: data.pinnedPostId ? String(data.pinnedPostId) : null,
    createdAt: (data.createdAt as { toMillis?: () => number })?.toMillis?.() ?? Date.now(),
  };
}

function mapMember(uid: string, data: Record<string, unknown>): GroupMember {
  return {
    uid,
    username: String(data.username ?? ''),
    displayName: String(data.displayName ?? ''),
    role: (data.role as GroupMemberRole) ?? 'member',
    joinedAt: (data.joinedAt as { toMillis?: () => number })?.toMillis?.() ?? Date.now(),
  };
}

function mapGroupPost(id: string, groupId: string, data: Record<string, unknown>): GroupPost {
  return {
    id,
    groupId,
    authorId: String(data.authorId ?? ''),
    authorUsername: String(data.authorUsername ?? ''),
    authorDisplayName: String(data.authorDisplayName ?? ''),
    content: String(data.content ?? ''),
    imageUrl: data.imageUrl ? String(data.imageUrl) : null,
    likesCount: Number(data.likesCount ?? 0),
    commentsCount: Number(data.commentsCount ?? 0),
    createdAt: (data.createdAt as { toMillis?: () => number })?.toMillis?.() ?? Date.now(),
  };
}

/** Pre-allocates a group id so a cover photo can be uploaded to a stable path first. */
export function newGroupRef(): DocumentReference {
  return doc(groupsCollection());
}

export async function createGroup(
  ref: DocumentReference,
  creator: { uid: string; username: string; displayName: string },
  input: { name: string; description?: string; coverPhotoUrl?: string | null },
): Promise<void> {
  const trimmed = input.name.trim();
  if (!trimmed) throw new Error('Give your group a name.');
  await waitForFirestoreAuth();
  await setDoc(ref, {
    name: trimmed.slice(0, 60),
    description: input.description?.trim().slice(0, 300) ?? '',
    coverPhotoUrl: input.coverPhotoUrl ?? null,
    visibility: 'public',
    creatorId: creator.uid,
    memberCount: 1,
    postCount: 0,
    pinnedPostId: null,
    createdAt: serverTimestamp(),
  });
  await setDoc(memberRef(ref.id, creator.uid), {
    uid: creator.uid,
    username: creator.username,
    displayName: creator.displayName,
    role: 'admin',
    joinedAt: serverTimestamp(),
  });
}

export async function joinGroup(
  groupId: string,
  member: { uid: string; username: string; displayName: string },
): Promise<void> {
  await waitForFirestoreAuth();
  await setDoc(memberRef(groupId, member.uid), {
    uid: member.uid,
    username: member.username,
    displayName: member.displayName,
    role: 'member',
    joinedAt: serverTimestamp(),
  });
  await updateDoc(groupRef(groupId), { memberCount: increment(1) });
}

export async function leaveGroup(groupId: string, uid: string): Promise<void> {
  await waitForFirestoreAuth();
  await deleteDoc(memberRef(groupId, uid));
  await updateDoc(groupRef(groupId), { memberCount: increment(-1) });
}

export async function getGroup(groupId: string): Promise<Group | null> {
  if (!db) return null;
  await waitForFirestoreAuth();
  const snap = await getDoc(groupRef(groupId));
  return snap.exists() ? mapGroup(snap.id, snap.data()) : null;
}

export function listenGroup(
  groupId: string,
  onData: (group: Group | null) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  if (!db) {
    onData(null);
    onLoading(false);
    return () => {};
  }
  onLoading(true);
  return onSnapshot(
    groupRef(groupId),
    (snap) => {
      onData(snap.exists() ? mapGroup(snap.id, snap.data()) : null);
      onLoading(false);
    },
    () => {
      onData(null);
      onLoading(false);
    },
  );
}

export async function getMembership(groupId: string, uid: string): Promise<GroupMember | null> {
  if (!db) return null;
  await waitForFirestoreAuth();
  const snap = await getDoc(memberRef(groupId, uid));
  return snap.exists() ? mapMember(snap.id, snap.data()) : null;
}

export function listenGroups(
  onData: (groups: Group[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  if (!db) {
    onData([]);
    onLoading(false);
    return () => {};
  }
  const q = query(groupsCollection(), orderBy('createdAt', 'desc'));
  onLoading(true);
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapGroup(d.id, d.data())));
      onLoading(false);
    },
    () => {
      onData([]);
      onLoading(false);
    },
  );
}

export function listenGroupMembers(
  groupId: string,
  onData: (members: GroupMember[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  if (!db) {
    onData([]);
    onLoading(false);
    return () => {};
  }
  const q = query(membersCollection(groupId), orderBy('joinedAt', 'asc'));
  onLoading(true);
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapMember(d.id, d.data())));
      onLoading(false);
    },
    () => {
      onData([]);
      onLoading(false);
    },
  );
}

/** Pre-allocates a group post id so a photo can be uploaded to a stable path first. */
export function newGroupPostRef(groupId: string): DocumentReference {
  return doc(groupPostsCollection(groupId));
}

export async function createGroupPost(
  ref: DocumentReference,
  groupId: string,
  input: {
    authorId: string;
    authorUsername: string;
    authorDisplayName: string;
    content: string;
    imageUrl?: string | null;
  },
): Promise<void> {
  const trimmed = input.content.trim();
  if (!trimmed) throw new Error('Write something to share.');
  await waitForFirestoreAuth();
  await setDoc(ref, {
    groupId,
    isGroupPost: true,
    authorId: input.authorId,
    authorUsername: input.authorUsername,
    authorDisplayName: input.authorDisplayName,
    content: trimmed.slice(0, 500),
    imageUrl: input.imageUrl ?? null,
    likesCount: 0,
    commentsCount: 0,
    createdAt: serverTimestamp(),
  });
  await updateDoc(groupRef(groupId), { postCount: increment(1) });
}

export async function deleteGroupPost(groupId: string, postId: string): Promise<void> {
  await waitForFirestoreAuth();
  await deleteDoc(groupPostRef(groupId, postId));
  await updateDoc(groupRef(groupId), { postCount: increment(-1) });
}

export function listenGroupPosts(
  groupId: string,
  onData: (posts: GroupPost[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  if (!db) {
    onData([]);
    onLoading(false);
    return () => {};
  }
  const q = query(groupPostsCollection(groupId), orderBy('createdAt', 'desc'));
  onLoading(true);
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapGroupPost(d.id, groupId, d.data())));
      onLoading(false);
    },
    () => {
      onData([]);
      onLoading(false);
    },
  );
}

export async function pinGroupPost(groupId: string, postId: string): Promise<void> {
  await waitForFirestoreAuth();
  await updateDoc(groupRef(groupId), { pinnedPostId: postId });
}

export async function unpinGroupPost(groupId: string): Promise<void> {
  await waitForFirestoreAuth();
  await updateDoc(groupRef(groupId), { pinnedPostId: null });
}

/** Ids of groups the given user belongs to, via a collection-group query over `members`. */
export function listenMyGroupIds(uid: string, onData: (groupIds: string[]) => void): () => void {
  if (!db) {
    onData([]);
    return () => {};
  }
  const q = query(collectionGroup(db, 'members'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.ref.parent.parent!.id)),
    () => onData([]),
  );
}

export async function fetchGroupsByIds(groupIds: string[]): Promise<Group[]> {
  if (!db || groupIds.length === 0) return [];
  const snaps = await Promise.all(groupIds.map((id) => getDoc(groupRef(id))));
  return snaps
    .filter((s) => s.exists())
    .map((s) => mapGroup(s.id, s.data() as Record<string, unknown>));
}

/** Recent posts across all public groups, newest first. */
export function listenCommunityFeed(
  onData: (posts: GroupPost[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  if (!db) {
    onData([]);
    onLoading(false);
    return () => {};
  }
  const q = query(
    collectionGroup(db, 'posts'),
    where('isGroupPost', '==', true),
    orderBy('createdAt', 'desc'),
    limit(30),
  );
  onLoading(true);
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => mapGroupPost(d.id, String(d.data().groupId ?? ''), d.data())),
      );
      onLoading(false);
    },
    () => {
      onData([]);
      onLoading(false);
    },
  );
}

export async function likeGroupPost(groupId: string, postId: string, uid: string): Promise<void> {
  await waitForFirestoreAuth();
  await setDoc(groupPostLikeRef(groupId, postId, uid), { uid, createdAt: serverTimestamp() });
  await updateDoc(groupPostRef(groupId, postId), { likesCount: increment(1) });
}

export async function unlikeGroupPost(groupId: string, postId: string, uid: string): Promise<void> {
  await waitForFirestoreAuth();
  await deleteDoc(groupPostLikeRef(groupId, postId, uid));
  await updateDoc(groupPostRef(groupId, postId), { likesCount: increment(-1) });
}

export async function hasLikedGroupPost(groupId: string, postId: string, uid: string): Promise<boolean> {
  await waitForFirestoreAuth();
  const snap = await getDoc(groupPostLikeRef(groupId, postId, uid));
  return snap.exists();
}

function mapGroupComment(id: string, postId: string, data: Record<string, unknown>): Comment {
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

export async function addGroupPostComment(
  groupId: string,
  postId: string,
  input: { authorId: string; authorUsername: string; authorDisplayName: string; content: string },
): Promise<void> {
  const trimmed = input.content.trim();
  if (!trimmed) throw new Error('Write a comment first.');
  await waitForFirestoreAuth();
  await setDoc(doc(groupPostCommentsCollection(groupId, postId)), {
    authorId: input.authorId,
    authorUsername: input.authorUsername,
    authorDisplayName: input.authorDisplayName,
    content: trimmed.slice(0, 500),
    createdAt: serverTimestamp(),
  });
  await updateDoc(groupPostRef(groupId, postId), { commentsCount: increment(1) });
}

export async function deleteGroupPostComment(groupId: string, postId: string, commentId: string): Promise<void> {
  await waitForFirestoreAuth();
  await deleteDoc(groupPostCommentRef(groupId, postId, commentId));
  await updateDoc(groupPostRef(groupId, postId), { commentsCount: increment(-1) });
}

export function listenGroupPostComments(
  groupId: string,
  postId: string,
  onData: (comments: Comment[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  if (!db) {
    onData([]);
    onLoading(false);
    return () => {};
  }
  const q = query(groupPostCommentsCollection(groupId, postId), orderBy('createdAt', 'asc'));
  onLoading(true);
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapGroupComment(d.id, postId, d.data())));
      onLoading(false);
    },
    () => {
      onData([]);
      onLoading(false);
    },
  );
}
