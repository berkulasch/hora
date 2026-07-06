import { useEffect, useMemo, useState } from 'react';
import { listenMyLikedPostIds } from '@/services/likes';
import { fetchPostsByIds } from '@/services/social';
import { SocialPost } from '@/types';

export function useLikedPosts(uid: string | undefined) {
  const [postIds, setPostIds] = useState<string[]>([]);
  const [postsById, setPostsById] = useState<Record<string, SocialPost>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) {
      setPostIds([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    return listenMyLikedPostIds(uid, (ids) => {
      setPostIds(ids);
      setLoading(false);
    });
  }, [uid]);

  useEffect(() => {
    const missing = postIds.filter((id) => !postsById[id]);
    if (missing.length === 0) return;
    let cancelled = false;
    fetchPostsByIds(missing).then((list) => {
      if (cancelled) return;
      setPostsById((prev) => {
        const next = { ...prev };
        for (const p of list) next[p.id] = p;
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [postIds, postsById]);

  const posts = useMemo(
    () => postIds.map((id) => postsById[id]).filter((p): p is SocialPost => p != null),
    [postIds, postsById],
  );

  return { posts, loading };
}
