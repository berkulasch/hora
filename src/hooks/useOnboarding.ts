import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

const ONBOARDING_KEY = '@wristshelf/hasSeenOnboarding';

/**
 * Tracks whether the current viewer has finished first-run onboarding.
 * Storage is per-device — a fresh install re-onboards, which is the right
 * behaviour: onboarding is teaching the app's grammar, not a legal notice.
 *
 * `status` is one of:
 *   - 'loading'  — still checking storage; render nothing / a splash
 *   - 'needed'   — first run, redirect to /onboarding
 *   - 'complete' — proceed to the app
 */
export function useOnboarding() {
  const [status, setStatus] = useState<'loading' | 'needed' | 'complete'>('loading');

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(ONBOARDING_KEY)
      .then((value) => {
        if (cancelled) return;
        setStatus(value === '1' ? 'complete' : 'needed');
      })
      .catch(() => {
        if (!cancelled) setStatus('needed');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const markComplete = useCallback(async () => {
    setStatus('complete');
    try {
      await AsyncStorage.setItem(ONBOARDING_KEY, '1');
    } catch {
      // Persistence best-effort — the user still gets into the app.
    }
  }, []);

  return { status, markComplete };
}
