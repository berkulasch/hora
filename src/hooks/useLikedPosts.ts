import { useEffect, useMemo, useState } from 'react';
import { useKeyedResult } from '@/hooks/useKeyedResult';
import { useWatchMap } from '@/hooks/useWatchMap';
import { listenMyLikedPostIds } from '@/services/likes';
import { fetchPostsByIds } from '@/services/social';
import { SocialPost } from '@/types';

const NO_IDS: string[] = [];

export function useLikedPosts(uid: string | undefined) {
  const { data: postIds, loading, set } = useKeyedResult(uid ?? null, NO_IDS);
  const [postsById, setPostsById] = useState<Record<string, SocialPost>>({});

  useEffect(() => {
    if (!uid) return;
    return listenMyLikedPostIds(uid, (ids) => set(uid, ids));
  }, [uid, set]);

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

  const watches = useWatchMap(posts);
  return { posts, loading, watches };
}
