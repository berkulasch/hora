import { useEffect } from 'react';
import { useKeyedResult } from '@/hooks/useKeyedResult';
import { listenComments } from '@/services/comments';
import { PostKind } from '@/services/likes';
import { Comment } from '@/types';

const NO_COMMENTS: Comment[] = [];
const noop = () => {};

export function useComments(postId: string | undefined, kind: PostKind = 'post') {
  const key = postId ? `${kind}:${postId}` : null;
  const { data: comments, loading, set } = useKeyedResult(key, NO_COMMENTS);

  useEffect(() => {
    if (!postId || !key) return;
    return listenComments(postId, (list) => set(key, list), noop, kind);
  }, [postId, kind, key, set]);

  return { comments, loading };
}
