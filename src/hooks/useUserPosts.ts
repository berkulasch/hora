import { useEffect } from 'react';
import { useKeyedResult } from '@/hooks/useKeyedResult';
import { useWatchMap } from '@/hooks/useWatchMap';
import { listenUserPosts } from '@/services/social';
import { SocialPost } from '@/types';

const NO_POSTS: SocialPost[] = [];
const noop = () => {};

export function useUserPosts(authorId: string | undefined) {
  const { data: posts, loading, set } = useKeyedResult(authorId ?? null, NO_POSTS);

  useEffect(() => {
    if (!authorId) return;
    return listenUserPosts(authorId, (list) => set(authorId, list), noop);
  }, [authorId, set]);

  const watches = useWatchMap(posts);
  return { posts, loading, watches };
}
