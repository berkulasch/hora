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

/**
 * The Home feed and profiles show watch shares only — a post with both a
 * catalog watch and a photo. Legacy free-text posts stay in the table but are
 * filtered out of every feed query.
 */
export function isWatchShare(post: Pick<SocialPost, 'watchId' | 'imageUrl'>): boolean {
  return !!post.watchId && !!post.imageUrl;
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
    .not('watch_id', 'is', null)
    .not('image_url', 'is', null)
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

export async function deletePost(postId: string): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq('id', postId);
  if (error) throw new Error(error.message);
}

/** Fetches posts by id, preserving the order of `postIds`. Skips ids that no longer exist. */
export async function fetchPostsByIds(postIds: string[]): Promise<SocialPost[]> {
  if (postIds.length === 0) return [];
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .in('id', postIds)
    .not('watch_id', 'is', null)
    .not('image_url', 'is', null);
  if (error) return [];
  const byId = new Map(((data ?? []) as PostRow[]).map((row) => [row.id, mapPost(row)]));
  return postIds.map((id) => byId.get(id)).filter((p): p is SocialPost => p != null);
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
    ownsDeleted: (old, posts) => posts.some((p) => p.id === old.id),
    fallback: [],
  });
}
