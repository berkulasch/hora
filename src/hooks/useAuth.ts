import { useEffect, useState } from 'react';
import { AppUser, isSupabaseConfigured, mapAuthUser, supabase } from '@/lib/supabase';

export type AuthState = {
  user: AppUser | null;
  loading: boolean;
};

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({
    user: null,
    loading: isSupabaseConfigured,
  });

  useEffect(() => {
    // Unconfigured: the initial state is already { user: null, loading: false }.
    if (!isSupabaseConfigured) return;

    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (mounted) setState({ user: mapAuthUser(data.session?.user), loading: false });
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) setState({ user: mapAuthUser(session?.user), loading: false });
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return state;
}
