import { useEffect, useState } from 'react';
import { listenUserPosts } from '@/services/social';
import { SocialPost } from '@/types';

export function useUserPosts(authorId: string | undefined) {
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authorId) {
      setPosts([]);
      setLoading(false);
      return;
    }
    return listenUserPosts(authorId, setPosts, setLoading);
  }, [authorId]);

  return { posts, loading };
}
