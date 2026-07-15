import { newId, supabase, toMs } from '@/lib/supabase';
import { listenTable } from '@/lib/supabaseRealtime';
import { SocialPost } from '@/types';

const TABLE = 'posts';

export type PostRef = { id: string };

/**
 * Pre-allocates a post id before the row is written, so a photo can be
 * uploaded to a stable storage path (`postPhotoPath(uid, ref.id)`) first.
 */
export function newPostRef(): PostRef {
  return { id: newId() };
}

type PostRow = {
  id: string;
  author_id: string;
  author_username: string;
  author_display_name: string;
  content: string;
  watch_id: string | null;
  image_url: string | null;
  likes_count: number;
  comments_count: number;
  created_at: string;
};

function mapPost(row: PostRow): SocialPost {
  return {
    id: row.id,
    authorId: row.author_id,
    authorUsername: row.author_username ?? '',
    authorDisplayName: row.author_display_name ?? '',
    content: row.content ?? '',
    watchId: row.watch_id ?? undefined,
    imageUrl: row.image_url,
    likesCount: row.likes_count ?? 0,
    commentsCount: row.comments_count ?? 0,
    createdAt: toMs(row.created_at),
  };
}

export async function createPost(
  ref: PostRef,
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
  const { error } = await supabase.from(TABLE).insert({
    id: ref.id,
    author_id: input.authorId,
    author_username: input.authorUsername,
    author_display_name: input.authorDisplayName,
    content: trimmed.slice(0, 500),
    watch_id: input.watchId ?? null,
    image_url: input.imageUrl ?? null,
  });
  if (error) throw new Error(error.message);
}

async function fetchFeedPosts(authorIds: string[]): Promise<SocialPost[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .in('author_id', authorIds)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as PostRow[]).map(mapPost);
}

export function listenFeedPosts(
  authorIds: string[],
  onData: (posts: SocialPost[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  if (authorIds.length === 0) {
    onData([]);
    onLoading(false);
    return () => {};
  }

  const unique = [...new Set(authorIds)].slice(0, 30);
  return listenTable({
    table: TABLE,
    fetch: () => fetchFeedPosts(unique),
    onData,
    onLoading,
    fallback: [],
  });
}

/** Fetches posts by id, preserving the order of `postIds`. Skips ids that no longer exist. */
export async function fetchPostsByIds(postIds: string[]): Promise<SocialPost[]> {
  if (postIds.length === 0) return [];
  const { data, error } = await supabase.from(TABLE).select('*').in('id', postIds);
  if (error) return [];
  const byId = new Map(((data ?? []) as PostRow[]).map((row) => [row.id, mapPost(row)]));
  return postIds.map((id) => byId.get(id)).filter((p): p is SocialPost => p != null);
}

/** RLS ("delete own posts") enforces author_id = auth.uid() server-side; a non-owner call is a safe no-op. */
export async function deletePost(postId: string): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq('id', postId);
  if (error) throw new Error(error.message);
}

export function listenUserPosts(
  authorId: string,
  onData: (posts: SocialPost[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  return listenTable({
    table: TABLE,
    filter: `author_id=eq.${authorId}`,
    fetch: () => fetchFeedPosts([authorId]),
    onData,
    onLoading,
    fallback: [],
  });
}
