import { useEffect, useState } from 'react';
import { listenGroupPostComments } from '@/services/groups';
import { Comment } from '@/types';

export function useGroupComments(groupId: string | undefined, postId: string | undefined) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!groupId || !postId) {
      setComments([]);
      setLoading(false);
      return;
    }
    return listenGroupPostComments(groupId, postId, setComments, setLoading);
  }, [groupId, postId]);

  return { comments, loading };
}
