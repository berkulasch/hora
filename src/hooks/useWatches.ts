import { useWatchCatalogContext } from '@/providers/WatchCatalogProvider';

export function useWatches() {
  const { watches, loading, refresh } = useWatchCatalogContext();
  return { watches, loading, error: null, refresh };
}
