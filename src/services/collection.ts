import { supabase, toMs } from '@/lib/supabase';
import { stripUndefined } from '@/lib/sanitize';
import { CollectionItem, WatchCondition, WatchPhoto, WarrantyStatus } from '@/types';

const TABLE = 'collection_items';

export type CollectionItemRow = {
  id: string;
  user_id: string;
  watch_id: string;
  collection_id: string | null;
  photos: WatchPhoto[] | null;
  cover_photo_id: string | null;
  purchase_date: number | null;
  purchase_price_usd: number | null;
  condition: string | null;
  warranty_status: string | null;
  has_box_and_papers: boolean | null;
  notes: string | null;
  is_public: boolean | null;
  likes_count: number | null;
  added_at: string;
};

export function mapCollectionRow(row: CollectionItemRow): CollectionItem {
  return {
    id: row.id,
    watchId: row.watch_id,
    addedAt: toMs(row.added_at),
    collectionId: row.collection_id ?? undefined,

    photos: Array.isArray(row.photos) ? row.photos : [],
    coverPhotoId: row.cover_photo_id ?? undefined,

    purchaseDate: row.purchase_date != null ? Number(row.purchase_date) : undefined,
    purchasePriceUsd: row.purchase_price_usd != null ? Number(row.purchase_price_usd) : undefined,
    condition: (row.condition as WatchCondition | null) ?? undefined,
    warrantyStatus: (row.warranty_status as WarrantyStatus | null) ?? undefined,
    hasBoxAndPapers: row.has_box_and_papers ?? undefined,
    notes: row.notes ?? undefined,

    isPublic: row.is_public ?? undefined,
    likesCount: row.likes_count ?? undefined,
  };
}

export async function fetchCollection(uid: string): Promise<CollectionItem[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('user_id', uid)
    .order('added_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as CollectionItemRow[]).map(mapCollectionRow);
}

export async function addToCollection(
  uid: string,
  watchId: string,
  collectionId?: string | null,
): Promise<string> {
  const { data, error } = await supabase
    .from(TABLE)
    .insert({
      user_id: uid,
      watch_id: watchId,
      collection_id: collectionId ?? null,
      photos: [],
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

export async function removeFromCollectionByWatchId(uid: string, watchId: string): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq('user_id', uid).eq('watch_id', watchId);
  if (error) throw new Error(error.message);
}

export async function removeCollectionItem(uid: string, itemId: string): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq('user_id', uid).eq('id', itemId);
  if (error) throw new Error(error.message);
}

// ─── Photos ────────────────────────────────────────────────────────────────

async function fetchPhotos(uid: string, itemId: string): Promise<{
  photos: WatchPhoto[];
  coverPhotoId: string | null;
} | null> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('photos, cover_photo_id')
    .eq('user_id', uid)
    .eq('id', itemId)
    .maybeSingle();
  if (error || !data) return null;
  return {
    photos: Array.isArray(data.photos) ? (data.photos as WatchPhoto[]) : [],
    coverPhotoId: (data.cover_photo_id as string | null) ?? null,
  };
}

export async function addWatchPhoto(
  uid: string,
  itemId: string,
  photo: WatchPhoto,
): Promise<void> {
  const current = await fetchPhotos(uid, itemId);
  if (!current) return;
  const { error } = await supabase
    .from(TABLE)
    .update({ photos: [...current.photos, photo] })
    .eq('user_id', uid)
    .eq('id', itemId);
  if (error) throw new Error(error.message);
}

export async function removeWatchPhoto(
  uid: string,
  itemId: string,
  photoId: string,
): Promise<void> {
  const current = await fetchPhotos(uid, itemId);
  if (!current) return;
  const updated = current.photos.filter((p) => p.id !== photoId);
  const patch: Record<string, unknown> = { photos: updated };
  if (current.coverPhotoId === photoId) {
    patch.cover_photo_id = null;
  }
  const { error } = await supabase.from(TABLE).update(patch).eq('user_id', uid).eq('id', itemId);
  if (error) throw new Error(error.message);
}

export async function setCoverPhoto(
  uid: string,
  itemId: string,
  photoId: string,
): Promise<void> {
  const { error } = await supabase
    .from(TABLE)
    .update({ cover_photo_id: photoId })
    .eq('user_id', uid)
    .eq('id', itemId);
  if (error) throw new Error(error.message);
}

// ─── Ownership details ──────────────────────────────────────────────────────

export type OwnershipDetails = {
  purchaseDate?: number;
  purchasePriceUsd?: number;
  condition?: WatchCondition;
  warrantyStatus?: WarrantyStatus;
  hasBoxAndPapers?: boolean;
  notes?: string;
};

export async function updateOwnershipDetails(
  uid: string,
  itemId: string,
  details: OwnershipDetails,
): Promise<void> {
  const payload = stripUndefined({
    purchase_date: details.purchaseDate,
    purchase_price_usd: details.purchasePriceUsd,
    condition: details.condition,
    warranty_status: details.warrantyStatus,
    has_box_and_papers: details.hasBoxAndPapers,
    notes: details.notes,
  });
  const { error } = await supabase.from(TABLE).update(payload).eq('user_id', uid).eq('id', itemId);
  if (error) throw new Error(error.message);
}

// ─── Collection grouping ────────────────────────────────────────────────────

export async function moveToCollection(
  uid: string,
  itemId: string,
  collectionId: string | null,
): Promise<void> {
  const { error } = await supabase
    .from(TABLE)
    .update({ collection_id: collectionId ?? null })
    .eq('user_id', uid)
    .eq('id', itemId);
  if (error) throw new Error(error.message);
}

// ─── Visibility ─────────────────────────────────────────────────────────────

export async function setItemPublic(
  uid: string,
  itemId: string,
  isPublic: boolean,
): Promise<void> {
  const { error } = await supabase
    .from(TABLE)
    .update({ is_public: isPublic })
    .eq('user_id', uid)
    .eq('id', itemId);
  if (error) throw new Error(error.message);
}
