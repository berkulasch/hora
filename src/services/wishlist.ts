import { supabase, toMs } from '@/lib/supabase';
import { stripUndefined } from '@/lib/sanitize';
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

/** Someone else's wishlist, if they chose to show it and the viewer may
 * see their shelf (visible_wishlist RPC). Only the watch and date come back:
 * never priority, target price or notes. */
export async function fetchVisibleWishlist(uid: string): Promise<WishlistItem[]> {
  const { data, error } = await supabase.rpc('visible_wishlist', { p_uid: uid });
  if (error) return [];
  return ((data ?? []) as Pick<WishlistItemRow, 'id' | 'watch_id' | 'added_at'>[]).map((row) => ({
    id: row.id,
    watchId: row.watch_id,
    addedAt: toMs(row.added_at),
  }));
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

export type WishlistItemUpdate = {
  priority?: WishlistPriority | null;
  targetPriceUsd?: number | null;
  notes?: string;
};

export async function updateWishlistItem(
  uid: string,
  itemId: string,
  update: WishlistItemUpdate,
): Promise<void> {
  const payload = stripUndefined({
    priority: update.priority,
    target_price_usd: update.targetPriceUsd,
    notes: update.notes,
  });
  const { error } = await supabase.from(TABLE).update(payload).eq('user_id', uid).eq('id', itemId);
  if (error) throw new Error(error.message);
}
