import { useCallback } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * First-run onboarding is shown only to newly registered accounts: sign-up
 * stores `needs_onboarding: true` in the user's metadata (see register.tsx)
 * and AuthGate reads it via `AppUser.needsOnboarding`. Finishing onboarding
 * clears the flag server-side, so it never reappears on any device.
 */
export function useOnboarding() {
  const markComplete = useCallback(async () => {
    try {
      await supabase.auth.updateUser({ data: { needs_onboarding: false } });
    } catch {
      // Best-effort — the user still gets into the app. AuthGate only sends
      // users to onboarding right after sign-in, so a failed write can't trap
      // them there.
    }
  }, []);

  return { markComplete };
}
