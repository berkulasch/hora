import { supabase, toMs } from '@/lib/supabase';
import { WishlistItem, WishlistPriority } from '@/types';

const TABLE = 'wishlist_items';

export type WishlistItemRow = {
  id: string;
  user_id: string;
  watch_id: string;
  priority: string | null;
  target_price_usd: number | null;
  notes: string | null;
  is_public: boolean | null;
  likes_count: number | null;
  added_at: string;
};

export function mapWishlistRow(row: WishlistItemRow): WishlistItem {
  return {
    id: row.id,
    watchId: row.watch_id,
    addedAt: toMs(row.added_at),
    priority: (row.priority as WishlistPriority | null) ?? undefined,
    targetPriceUsd: row.target_price_usd != null ? Number(row.target_price_usd) : undefined,
    notes: row.notes ?? undefined,
    isPublic: row.is_public ?? undefined,
    likesCount: row.likes_count ?? undefined,
  };
}

export async function fetchWishlist(uid: string): Promise<WishlistItem[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('user_id', uid)
    .order('added_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as WishlistItemRow[]).map(mapWishlistRow);
}

export async function addToWishlist(uid: string, watchId: string): Promise<string> {
  const { data, error } = await supabase
    .from(TABLE)
    .insert({ user_id: uid, watch_id: watchId })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

export async function removeFromWishlistByWatchId(uid: string, watchId: string): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq('user_id', uid).eq('watch_id', watchId);
  if (error) throw new Error(error.message);
}

export async function removeWishlistItem(uid: string, itemId: string): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq('user_id', uid).eq('id', itemId);
  if (error) throw new Error(error.message);
}
