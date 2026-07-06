import { useEffect, useState } from 'react';
import { hasLiked, likePost, unlikePost } from '@/services/likes';

export function useLikes(postId: string, uid: string | undefined, serverCount: number) {
  const [liked, setLiked] = useState(false);
  const [localDelta, setLocalDelta] = useState(0);

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    hasLiked(postId, uid).then((v) => {
      if (!cancelled) setLiked(v);
    });
    return () => {
      cancelled = true;
    };
  }, [postId, uid]);

  // The server count is authoritative once it arrives via the feed listener —
  // drop the optimistic delta so the two don't double-count.
  useEffect(() => {
    setLocalDelta(0);
  }, [serverCount]);

  async function toggle() {
    if (!uid) return;
    const wasLiked = liked;
    setLiked(!wasLiked);
    setLocalDelta((d) => d + (wasLiked ? -1 : 1));
    try {
      if (wasLiked) await unlikePost(postId, uid);
      else await likePost(postId, uid);
    } catch {
      setLiked(wasLiked);
      setLocalDelta((d) => d - (wasLiked ? -1 : 1));
    }
  }

  return { liked, likesCount: Math.max(0, serverCount + localDelta), toggle };
}
