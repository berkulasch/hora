import { useEffect, useMemo, useState } from 'react';
import { listenFeedPosts } from '@/services/social';
import { SocialPost } from '@/types';

export function useSocialFeed(uid: string | undefined, followingIds: string[]) {
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);

  const feedAuthorIds = useMemo(() => {
    if (!uid) return [];
    return [uid, ...followingIds.filter((id) => id !== uid)];
  }, [uid, followingIds]);

  useEffect(() => {
    if (!uid) {
      setPosts([]);
      setLoading(false);
      return;
    }

    return listenFeedPosts(feedAuthorIds, setPosts, setLoading);
  }, [uid, feedAuthorIds.join(',')]);

  return { posts, loading };
}
