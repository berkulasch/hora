import { useEffect, useState } from 'react';
import { listenRoomPosts } from '@/services/rooms';
import { GroupPost } from '@/types';

export function useRoomPosts(groupId: string | undefined) {
  const [posts, setPosts] = useState<GroupPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!groupId) {
      setPosts([]);
      setLoading(false);
      return;
    }
    return listenRoomPosts(groupId, setPosts, setLoading);
  }, [groupId]);

  return { posts, loading };
}
