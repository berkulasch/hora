import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type WatchHighlight = {
  watchId: string;
  shelfAdds: number;
  wishlistAdds: number;
  ratingCount: number;
  ratingAvg: number | null;
  reviewCount: number;
  hype: number;
};

export type Highlights = {
  /** The window the numbers cover: 7 = this week, 30 = this month… */
  days: number;
  rows: WatchHighlight[];
};

type Row = {
  watch_id: string;
  shelf_adds: number;
  wishlist_adds: number;
  rating_count: number;
  rating_avg: number | string | null;
  review_count: number;
  hype: number;
};

// Widen the window until there is enough activity to rank.
const WINDOWS = [7, 30, 365];
const ENOUGH = 3;

/** "The week's best" — aggregate counts from supabase/weekly_highlights.sql. */
export async function fetchHighlights(): Promise<Highlights> {
  if (!isSupabaseConfigured) return { days: 7, rows: [] };
  let last: Highlights = { days: 7, rows: [] };
  for (const days of WINDOWS) {
    const { data, error } = await supabase.rpc('weekly_highlights', { p_days: days });
    if (error) throw new Error(error.message);
    const rows = ((data ?? []) as Row[]).map((r) => ({
      watchId: r.watch_id,
      shelfAdds: r.shelf_adds,
      wishlistAdds: r.wishlist_adds,
      ratingCount: r.rating_count,
      ratingAvg: r.rating_avg == null ? null : Number(r.rating_avg),
      reviewCount: r.review_count,
      hype: r.hype,
    }));
    last = { days, rows };
    if (rows.length >= ENOUGH) break;
  }
  return last;
}
