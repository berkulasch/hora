import { useEffect, useState } from 'react';
import { hasLikedGroupPost, likeGroupPost, unlikeGroupPost } from '@/services/groups';

export function useGroupLikes(
  groupId: string,
  postId: string,
  uid: string | undefined,
  serverCount: number,
) {
  const [liked, setLiked] = useState(false);
  const [localDelta, setLocalDelta] = useState(0);

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    hasLikedGroupPost(groupId, postId, uid).then((v) => {
      if (!cancelled) setLiked(v);
    });
    return () => {
      cancelled = true;
    };
  }, [groupId, postId, uid]);

  useEffect(() => {
    setLocalDelta(0);
  }, [serverCount]);

  async function toggle() {
    if (!uid) return;
    const wasLiked = liked;
    setLiked(!wasLiked);
    setLocalDelta((d) => d + (wasLiked ? -1 : 1));
    try {
      if (wasLiked) await unlikeGroupPost(groupId, postId, uid);
      else await likeGroupPost(groupId, postId, uid);
    } catch {
      setLiked(wasLiked);
      setLocalDelta((d) => d - (wasLiked ? -1 : 1));
    }
  }

  return { liked, likesCount: Math.max(0, serverCount + localDelta), toggle };
}
