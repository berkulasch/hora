import { useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useKeyedResult } from '@/hooks/useKeyedResult';
import { isSupabaseConfigured } from '@/lib/supabase';
import { fetchPortfolioSnapshots } from '@/services/portfolioSnapshots';
import { PortfolioSnapshot } from '@/types';

const NO_SNAPSHOTS: PortfolioSnapshot[] = [];

export function usePortfolioSnapshots() {
  const { user } = useAuth();
  const uid = isSupabaseConfigured ? (user?.uid ?? null) : null;
  const { data: snapshots, loading, set } = useKeyedResult(uid, NO_SNAPSHOTS);

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    fetchPortfolioSnapshots(uid)
      .then((data) => {
        if (!cancelled) set(uid, data);
      })
      .catch(() => {
        if (!cancelled) set(uid, NO_SNAPSHOTS);
      });
    return () => {
      cancelled = true;
    };
  }, [uid, set]);

  return { snapshots, loading };
}
