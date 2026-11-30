import { supabase } from '@/lib/supabase';

const FETCH_TIMEOUT_MS = 10_000;

type ListenOptions<T> = {
  /** Postgres table to watch for changes. */
  table: string;
  /** Optional realtime filter, e.g. `user_id=eq.${uid}`. */
  filter?: string;
  /** Additional tables whose changes (unfiltered) should also trigger a refetch. */
  alsoWatch?: string[];
  /** Runs the query; called initially and again after every change event. */
  fetch: () => Promise<T>;
  onData: (data: T) => void;
  onLoading?: (loading: boolean) => void;
  /** Value pushed to onData when the fetch fails. */
  fallback: T;
  /**
   * Needed with `filter`: Supabase Realtime does not deliver DELETE events on
   * filtered subscriptions (the old row usually carries only its primary key,
   * so the filter can't be checked). When given, deletes are watched
   * unfiltered and refetch only if this returns true for the deleted row
   * (`old`: its primary key, or every column under replica identity full)
   * given the data currently held.
   */
  ownsDeleted?: (old: Record<string, unknown>, data: T) => boolean;
};

/**
 * Replacement for Firestore onSnapshot listeners: performs an initial fetch,
 * then re-fetches whenever the watched table changes. Returns an unsubscribe.
 */
export function listenTable<T>({
  table,
  filter,
  alsoWatch = [],
  fetch,
  onData,
  onLoading,
  fallback,
  ownsDeleted,
}: ListenOptions<T>): () => void {
  let cancelled = false;
  let held: T = fallback;
  const deliver = (data: T) => {
    held = data;
    onData(data);
  };

  const refresh = async (initial = false) => {
    if (initial) onLoading?.(true);
    try {
      // A hung request (e.g. waiting on a token refresh after the app comes
      // back from background) must not leave the screen loading forever —
      // time out into the fallback; the next change event refetches.
      const data = await Promise.race([
        fetch(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Request timed out')), FETCH_TIMEOUT_MS),
        ),
      ]);
      if (!cancelled) deliver(data);
    } catch {
      if (!cancelled) deliver(fallback);
    } finally {
      if (!cancelled) onLoading?.(false);
    }
  };

  void refresh(true);

  let channel = supabase
    .channel(`${table}-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) },
      () => void refresh(),
    );
  if (filter && ownsDeleted) {
    channel = channel.on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table },
      (payload) => {
        const old = (payload.old ?? {}) as Record<string, unknown>;
        if (ownsDeleted(old, held)) void refresh();
      },
    );
  }
  for (const extra of alsoWatch) {
    channel = channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: extra },
      () => void refresh(),
    );
  }
  channel = channel.subscribe();

  return () => {
    cancelled = true;
    void supabase.removeChannel(channel);
  };
}
