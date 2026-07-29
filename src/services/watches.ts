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
  stock_photo_url: string | null;
  collectors_count: number;
  wishlist_count: number;
  review_count: number;
  rating_count: number;
  rating_average: number;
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
      stockPhotoUrl: row.stock_photo_url,
      collectorsCount: row.collectors_count ?? 0,
      wishlistCount: row.wishlist_count ?? 0,
      reviewCount: row.review_count ?? 0,
      ratingCount: row.rating_count ?? 0,
      ratingAverage: Number(row.rating_average ?? 0),
      ratingDistribution: {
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

const PAGE_SIZE = 1000;

/**
 * Fetches every catalog row, paging through in PAGE_SIZE chunks via `.range()`
 * rather than a single unbounded select — PostgREST/Supabase caps an
 * unranged request at a server-side default row limit, which would silently
 * truncate the catalog once it grows past that cap.
 */
export async function fetchAllWatches(): Promise<Watch[]> {
  if (!isSupabaseConfigured) return [];
  const all: WatchRow[] = [];
  let from = 0;
  try {
    for (;;) {
      const { data, error } = await supabase
        .from(TABLE)
        .select('*')
        .order('brand')
        .order('model')
        .range(from, from + PAGE_SIZE - 1);
      if (error) break;
      const rows = (data ?? []) as WatchRow[];
      all.push(...rows);
      if (rows.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }
  } catch {
    // fall through and return whatever pages succeeded
  }
  return all.map(mapWatchRow);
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

export async function fetchWatchesByBrand(brand: string): Promise<Watch[]> {
  return runList((q) => q.eq('brand', brand).order('model'));
}

/** Case-insensitive brand lookup — useful when the brand string comes from a
 * free-text guess (e.g. Gemini) rather than a value already sourced from the catalog. */
export async function fetchWatchesByBrandCI(brand: string): Promise<Watch[]> {
  return runList((q) => q.ilike('brand', brand).order('model'));
}

/** Case-insensitive exact reference lookup — used to find the same watch across
 * two identifications whose brand text differs (e.g. "Hamilton" vs "Hamilton
 * Watch Co."), which a brand-scoped candidate fetch alone would miss entirely. */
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
