import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

const HIDDEN_KEY = '@wristshelf/hiddenContentIds';

/**
 * Per-device hide-list for user-generated content the viewer would rather
 * not see (posts, community photos). Local by design: hiding is a personal
 * preference, not a moderation action — reports are the moderation action
 * (see moderation.ts). Consumers filter their own lists against `hiddenSet`.
 */
export function useHiddenContent() {
  const [hiddenSet, setHiddenSet] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(HIDDEN_KEY)
      .then((raw) => {
        if (cancelled) return;
        try {
          const parsed = raw ? (JSON.parse(raw) as string[]) : [];
          setHiddenSet(new Set(parsed));
        } catch {
          setHiddenSet(new Set());
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const hide = useCallback(async (id: string) => {
    setHiddenSet((prev) => {
      const next = new Set(prev);
      next.add(id);
      AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify([...next])).catch(() => {});
      return next;
    });
  }, []);

  const unhide = useCallback(async (id: string) => {
    setHiddenSet((prev) => {
      const next = new Set(prev);
      next.delete(id);
      AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify([...next])).catch(() => {});
      return next;
    });
  }, []);

  return { hiddenSet, hide, unhide, loaded };
}
