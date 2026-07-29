import { useMemo } from 'react';
import { useWatchCatalogContext } from '@/providers/WatchCatalogProvider';
import { Watch } from '@/types';

export function useWatch(id: string | undefined | null): {
  watch: Watch | null;
  loading: boolean;
  refresh: () => Promise<void>;
} {
  const { watches, loading, refresh } = useWatchCatalogContext();
  const watch = useMemo(() => watches.find((w) => w.id === id) ?? null, [watches, id]);
  return { watch, loading, refresh };
}
