import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { WatchPhoto } from '@/types';

/** Who to name on a catalog watch's card. */
export type WatchOwner = {
  /** Null when every owner's shelf is hidden from the viewer. */
  uid: string | null;
  username: string;
  displayName: string;
  photoURL?: string;
  /** How many collectors have this watch, hidden ones included. */
  count: number;
  /** That collector's own photo of it, used when the catalog has none. */
  photoUri: string | null;
};

type Row = {
  watch_id: string;
  owner_id: string | null;
  owner_username: string | null;
  owner_display_name: string | null;
  owner_photo_url: string | null;
  owner_count: number;
  photos: WatchPhoto[] | null;
  cover_photo_id: string | null;
};

const CHUNK = 200;

/**
 * Latest visible owner per watch, from supabase/explore_watch_owners.sql.
 * Returns {} when the function isn't deployed or the call fails, so cards
 * simply show without an owner line.
 */
export async function fetchWatchOwners(watchIds: string[]): Promise<Record<string, WatchOwner>> {
  if (!isSupabaseConfigured || watchIds.length === 0) return {};
  const out: Record<string, WatchOwner> = {};
  try {
    for (let i = 0; i < watchIds.length; i += CHUNK) {
      const { data, error } = await supabase.rpc('explore_watch_owners', {
        p_watch_ids: watchIds.slice(i, i + CHUNK),
      });
      if (error) return out;
      for (const r of (data ?? []) as Row[]) {
        const photos = Array.isArray(r.photos) ? r.photos : [];
        const cover = photos.find((p) => p.id === r.cover_photo_id) ?? photos[0];
        out[r.watch_id] = {
          uid: r.owner_id,
          username: r.owner_username ?? '',
          displayName: r.owner_display_name ?? '',
          photoURL: r.owner_photo_url ?? undefined,
          count: r.owner_count,
          photoUri: cover?.uri ?? null,
        };
      }
    }
  } catch {
    // Owner lines are a bonus; never fail Explore over them.
  }
  return out;
}
