import { isSupabaseConfigured, newId, supabase, SUPABASE_SETUP_MESSAGE, toMs } from '@/lib/supabase';
import { listenTable } from '@/lib/supabaseRealtime';
import { deletePhoto, roomCoverPath, roomPostPhotoPath, uploadPhoto } from '@/services/storage';
import { Group, GroupMember, GroupPost, SharedWatchPhoto } from '@/types';

// Rooms are stored in the `groups` family of tables. Reads are gated by RLS to
// members only; creation/joining go through security-definer RPCs so a room is
// never visible before its code has been redeemed.

type GroupRow = {
  id: string;
  name: string;
  description: string;
  visibility: 'public' | 'private';
  invite_code: string;
  creator_id: string;
  cover_photo_url: string | null;
  member_count: number;
  post_count: number;
  created_at: string;
};

function mapGroup(row: GroupRow): Group {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    visibility: row.visibility,
    inviteCode: row.invite_code,
    creatorId: row.creator_id,
    photoURL: row.cover_photo_url ?? undefined,
    memberCount: row.member_count ?? 0,
    postCount: row.post_count ?? 0,
    createdAt: toMs(row.created_at),
  };
}

type MemberRow = {
  group_id: string;
  user_id: string;
  username: string;
  display_name: string;
  role: 'admin' | 'member';
  joined_at: string;
};

function mapMember(row: MemberRow): GroupMember {
  return {
    uid: row.user_id,
    username: row.username ?? '',
    displayName: row.display_name ?? '',
    role: row.role,
    joinedAt: toMs(row.joined_at),
  };
}

type PostRow = {
  id: string;
  group_id: string;
  author_id: string;
  author_username: string;
  author_display_name: string;
  content: string;
  image_url: string | null;
  shared_photo_url: string | null;
  shared_watch_id: string | null;
  shared_watch_label: string | null;
  shared_owner_id: string | null;
  shared_owner_username: string | null;
  likes_count: number;
  comments_count: number;
  created_at: string;
};

function mapPost(row: PostRow): GroupPost {
  return {
    id: row.id,
    groupId: row.group_id,
    authorId: row.author_id,
    authorUsername: row.author_username ?? '',
    authorDisplayName: row.author_display_name ?? '',
    content: row.content ?? '',
    imageUrl: row.image_url,
    shared:
      row.shared_photo_url && row.shared_watch_id
        ? {
            photoUrl: row.shared_photo_url,
            watchId: row.shared_watch_id,
            label: row.shared_watch_label ?? '',
            ownerId: row.shared_owner_id,
            ownerUsername: row.shared_owner_username,
          }
        : null,
    likesCount: row.likes_count ?? 0,
    commentsCount: row.comments_count ?? 0,
    createdAt: toMs(row.created_at),
  };
}

function requireSupabase(): void {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);
}

// PostgREST returns PGRST202 when an RPC is missing — i.e. rooms_migration.sql
// hasn't been run on this project yet. Say so instead of leaking the raw error.
function rpcError(error: { code?: string; message: string }): Error {
  if (error.code === 'PGRST202' || /schema cache/i.test(error.message)) {
    return new Error(
      'Rooms are not set up on the backend yet. Run supabase/rooms_migration.sql in the Supabase SQL editor.',
    );
  }
  return new Error(error.message);
}

export async function createRoom(name: string, description = ''): Promise<Group> {
  requireSupabase();
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Give your room a name.');
  const { data, error } = await supabase.rpc('create_room', {
    p_name: trimmed.slice(0, 60),
    p_description: description.trim(),
  });
  if (error) throw rpcError(error);
  return mapGroup(data as GroupRow);
}

/** Redeems an invite code; returns the room id. Idempotent for existing members. */
export async function joinRoomByCode(code: string): Promise<string> {
  requireSupabase();
  const cleaned = code.replace(/[\s-]/g, '').toUpperCase();
  if (cleaned.length < 4) throw new Error('Enter the invite code.');
  const { data, error } = await supabase.rpc('join_room_by_code', { p_code: cleaned });
  if (error) {
    if (error.message.toLowerCase().includes('invalid code')) {
      throw new Error('No room matches that code.');
    }
    throw rpcError(error);
  }
  return data as string;
}

export async function regenerateRoomCode(groupId: string): Promise<string> {
  requireSupabase();
  const { data, error } = await supabase.rpc('regenerate_room_code', { p_group: groupId });
  if (error) throw rpcError(error);
  return data as string;
}

/**
 * Sets or clears the room's picture. Only the host can: RLS on `groups`
 * allows updates by the creator alone. Returns the new URL (cache-busted, so
 * a replaced picture shows at once) or undefined when cleared.
 */
export async function setRoomPhoto(groupId: string, uid: string, localUri: string | null): Promise<string | undefined> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);
  let url: string | null = null;
  if (localUri) url = `${await uploadPhoto(localUri, roomCoverPath(uid, groupId))}?v=${Date.now()}`;
  const { error } = await supabase.from('groups').update({ cover_photo_url: url }).eq('id', groupId);
  if (error) throw new Error(error.message);
  if (!localUri) void deletePhoto(roomCoverPath(uid, groupId));
  return url ?? undefined;
}

export async function fetchRoom(groupId: string): Promise<Group | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.from('groups').select('*').eq('id', groupId).maybeSingle();
  if (error || !data) return null;
  return mapGroup(data as GroupRow);
}

async function fetchMyRooms(uid: string): Promise<Group[]> {
  const { data, error } = await supabase
    .from('group_members')
    .select('joined_at, group:groups(*)')
    .eq('user_id', uid)
    .order('joined_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as { group: GroupRow | null }[])
    .map((row) => row.group)
    .filter((g): g is GroupRow => g != null)
    .map(mapGroup);
}

export function listenMyRooms(
  uid: string,
  onData: (rooms: Group[]) => void,
  onLoading?: (loading: boolean) => void,
): () => void {
  return listenTable({
    table: 'group_members',
    filter: `user_id=eq.${uid}`,
    // Counts and names live on `groups`; RLS limits these events to rooms
    // the user belongs to.
    alsoWatch: ['groups'],
    fetch: () => fetchMyRooms(uid),
    onData,
    onLoading,
    ownsDeleted: (old) => old.user_id === uid,
    fallback: [],
  });
}

export async function fetchRoomMembers(groupId: string): Promise<GroupMember[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('group_members')
    .select('*')
    .eq('group_id', groupId)
    .order('joined_at', { ascending: true });
  if (error) return [];
  return ((data ?? []) as MemberRow[]).map(mapMember);
}

export function listenRoomMembers(
  groupId: string,
  onData: (members: GroupMember[]) => void,
  onLoading?: (loading: boolean) => void,
): () => void {
  return listenTable({
    table: 'group_members',
    filter: `group_id=eq.${groupId}`,
    fetch: () => fetchRoomMembers(groupId),
    onData,
    onLoading,
    ownsDeleted: (old) => old.group_id === groupId,
    fallback: [],
  });
}

/** Leaves a room, or (as creator) removes another member. */
export async function removeRoomMember(groupId: string, uid: string): Promise<void> {
  requireSupabase();
  const { error } = await supabase
    .from('group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', uid);
  if (error) throw new Error(error.message);
}

export async function deleteRoom(groupId: string): Promise<void> {
  requireSupabase();
  const { error } = await supabase.from('groups').delete().eq('id', groupId);
  if (error) throw new Error(error.message);
}

export function listenRoomPosts(
  groupId: string,
  onData: (posts: GroupPost[]) => void,
  onLoading?: (loading: boolean) => void,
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
      return ((data ?? []) as PostRow[]).map(mapPost);
    },
    onData,
    onLoading,
    // group_posts uses the default replica identity, so a DELETE carries only
    // the primary key; match it against the posts on screen.
    ownsDeleted: (old, posts) => posts.some((p) => p.id === old.id),
    fallback: [],
  });
}

/** One room post, e.g. the shared watch a topic is about. */
export async function fetchRoomPost(postId: string): Promise<GroupPost | null> {
  requireSupabase();
  const { data, error } = await supabase.from('group_posts').select('*').eq('id', postId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapPost(data as PostRow) : null;
}

export async function createRoomPost(
  groupId: string,
  input: {
    authorId: string;
    authorUsername: string;
    authorDisplayName: string;
    content: string;
    /** Local file URI of an attached photo. */
    imageUri?: string | null;
    /** A watch picture forwarded from elsewhere in the app. */
    shared?: SharedWatchPhoto | null;
  },
): Promise<void> {
  requireSupabase();
  const trimmed = input.content.trim();
  if (!trimmed && !input.imageUri && !input.shared) throw new Error('Write something or add a photo.');

  // Pre-allocate the id so the photo lands at a stable path tied to the post.
  const postId = newId();
  const photoPath = input.imageUri ? roomPostPhotoPath(input.authorId, groupId, postId) : null;
  const imageUrl = input.imageUri && photoPath ? await uploadPhoto(input.imageUri, photoPath) : null;

  const { error } = await supabase.from('group_posts').insert({
    id: postId,
    group_id: groupId,
    author_id: input.authorId,
    author_username: input.authorUsername,
    author_display_name: input.authorDisplayName,
    content: trimmed.slice(0, 500),
    image_url: imageUrl,
    shared_photo_url: input.shared?.photoUrl ?? null,
    shared_watch_id: input.shared?.watchId ?? null,
    shared_watch_label: input.shared ? input.shared.label.slice(0, 120) : null,
    // The server fills in the owner's username from this id.
    shared_owner_id: input.shared?.ownerId ?? null,
  });
  if (error) {
    if (photoPath) await deletePhoto(photoPath);
    throw new Error(error.message);
  }
}

export async function deleteRoomPost(post: GroupPost): Promise<void> {
  requireSupabase();
  const { error } = await supabase.from('group_posts').delete().eq('id', post.id);
  if (error) throw new Error(error.message);
  // Best-effort: storage RLS only lets the author remove their own file, so a
  // creator deleting someone else's post leaves the object behind.
  if (post.imageUrl) await deletePhoto(roomPostPhotoPath(post.authorId, post.groupId, post.id));
}
