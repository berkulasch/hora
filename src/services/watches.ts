import { isSupabaseConfigured, supabase, toMs } from '@/lib/supabase';
import { Watch } from '@/types';

const TABLE = 'watch_catalog';

export type WatchRow = {
  slug: string;
  brand: string;
  model: string;
  reference: string;
  collection_name: string | null;
  nickname: string | null;
  description: string | null;
  categories: string[] | null;
  release_year: number | null;
  discontinued: boolean;
  submitted_by: string | null;
  price: Record<string, unknown> | null;
  specifications: Record<string, unknown> | null;
  community_photo_url: string | null;
  collectors_count: number;
  wishlist_count: number;
  review_count: number;
  rating_average: number;
  rating_count: number | null;
  rating_distribution: Record<string, number> | null;
  photo_count: number;
  created_at: string;
  updated_at: string;
};

export function mapWatchRow(row: WatchRow): Watch {
  const price = row.price ?? {};
  const specs = row.specifications ?? {};
  const dist = row.rating_distribution ?? {};

  return {
    id: row.slug,
    slug: row.slug,

    brand: row.brand ?? '',
    collection: row.collection_name ?? undefined,
    model: row.model ?? '',
    reference: row.reference ?? '',
    nickname: row.nickname ?? undefined,
    description: row.description ?? undefined,
    categories: (row.categories as Watch['categories']) ?? undefined,
    releaseYear: row.release_year ?? undefined,
    discontinued: Boolean(row.discontinued),
    submittedBy: row.submitted_by ?? undefined,

    price: {
      msrp: price.msrp != null ? Number(price.msrp) : undefined,
      currency: String(price.currency ?? 'USD'),
      marketPriceUsd: Number(price.marketPriceUsd ?? 0),
      // Absent on rows written before this distinction existed — left
      // undefined rather than guessed, so the UI falls back to a neutral
      // label instead of asserting a provenance we don't actually know.
      source: price.source === 'user' || price.source === 'ai_estimate' ? price.source : undefined,
    },

    specifications: {
      movementType: specs.movementType != null ? String(specs.movementType) : undefined,
      caliber: specs.caliber != null ? String(specs.caliber) : undefined,
      caseMaterial: specs.caseMaterial != null ? String(specs.caseMaterial) : undefined,
      bezelMaterial: specs.bezelMaterial != null ? String(specs.bezelMaterial) : undefined,
      crystal: specs.crystal != null ? String(specs.crystal) : undefined,
      dialColor: specs.dialColor != null ? String(specs.dialColor) : undefined,
      bracelet: specs.bracelet != null ? String(specs.bracelet) : undefined,
      clasp: specs.clasp != null ? String(specs.clasp) : undefined,
      diameter: specs.diameter != null ? Number(specs.diameter) : undefined,
      lugToLug: specs.lugToLug != null ? Number(specs.lugToLug) : undefined,
      thickness: specs.thickness != null ? Number(specs.thickness) : undefined,
      lugWidth: specs.lugWidth != null ? Number(specs.lugWidth) : undefined,
      waterResistance: specs.waterResistance != null ? Number(specs.waterResistance) : undefined,
      powerReserve: specs.powerReserve != null ? Number(specs.powerReserve) : undefined,
      jewels: specs.jewels != null ? Number(specs.jewels) : undefined,
      frequency: specs.frequency != null ? String(specs.frequency) : undefined,
      weight: specs.weight != null ? String(specs.weight) : undefined,
    },

    community: {
      communityPhotoUrl: row.community_photo_url,
      collectorsCount: row.collectors_count ?? 0,
      wishlistCount: row.wishlist_count ?? 0,
      reviewCount: row.review_count ?? 0,
      ratingAverage: Number(row.rating_average ?? 0),
      ratingCount: Number(row.rating_count ?? 0),
      ratingDistribution: {
        0: Number(dist['0'] ?? 0),
        1: Number(dist['1'] ?? 0),
        2: Number(dist['2'] ?? 0),
        3: Number(dist['3'] ?? 0),
        4: Number(dist['4'] ?? 0),
        5: Number(dist['5'] ?? 0),
        6: Number(dist['6'] ?? 0),
        7: Number(dist['7'] ?? 0),
        8: Number(dist['8'] ?? 0),
        9: Number(dist['9'] ?? 0),
        10: Number(dist['10'] ?? 0),
      },
      photoCount: row.photo_count ?? 0,
    },

    createdAt: toMs(row.created_at),
    updatedAt: toMs(row.updated_at),
  };
}

type WatchQuery = ReturnType<ReturnType<typeof supabase.from>['select']>;

async function runList(build: (q: WatchQuery) => WatchQuery): Promise<Watch[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const query = build(supabase.from(TABLE).select('*'));
    const { data, error } = await query;
    if (error) return [];
    return ((data ?? []) as WatchRow[]).map(mapWatchRow);
  } catch {
    return [];
  }
}

export async function fetchAllWatches(): Promise<Watch[]> {
  return runList((q) => q.order('brand').order('model'));
}

export async function fetchWatch(id: string): Promise<Watch | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase.from(TABLE).select('*').eq('slug', id).maybeSingle();
    if (error || !data) return null;
    return mapWatchRow(data as WatchRow);
  } catch {
    return null;
  }
}

export async function fetchWatchesByIds(ids: string[]): Promise<Watch[]> {
  if (ids.length === 0) return [];
  return runList((q) => q.in('slug', ids));
}

/**
 * Like fetchWatchesByIds, but a network or query failure throws instead of
 * looking like "no rows". The Shelf uses it so a failed load can offer a
 * retry rather than quietly dropping watches the user owns.
 */
export async function fetchWatchesByIdsOrThrow(ids: string[]): Promise<Watch[]> {
  if (ids.length === 0 || !isSupabaseConfigured) return [];
  const { data, error } = await supabase.from(TABLE).select('*').in('slug', ids);
  if (error) throw error;
  return ((data ?? []) as WatchRow[]).map(mapWatchRow);
}

export async function fetchWatchesByBrand(brand: string): Promise<Watch[]> {
  return runList((q) => q.eq('brand', brand).order('model'));
}

// Case-insensitive variants used by catalog matching, where an AI-detected or
// user-corrected brand/reference must line up with however it happens to be
// cased in the catalog (e.g. "ROLEX" vs "Rolex").
export async function fetchWatchesByBrandCI(brand: string): Promise<Watch[]> {
  return runList((q) => q.ilike('brand', brand).order('model'));
}

export async function fetchWatchesByReferenceCI(reference: string): Promise<Watch[]> {
  return runList((q) => q.ilike('reference', reference));
}

export async function fetchWatchesByCategory(category: string): Promise<Watch[]> {
  return runList((q) => q.contains('categories', [category]).order('brand').order('model'));
}

export async function fetchRecentlyAdded(count = 20): Promise<Watch[]> {
  return runList((q) => q.order('created_at', { ascending: false }).limit(count));
}

export async function fetchTopRated(count = 20): Promise<Watch[]> {
  return runList((q) => q.order('rating_average', { ascending: false }).limit(count));
}

export async function fetchMostCollected(count = 20): Promise<Watch[]> {
  return runList((q) => q.order('collectors_count', { ascending: false }).limit(count));
}

export async function fetchMostWishlisted(count = 20): Promise<Watch[]> {
  return runList((q) => q.order('wishlist_count', { ascending: false }).limit(count));
}
