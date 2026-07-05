import { useEffect, useState } from 'react';
import { listenFollowing } from '@/services/follow';
import { FollowingEntry } from '@/types';

export function useFollowing(uid: string | undefined) {
  const [entries, setEntries] = useState<FollowingEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) {
      setEntries([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    return listenFollowing(uid, (list) => {
      setEntries(list);
      setLoading(false);
    });
  }, [uid]);

  return { entries, loading, followingIds: entries.map((e) => e.uid) };
}
