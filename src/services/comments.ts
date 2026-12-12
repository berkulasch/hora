import { supabase, toMs } from '@/lib/supabase';
import { listenTable } from '@/lib/supabaseRealtime';
import { PostKind } from '@/services/likes';
import { Comment } from '@/types';

const TABLE = 'post_comments';

function commentsTable(kind: PostKind): string {
  return kind === 'room' ? 'group_post_comments' : TABLE;
}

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
  kind: PostKind = 'post',
): Promise<void> {
  const trimmed = input.content.trim();
  if (!trimmed) throw new Error('Write a comment first.');
  const { error } = await supabase.from(commentsTable(kind)).insert({
    post_id: postId,
    author_id: input.authorId,
    author_username: input.authorUsername,
    author_display_name: input.authorDisplayName,
    content: trimmed.slice(0, 500),
  });
  if (error) throw new Error(error.message);
}

export async function deleteComment(
  postId: string,
  commentId: string,
  kind: PostKind = 'post',
): Promise<void> {
  const { error } = await supabase.from(commentsTable(kind)).delete().eq('post_id', postId).eq('id', commentId);
  if (error) throw new Error(error.message);
}

export function listenComments(
  postId: string,
  onData: (comments: Comment[]) => void,
  onLoading: (loading: boolean) => void,
  kind: PostKind = 'post',
): () => void {
  const table = commentsTable(kind);
  return listenTable({
    table,
    filter: `post_id=eq.${postId}`,
    fetch: async () => {
      const { data, error } = await supabase
        .from(table)
        .select('*')
        .eq('post_id', postId)
        .order('created_at', { ascending: true });
      if (error) throw new Error(error.message);
      return ((data ?? []) as CommentRow[]).map(mapComment);
    },
    onData,
    onLoading,
    ownsDeleted: (old, comments) => comments.some((c) => c.id === old.id),
    fallback: [],
  });
}

/** The newest messages under a post, oldest first: a topic's preview in the room feed. */
export async function fetchLatestComments(postId: string, limit: number, kind: PostKind = 'post'): Promise<Comment[]> {
  const { data, error } = await supabase
    .from(commentsTable(kind))
    .select('*')
    .eq('post_id', postId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return ((data ?? []) as CommentRow[]).map(mapComment).reverse();
}
