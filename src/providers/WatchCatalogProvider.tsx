import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { listenTable } from '@/lib/supabaseRealtime';
import { fetchAllWatches } from '@/services/watches';
import { Watch } from '@/types';

type WatchCatalogState = {
  watches: Watch[];
  loading: boolean;
  refresh: () => Promise<void>;
};

const WatchCatalogContext = createContext<WatchCatalogState | null>(null);

export function WatchCatalogProvider({ children }: { children: React.ReactNode }) {
  const [watches, setWatches] = useState<Watch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return listenTable({
      table: 'watch_catalog',
      fetch: fetchAllWatches,
      onData: setWatches,
      onLoading: setLoading,
      fallback: [],
    });
  }, []);

  // Manual refetch so the acting device sees its own mutation immediately —
  // trigger-updated counters (collectors_count, rating_average, ...) only
  // reach open screens via Realtime once `watch_catalog` is added to the
  // supabase_realtime publication, which is a manual SQL step.
  const refresh = useCallback(async () => {
    const data = await fetchAllWatches();
    setWatches(data);
  }, []);

  const value = useMemo(() => ({ watches, loading, refresh }), [watches, loading, refresh]);

  return <WatchCatalogContext.Provider value={value}>{children}</WatchCatalogContext.Provider>;
}

export function useWatchCatalogContext(): WatchCatalogState {
  const ctx = useContext(WatchCatalogContext);
  if (!ctx) {
    throw new Error('useWatches/useWatch must be used within WatchCatalogProvider');
  }
  return ctx;
}
