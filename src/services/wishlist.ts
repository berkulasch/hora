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
  if (error) {
    // 23505 = unique_violation — a duplicate/concurrent tap already added this watch.
    if (error.code === '23505') {
      const { data: existing } = await supabase
        .from(TABLE)
        .select('id')
        .eq('user_id', uid)
        .eq('watch_id', watchId)
        .maybeSingle();
      if (existing) return (existing as { id: string }).id;
    }
    throw new Error(error.message);
  }
  return (data as { id: string }).id;
}

export async function removeFromWishlistByWatchId(uid: string, watchId: string): Promise<void> {
  const { data, error } = await supabase
    .from(TABLE)
    .delete()
    .eq('user_id', uid)
    .eq('watch_id', watchId)
    .select('id');
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) {
    throw new Error('Nothing was removed — the wishlist item may already be gone.');
  }
}

export async function removeWishlistItem(uid: string, itemId: string): Promise<void> {
  const { data, error } = await supabase
    .from(TABLE)
    .delete()
    .eq('user_id', uid)
    .eq('id', itemId)
    .select('id');
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) {
    throw new Error('Nothing was removed — the wishlist item may already be gone.');
  }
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
