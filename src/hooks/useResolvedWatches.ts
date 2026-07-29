import { useEffect, useMemo, useState } from 'react';
import { useWatches } from '@/hooks/useWatches';
import { fetchWatchesByIds } from '@/services/watches';
import { Watch } from '@/types';

/**
 * Resolves watch ids against the shared live catalog cache, falling back to
 * a direct fetch for any id the cache doesn't (yet) have.
 *
 * collection_items and wishlist_items reference watch_catalog with
 * ON DELETE CASCADE, so a row referencing a missing id can only mean the
 * shared catalog snapshot is momentarily incomplete — never a genuinely
 * deleted watch (that would have cascade-deleted the row itself). Relying
 * solely on the "list everything" cache silently dropped items that hadn't
 * (yet) landed in that snapshot; this guarantees every requested id resolves.
 */
export function useResolvedWatches(watchIds: string[]): {
  watches: Map<string, Watch>;
  loading: boolean;
} {
  const { watches: catalogWatches, loading: catalogLoading } = useWatches();
  const [fallback, setFallback] = useState<Map<string, Watch>>(new Map());
  const [attempted, setAttempted] = useState<Set<string>>(new Set());

  const catalogMap = useMemo(
    () => new Map(catalogWatches.map((w) => [w.id, w])),
    [catalogWatches],
  );

  const idsKey = useMemo(() => [...new Set(watchIds)].sort().join(','), [watchIds]);

  const missingIds = useMemo(() => {
    if (!idsKey) return [] as string[];
    return idsKey.split(',').filter((id) => !catalogMap.has(id) && !attempted.has(id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, catalogMap]);

  useEffect(() => {
    if (catalogLoading || missingIds.length === 0) return;
    let cancelled = false;
    fetchWatchesByIds(missingIds).then((list) => {
      if (cancelled) return;
      setFallback((prev) => {
        const next = new Map(prev);
        for (const w of list) next.set(w.id, w);
        return next;
      });
      setAttempted((prev) => new Set([...prev, ...missingIds]));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingIds.join(','), catalogLoading]);

  const merged = useMemo(() => {
    const map = new Map(catalogMap);
    for (const [id, w] of fallback) {
      if (!map.has(id)) map.set(id, w);
    }
    return map;
  }, [catalogMap, fallback]);

  return { watches: merged, loading: catalogLoading || missingIds.length > 0 };
}
