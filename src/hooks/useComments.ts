import { useEffect, useState } from 'react';
import { listenComments } from '@/services/comments';
import { PostKind } from '@/services/likes';
import { Comment } from '@/types';

export function useComments(postId: string | undefined, kind: PostKind = 'post') {
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!postId) {
      setComments([]);
      setLoading(false);
      return;
    }
    return listenComments(postId, setComments, setLoading, kind);
  }, [postId, kind]);

  return { comments, loading };
}
