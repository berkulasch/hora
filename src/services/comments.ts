import { supabase, toMs } from '@/lib/supabase';
import { listenTable } from '@/lib/supabaseRealtime';
import { Comment } from '@/types';

const TABLE = 'post_comments';

type CommentRow = {
  id: string;
  post_id: string;
  author_id: string;
  author_username: string;
  author_display_name: string;
  content: string;
  created_at: string;
};

function mapComment(row: CommentRow): Comment {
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

export async function addComment(
  postId: string,
  input: { authorId: string; authorUsername: string; authorDisplayName: string; content: string },
): Promise<void> {
  const trimmed = input.content.trim();
  if (!trimmed) throw new Error('Write a comment first.');
  const { error } = await supabase.from(TABLE).insert({
    post_id: postId,
    author_id: input.authorId,
    author_username: input.authorUsername,
    author_display_name: input.authorDisplayName,
    content: trimmed.slice(0, 500),
  });
  if (error) throw new Error(error.message);
}

export async function deleteComment(postId: string, commentId: string): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq('post_id', postId).eq('id', commentId);
  if (error) throw new Error(error.message);
}

export function listenComments(
  postId: string,
  onData: (comments: Comment[]) => void,
  onLoading: (loading: boolean) => void,
): () => void {
  return listenTable({
    table: TABLE,
    filter: `post_id=eq.${postId}`,
    fetch: async () => {
      const { data, error } = await supabase
        .from(TABLE)
        .select('*')
        .eq('post_id', postId)
        .order('created_at', { ascending: true });
      if (error) throw new Error(error.message);
      return ((data ?? []) as CommentRow[]).map(mapComment);
    },
    onData,
    onLoading,
    fallback: [],
  });
}
