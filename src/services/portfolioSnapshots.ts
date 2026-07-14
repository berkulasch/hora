import { isSupabaseConfigured, supabase, toMs } from '@/lib/supabase';
import { PortfolioSnapshot } from '@/types';

const TABLE = 'portfolio_snapshots';

export function todayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function recordPortfolioSnapshot(
  uid: string,
  value: number,
  watchCount: number,
): Promise<void> {
  if (!isSupabaseConfigured) return;
  await supabase.from(TABLE).upsert(
    {
      user_id: uid,
      date: todayDateStr(),
      value,
      watch_count: watchCount,
      recorded_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,date' },
  );
}

export async function fetchPortfolioSnapshots(uid: string): Promise<PortfolioSnapshot[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('user_id', uid)
    .order('date', { ascending: true });
  if (error) return [];
  return ((data ?? []) as {
    date: string;
    value: number;
    watch_count: number;
    recorded_at: string;
  }[]).map((row) => ({
    date: row.date,
    value: Number(row.value ?? 0),
    watchCount: row.watch_count ?? 0,
    recordedAt: toMs(row.recorded_at),
  }));
}
