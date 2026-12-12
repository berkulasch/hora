import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { WatchPhoto } from '@/types';

/** A watch that just went onto another collector's visible shelf. */
export type ShelfArrival = {
  itemId: string;
  watchId: string;
  /** The owner's own photo of this watch (their cover, else the first). */
  photoUri: string | null;
  addedAt: number;
  owner: {
    uid: string;
    username: string;
    displayName: string;
    photoURL?: string;
  };
};

type Row = {
  id: string;
  watch_id: string;
  photos: WatchPhoto[] | null;
  cover_photo_id: string | null;
  added_at: string;
  owner_id: string;
  owner_username: string | null;
  owner_display_name: string | null;
  owner_photo_url: string | null;
};

/**
 * Newest watches on shelves the viewer may see, from
 * supabase/explore_recent_shelves.sql. Returns [] when the function isn't
 * deployed or the call fails, so Explore simply leads with its ranked lists.
 */
export async function fetchShelfArrivals(limit = 12): Promise<ShelfArrival[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const { data, error } = await supabase.rpc('recent_public_shelf_items', { p_limit: limit });
    if (error) return [];
    return ((data ?? []) as Row[]).map((r) => {
      const photos = Array.isArray(r.photos) ? r.photos : [];
      const cover = photos.find((p) => p.id === r.cover_photo_id) ?? photos[0];
      return {
        itemId: r.id,
        watchId: r.watch_id,
        photoUri: cover?.uri ?? null,
        addedAt: new Date(r.added_at).getTime(),
        owner: {
          uid: r.owner_id,
          username: r.owner_username ?? '',
          displayName: r.owner_display_name ?? '',
          photoURL: r.owner_photo_url ?? undefined,
        },
      };
    });
  } catch {
    return [];
  }
}
