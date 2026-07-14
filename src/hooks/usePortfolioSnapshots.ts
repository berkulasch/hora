import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { isSupabaseConfigured } from '@/lib/supabase';
import { fetchPortfolioSnapshots } from '@/services/portfolioSnapshots';
import { PortfolioSnapshot } from '@/types';

export function usePortfolioSnapshots() {
  const { user } = useAuth();
  const [snapshots, setSnapshots] = useState<PortfolioSnapshot[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured || !user) {
      setSnapshots([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchPortfolioSnapshots(user.uid)
      .then((data) => { if (!cancelled) setSnapshots(data); })
      .catch(() => { if (!cancelled) setSnapshots([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [user?.uid]);

  return { snapshots, loading };
}
