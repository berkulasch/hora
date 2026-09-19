import { useEffect, useMemo, useState } from 'react';
import { OrbitWatch } from '@/components/WatchOrbit';
import { fetchWatchesByIds } from '@/services/watches';
import { CollectionItem, Watch } from '@/types';

const MAX_ORBIT_WATCHES = 8;

function resolveItemImage(item: CollectionItem, watch: Watch | undefined): string | null {
  if (item.photos.length > 0) {
    const cover = item.coverPhotoId
      ? item.photos.find((p) => p.id === item.coverPhotoId)
      : null;
    return (cover ?? item.photos[0]).uri;
  }
  return watch?.community.communityPhotoUrl ?? null;
}

export function useOrbitWatches(items: CollectionItem[], max = MAX_ORBIT_WATCHES) {
  const [watches, setWatches] = useState<Record<string, Watch>>({});

  const orbitItems = useMemo(
    () => [...items].sort((a, b) => b.addedAt - a.addedAt).slice(0, max),
    [items, max],
  );

  useEffect(() => {
    const missing = orbitItems.map((i) => i.watchId).filter((id) => !watches[id]);
    if (missing.length === 0) return;
    let cancelled = false;
    fetchWatchesByIds(missing)
      .then((list) => {
        if (cancelled) return;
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
  }, [orbitItems, watches]);

  const orbitWatches = useMemo<OrbitWatch[]>(
    () =>
      orbitItems.map((item) => ({
        id: item.id,
        watchId: item.watchId,
        imageUri: resolveItemImage(item, watches[item.watchId]),
        brand: watches[item.watchId]?.brand ?? '',
      })),
    [orbitItems, watches],
  );

  return { orbitWatches };
}
