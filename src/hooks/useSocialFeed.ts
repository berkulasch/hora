import { useEffect, useMemo } from 'react';
import { useKeyedResult } from '@/hooks/useKeyedResult';
import { useWatchMap } from '@/hooks/useWatchMap';
import { listenFeedPosts } from '@/services/social';
import { SocialPost } from '@/types';

const NO_POSTS: SocialPost[] = [];
const noop = () => {};

/** Watch shares from you and the people you follow, newest first. */
export function useSocialFeed(uid: string | undefined, followingIds: string[]) {
  const authorKey = useMemo(() => {
    if (!uid) return null;
    return [uid, ...followingIds.filter((id) => id !== uid)].join(',');
  }, [uid, followingIds]);

  const { data: posts, loading, set } = useKeyedResult(authorKey, NO_POSTS);

  useEffect(() => {
    if (!authorKey) return;
    return listenFeedPosts(authorKey.split(','), (list) => set(authorKey, list), noop);
  }, [authorKey, set]);

  const watches = useWatchMap(posts);
  return { posts, loading, watches };
}
