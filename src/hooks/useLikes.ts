import { useEffect, useState } from 'react';
import { hasLiked, likePost, PostKind, unlikePost } from '@/services/likes';

export function useLikes(
  postId: string,
  uid: string | undefined,
  serverCount: number,
  kind: PostKind = 'post',
) {
  const [liked, setLiked] = useState(false);
  const [localDelta, setLocalDelta] = useState(0);
  // The server count is authoritative once it arrives via the feed listener —
  // drop the optimistic delta so the two don't double-count. Adjusted during
  // render (not in an effect) when the count changes.
  const [seenCount, setSeenCount] = useState(serverCount);
  if (seenCount !== serverCount) {
    setSeenCount(serverCount);
    setLocalDelta(0);
  }

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    hasLiked(postId, uid, kind).then((v) => {
      if (!cancelled) setLiked(v);
    });
    return () => {
      cancelled = true;
    };
  }, [postId, uid, kind]);

  async function toggle() {
    if (!uid) return;
    const wasLiked = liked;
    setLiked(!wasLiked);
    setLocalDelta((d) => d + (wasLiked ? -1 : 1));
    try {
      if (wasLiked) await unlikePost(postId, uid, kind);
      else await likePost(postId, uid, kind);
    } catch {
      setLiked(wasLiked);
      setLocalDelta((d) => d - (wasLiked ? -1 : 1));
    }
  }

  return { liked, likesCount: Math.max(0, serverCount + localDelta), toggle };
}
