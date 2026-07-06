import { useEffect, useState } from 'react';
import { listenComments } from '@/services/comments';
import { Comment } from '@/types';

export function useComments(postId: string | undefined) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!postId) {
      setComments([]);
      setLoading(false);
      return;
    }
    return listenComments(postId, setComments, setLoading);
  }, [postId]);

  return { comments, loading };
}
