import { useEffect, useState } from 'react';
import { listenGroupPosts } from '@/services/groups';
import { GroupPost } from '@/types';

export function useGroupPosts(groupId: string | undefined) {
  const [posts, setPosts] = useState<GroupPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!groupId) {
      setPosts([]);
      setLoading(false);
      return;
    }
    return listenGroupPosts(groupId, setPosts, setLoading);
  }, [groupId]);

  return { posts, loading };
}
