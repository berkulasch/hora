import { newId, supabase, toMs } from '@/lib/supabase';
import { listenTable } from '@/lib/supabaseRealtime';
import { Comment, Group, GroupMember, GroupMemberRole, GroupPost } from '@/types';

export type GroupRef = { id: string };

type GroupRow = {
  id: string;
  name: string;
  description: string | null;
  cover_photo_url: string | null;
  creator_id: string;
  member_count: number;
  post_count: number;
  pinned_post_id: string | null;
  created_at: string;
};

type MemberRow = {
  group_id: string;
  user_id: string;
  username: string;
  display_name: string;
  role: string;
  joined_at: string;
};

type GroupPostRow = {
  id: string;
  group_id: string;
  author_id: string;
  author_username: string;
  author_display_name: string;
  content: string;
  image_url: string | null;
  likes_count: number;
  comments_count: number;
  created_at: string;
};

type GroupCommentRow = {
  id: string;
  post_id: string;
  author_id: string;
  author_username: string;
  author_display_name: string;
  content: string;
  created_at: string;
};

function mapGroup(row: GroupRow): Group {
  return {
    id: row.id,
    name: row.name ?? '',
    description: row.description || undefined,
    coverPhotoUrl: row.cover_photo_url,
    visibility: 'public',
    creatorId: row.creator_id,
    memberCount: row.member_count ?? 0,
    postCount: row.post_count ?? 0,
    pinnedPostId: row.pinned_post_id,
    createdAt: toMs(row.created_at),
  };
}

function mapMember(row: MemberRow): GroupMember {
  return {
    uid: row.user_id,
    username: row.username ?? '',
    displayName: row.display_name ?? '',
    role: (row.role as GroupMemberRole) ?? 'member',
    joinedAt: toMs(row.joined_at),
  };
}

function mapGroupPost(row: GroupPostRow): GroupPost {
  return {
    id: row.id,
    groupId: row.group_id,
    authorId: row.author_id,
    authorUsername: row.author_username ?? '',
    authorDisplayName: row.author_display_name ?? '',
    content: row.content ?? '',
    imageUrl: row.image_url,
    likesCount: row.likes_count ?? 0,
    commentsCount: row.comments_count ?? 0,
    createdAt: toMs(row.created_at),
  };
}

function mapGroupComment(row: GroupCommentRow): Comment {
  return {
    id: row.id,
    postId: row.post_id,
    authorId: row.author_id,
    authorUsername: row.author_username ?? '',
    authorDisplayName: row.author_display_name ?? '',
    content: row.content ?? '',
    createdAt: toMs(row.created_at),
  };
}

/** Pre-allocates a group id so a cover photo can be uploaded to a stable path first. */
export function newGroupRef(): GroupRef {
  return { id: newId() };
}

export async function createGroup(
  ref: GroupRef,
  creator: { uid: string; username: string; displayName: string },
  input: { name: string; description?: string; coverPhotoUrl?: string | null },
): Promise<void> {
  const trimmed = input.name.trim();
  if (!trimmed) throw new Error('Give your group a name.');

  const { error } = await supabase.from('groups').insert({
    id: ref.id,
    name: trimmed.slice(0, 60),
    description: input.description?.trim().slice(0, 300) ?? '',
    cover_photo_url: input.coverPhotoUrl ?? null,
    visibility: 'public',
    creator_id: creator.uid,
  });
  if (error) throw new Error(error.message);

  const { error: memberError } = await supabase.from('group_members').insert({
    group_id: ref.id,
    user_id: creator.uid,
    username: creator.username,
    display_name: creator.displayName,
    role: 'admin',
  });
  if (memberError) throw new Error(memberError.message);
}

export async function joinGroup(
  groupId: string,
  member: { uid: string; username: string; displayName: string },
): Promise<void> {
  const { error } = await supabase.from('group_members').insert({
    group_id: groupId,
    user_id: member.uid,
    username: member.username,
    display_name: member.displayName,
    role: 'member',
  });
  if (error && !error.message.toLowerCase().includes('duplicate')) {
    throw new Error(error.message);
  }
}

export async function leaveGroup(groupId: string, uid: string): Promise<void> {
  const { error } = await supabase
    .from('group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', uid);
  if (error) throw new Error(error.message);
}

export async function getGroup(groupId: string): Promise<Group | null> {
  const { data, error } = await supabase
    .from('groups')
    .select('*')
    .eq('id', groupId)
    .maybeSingle();
  if (error || !data) return null;
  return mapGroup(data as GroupRow);
}

export function listenGroup(
  groupId: string,
  onData: (group: Group | null) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  return listenTable({
    table: 'groups',
    filter: `id=eq.${groupId}`,
    fetch: () => getGroup(groupId),
    onData,
    onLoading,
    fallback: null,
  });
}

export async function getMembership(groupId: string, uid: string): Promise<GroupMember | null> {
  const { data, error } = await supabase
    .from('group_members')
    .select('*')
    .eq('group_id', groupId)
    .eq('user_id', uid)
    .maybeSingle();
  if (error || !data) return null;
  return mapMember(data as MemberRow);
}

export function listenGroups(
  onData: (groups: Group[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  return listenTable({
    table: 'groups',
    fetch: async () => {
      const { data, error } = await supabase
        .from('groups')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      return ((data ?? []) as GroupRow[]).map(mapGroup);
    },
    onData,
    onLoading,
    fallback: [],
  });
}

export function listenGroupMembers(
  groupId: string,
  onData: (members: GroupMember[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  return listenTable({
    table: 'group_members',
    filter: `group_id=eq.${groupId}`,
    fetch: async () => {
      const { data, error } = await supabase
        .from('group_members')
        .select('*')
        .eq('group_id', groupId)
        .order('joined_at', { ascending: true });
      if (error) throw new Error(error.message);
      return ((data ?? []) as MemberRow[]).map(mapMember);
    },
    onData,
    onLoading,
    fallback: [],
  });
}

/** Pre-allocates a group post id so a photo can be uploaded to a stable path first. */
export function newGroupPostRef(_groupId: string): GroupRef {
  return { id: newId() };
}

export async function createGroupPost(
  ref: GroupRef,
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
  const { error } = await supabase.from('group_posts').insert({
    id: ref.id,
    group_id: groupId,
    author_id: input.authorId,
    author_username: input.authorUsername,
    author_display_name: input.authorDisplayName,
    content: trimmed.slice(0, 500),
    image_url: input.imageUrl ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function deleteGroupPost(groupId: string, postId: string): Promise<void> {
  const { error } = await supabase
    .from('group_posts')
    .delete()
    .eq('group_id', groupId)
    .eq('id', postId);
  if (error) throw new Error(error.message);
}

export function listenGroupPosts(
  groupId: string,
  onData: (posts: GroupPost[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  return listenTable({
    table: 'group_posts',
    filter: `group_id=eq.${groupId}`,
    fetch: async () => {
      const { data, error } = await supabase
        .from('group_posts')
        .select('*')
        .eq('group_id', groupId)
        .order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      return ((data ?? []) as GroupPostRow[]).map(mapGroupPost);
    },
    onData,
    onLoading,
    fallback: [],
  });
}

export async function pinGroupPost(groupId: string, postId: string): Promise<void> {
  const { error } = await supabase
    .from('groups')
    .update({ pinned_post_id: postId })
    .eq('id', groupId);
  if (error) throw new Error(error.message);
}

export async function unpinGroupPost(groupId: string): Promise<void> {
  const { error } = await supabase
    .from('groups')
    .update({ pinned_post_id: null })
    .eq('id', groupId);
  if (error) throw new Error(error.message);
}

/** Ids of groups the given user belongs to. */
export function listenMyGroupIds(uid: string, onData: (groupIds: string[]) => void): () => void {
  return listenTable({
    table: 'group_members',
    filter: `user_id=eq.${uid}`,
    fetch: async () => {
      const { data, error } = await supabase
        .from('group_members')
        .select('group_id')
        .eq('user_id', uid);
      if (error) throw new Error(error.message);
      return ((data ?? []) as { group_id: string }[]).map((row) => row.group_id);
    },
    onData,
    fallback: [],
  });
}

export async function fetchGroupsByIds(groupIds: string[]): Promise<Group[]> {
  if (groupIds.length === 0) return [];
  const { data, error } = await supabase.from('groups').select('*').in('id', groupIds);
  if (error) return [];
  return ((data ?? []) as GroupRow[]).map(mapGroup);
}

/** Recent posts across all public groups, newest first. */
export function listenCommunityFeed(
  onData: (posts: GroupPost[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  return listenTable({
    table: 'group_posts',
    fetch: async () => {
      const { data, error } = await supabase
        .from('group_posts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(30);
      if (error) throw new Error(error.message);
      return ((data ?? []) as GroupPostRow[]).map(mapGroupPost);
    },
    onData,
    onLoading,
    fallback: [],
  });
}

export async function likeGroupPost(groupId: string, postId: string, uid: string): Promise<void> {
  const { error } = await supabase.from('group_post_likes').insert({
    post_id: postId,
    user_id: uid,
  });
  if (error && !error.message.toLowerCase().includes('duplicate')) {
    throw new Error(error.message);
  }
}

export async function unlikeGroupPost(groupId: string, postId: string, uid: string): Promise<void> {
  const { error } = await supabase
    .from('group_post_likes')
    .delete()
    .eq('post_id', postId)
    .eq('user_id', uid);
  if (error) throw new Error(error.message);
}

export async function hasLikedGroupPost(
  groupId: string,
  postId: string,
  uid: string,
): Promise<boolean> {
  const { data } = await supabase
    .from('group_post_likes')
    .select('post_id')
    .eq('post_id', postId)
    .eq('user_id', uid)
    .maybeSingle();
  return data != null;
}

export async function addGroupPostComment(
  groupId: string,
  postId: string,
  input: { authorId: string; authorUsername: string; authorDisplayName: string; content: string },
): Promise<void> {
  const trimmed = input.content.trim();
  if (!trimmed) throw new Error('Write a comment first.');
  const { error } = await supabase.from('group_post_comments').insert({
    post_id: postId,
    author_id: input.authorId,
    author_username: input.authorUsername,
    author_display_name: input.authorDisplayName,
    content: trimmed.slice(0, 500),
  });
  if (error) throw new Error(error.message);
}

export async function deleteGroupPostComment(
  groupId: string,
  postId: string,
  commentId: string,
): Promise<void> {
  const { error } = await supabase
    .from('group_post_comments')
    .delete()
    .eq('post_id', postId)
    .eq('id', commentId);
  if (error) throw new Error(error.message);
}

export function listenGroupPostComments(
  groupId: string,
  postId: string,
  onData: (comments: Comment[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  return listenTable({
    table: 'group_post_comments',
    filter: `post_id=eq.${postId}`,
    fetch: async () => {
      const { data, error } = await supabase
        .from('group_post_comments')
        .select('*')
        .eq('post_id', postId)
        .order('created_at', { ascending: true });
      if (error) throw new Error(error.message);
      return ((data ?? []) as GroupCommentRow[]).map(mapGroupComment);
    },
    onData,
    onLoading,
    fallback: [],
  });
}
