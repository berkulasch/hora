import { useEffect } from 'react';
import { useKeyedResult } from '@/hooks/useKeyedResult';
import { listenRoomPosts } from '@/services/rooms';
import { GroupPost } from '@/types';

const NO_POSTS: GroupPost[] = [];

export function useRoomPosts(groupId: string | undefined) {
  const { data: posts, loading, set } = useKeyedResult(groupId ?? null, NO_POSTS);

  useEffect(() => {
    if (!groupId) return;
    return listenRoomPosts(groupId, (list) => set(groupId, list));
  }, [groupId, set]);

  return { posts, loading };
}
