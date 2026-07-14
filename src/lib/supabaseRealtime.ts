import { supabase } from '@/lib/supabase';

type ListenOptions<T> = {
  /** Postgres table to watch for changes. */
  table: string;
  /** Optional realtime filter, e.g. `user_id=eq.${uid}`. */
  filter?: string;
  /** Runs the query; called initially and again after every change event. */
  fetch: () => Promise<T>;
  onData: (data: T) => void;
  onLoading?: (loading: boolean) => void;
  /** Value pushed to onData when the fetch fails. */
  fallback: T;
};

/**
 * Replacement for Firestore onSnapshot listeners: performs an initial fetch,
 * then re-fetches whenever the watched table changes. Returns an unsubscribe.
 */
export function listenTable<T>({
  table,
  filter,
  fetch,
  onData,
  onLoading,
  fallback,
}: ListenOptions<T>): () => void {
  let cancelled = false;

  const refresh = async (initial = false) => {
    if (initial) onLoading?.(true);
    try {
      const data = await fetch();
      if (!cancelled) onData(data);
    } catch {
      if (!cancelled) onData(fallback);
    } finally {
      if (!cancelled) onLoading?.(false);
    }
  };

  void refresh(true);

  const channel = supabase
    .channel(`${table}-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) },
      () => void refresh(),
    )
    .subscribe();

  return () => {
    cancelled = true;
    void supabase.removeChannel(channel);
  };
}
