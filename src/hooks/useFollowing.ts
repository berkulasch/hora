import { useEffect, useMemo } from 'react';
import { useKeyedResult } from '@/hooks/useKeyedResult';
import { listenFollowing } from '@/services/follow';
import { FollowingEntry } from '@/types';

const NO_ENTRIES: FollowingEntry[] = [];

export function useFollowing(uid: string | undefined) {
  const { data: entries, loading, set } = useKeyedResult(uid ?? null, NO_ENTRIES);

  useEffect(() => {
    if (!uid) return;
    return listenFollowing(uid, (list) => set(uid, list));
  }, [uid, set]);

  const followingIds = useMemo(() => entries.map((e) => e.uid), [entries]);
  return { entries, loading, followingIds };
}
