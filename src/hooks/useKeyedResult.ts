import { useCallback, useState } from 'react';

/**
 * Holds an async / subscription result tagged with the key it was loaded for
 * (a uid, post id, …). `loading` and stale-data hiding are derived during
 * render from whether the stored key matches the current one, so effects
 * only subscribe — they never reset state synchronously when the key changes.
 *
 * `key === null` means "nothing to load": data is `empty`, loading is false.
 * `empty` must be referentially stable (a module-level constant).
 */
export function useKeyedResult<T>(key: string | null, empty: T) {
  const [state, setState] = useState<{ key: string; data: T } | null>(null);
  const fresh = key !== null && state !== null && state.key === key;
  const set = useCallback((k: string, data: T) => setState({ key: k, data }), []);
  return {
    data: fresh ? state.data : empty,
    loading: key !== null && !fresh,
    set,
  };
}
