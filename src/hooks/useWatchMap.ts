import { useEffect, useMemo, useState } from 'react';
import { fetchWatchesByIds } from '@/services/watches';
import { Watch } from '@/types';

/**
 * Batch-resolves the catalog watches referenced by a list of posts, so feed
 * cards don't each fire their own lookup. Already-fetched ids are cached.
 */
export function useWatchMap(posts: { watchId?: string }[]): Record<string, Watch> {
  const [watches, setWatches] = useState<Record<string, Watch>>({});

  const missingKey = useMemo(() => {
    const ids = new Set<string>();
    for (const p of posts) if (p.watchId && !watches[p.watchId]) ids.add(p.watchId);
    return [...ids].sort().join(',');
  }, [posts, watches]);

  useEffect(() => {
    if (!missingKey) return;
    let cancelled = false;
    fetchWatchesByIds(missingKey.split(','))
      .then((list) => {
        if (cancelled || list.length === 0) return;
        setWatches((prev) => {
          const next = { ...prev };
          for (const w of list) next[w.id] = w;
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [missingKey]);

  return watches;
}
