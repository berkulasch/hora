import { supabase } from '@/lib/supabase';
import { listenTable } from '@/lib/supabaseRealtime';

const TABLE = 'post_likes';

/** Which post family a like belongs to: home-feed posts or private room posts. */
export type PostKind = 'post' | 'room';

export function likesTable(kind: PostKind): string {
  return kind === 'room' ? 'group_post_likes' : TABLE;
}

export async function likePost(postId: string, uid: string, kind: PostKind = 'post'): Promise<void> {
  const { error } = await supabase.from(likesTable(kind)).insert({ post_id: postId, user_id: uid });
  // Ignore duplicate likes (primary key conflict).
  if (error && !error.message.toLowerCase().includes('duplicate')) {
    throw new Error(error.message);
  }
}

export async function unlikePost(postId: string, uid: string, kind: PostKind = 'post'): Promise<void> {
  const { error } = await supabase.from(likesTable(kind)).delete().eq('post_id', postId).eq('user_id', uid);
  if (error) throw new Error(error.message);
}

export async function hasLiked(postId: string, uid: string, kind: PostKind = 'post'): Promise<boolean> {
  const { data } = await supabase
    .from(likesTable(kind))
    .select('post_id')
    .eq('post_id', postId)
    .eq('user_id', uid)
    .maybeSingle();
  return data != null;
}

/** Ids of top-level posts the given user has liked, newest-liked first. */
export function listenMyLikedPostIds(uid: string, onData: (postIds: string[]) => void): () => void {
  return listenTable({
    table: TABLE,
    filter: `user_id=eq.${uid}`,
    fetch: async () => {
      const { data, error } = await supabase
        .from(TABLE)
        .select('post_id')
        .eq('user_id', uid)
        .order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      return ((data ?? []) as { post_id: string }[]).map((row) => row.post_id);
    },
    onData,
    ownsDeleted: (old) => old.user_id === uid,
    fallback: [],
  });
}
