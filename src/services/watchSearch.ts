import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { mapWatchRow, WatchRow } from '@/services/watches';
import { Watch } from '@/types';

/** Full-text-ish search over the catalog (brand, model, reference, nickname). */
export async function searchWatchesRemote(
  query: string,
  brand?: string | null,
): Promise<Watch[]> {
  if (!isSupabaseConfigured) return [];
  const term = query.trim();
  if (!term) return [];

  let request = supabase
    .from('watch_catalog')
    .select('*')
    .or(
      `brand.ilike.%${term}%,model.ilike.%${term}%,reference.ilike.%${term}%,nickname.ilike.%${term}%`,
    )
    .limit(30);
  if (brand) {
    request = request.eq('brand', brand);
  }

  const { data, error } = await request;
  if (error) return [];
  return ((data ?? []) as WatchRow[]).map(mapWatchRow);
}
