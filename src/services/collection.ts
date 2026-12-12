import { supabase, toMs } from '@/lib/supabase';
import { stripUndefined } from '@/lib/sanitize';
import { deletePhoto, storagePathFromPublicUrl } from '@/services/storage';
import { CollectionItem, WatchCondition, WatchPhoto, WarrantyStatus } from '@/types';

const TABLE = 'collection_items';

export type CollectionItemRow = {
  id: string;
  user_id: string;
  watch_id: string;
  collection_id: string | null;
  photos: WatchPhoto[] | null;
  cover_photo_id: string | null;
  selected_community_photo_id: string | null;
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
    selectedCommunityPhotoId: row.selected_community_photo_id ?? undefined,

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

/** Someone else's shelf, as the viewer may see it. The visible_shelf RPC
 * applies the owner's privacy setting (private = mutual followers only) and
 * returns only public columns: never purchase price, notes or condition. */
export async function fetchVisibleCollection(uid: string): Promise<CollectionItem[]> {
  const { data, error } = await supabase.rpc('visible_shelf', { p_uid: uid });
  if (error) return [];
  return ((data ?? []) as Pick<
    CollectionItemRow,
    'id' | 'watch_id' | 'photos' | 'cover_photo_id' | 'selected_community_photo_id' | 'added_at'
  >[]).map((row) => ({
    id: row.id,
    watchId: row.watch_id,
    addedAt: toMs(row.added_at),
    photos: Array.isArray(row.photos) ? row.photos : [],
    coverPhotoId: row.cover_photo_id ?? undefined,
    selectedCommunityPhotoId: row.selected_community_photo_id ?? undefined,
  }));
}

/** Looks up whether the user already has this exact watch in their
 * collection, regardless of which sub-collection it's filed under —
 * used to keep the Add-by-Photo flow from creating a duplicate item when the
 * same catalog watch is added a second time. */
export async function findCollectionItemForWatch(
  uid: string,
  watchId: string,
): Promise<CollectionItem | null> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('user_id', uid)
    .eq('watch_id', watchId)
    .order('added_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return mapCollectionRow(data as CollectionItemRow);
}

/**
 * Low-level insert of a bare collection row. Callers MUST attach at least one
 * owner photo (via addWatchPhoto) before the item is considered a real shelf
 * entry. In practice this is only called from addIdentifiedWatchToCollection,
 * which orchestrates the photo upload as part of the same flow — no UI path
 * should call this directly. The "no photo, no shelf" rule lives in that
 * orchestration; keeping this helper's name intentionally low-level so a
 * future callsite is a signal to route through the capture flow instead.
 */
export async function insertCollectionItem(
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
  await removeShelfItems(uid, 'watch_id', watchId);
}

export async function removeCollectionItem(uid: string, itemId: string): Promise<void> {
  await removeShelfItems(uid, 'id', itemId);
}

/**
 * Deletes shelf items, then their image files. The database removes the
 * owner's Community Photos of a watch once it leaves their shelf (and the
 * catalog entry they created, if nobody else uses it) — see
 * supabase/shelf_removal_cleanup.sql. SQL can't touch Storage, so the files
 * are cleaned up here, best effort.
 */
async function removeShelfItems(uid: string, column: 'id' | 'watch_id', value: string): Promise<void> {
  const { data: items } = await supabase
    .from(TABLE)
    .select('watch_id, photos')
    .eq('user_id', uid)
    .eq(column, value);
  const rows = (items ?? []) as Pick<CollectionItemRow, 'watch_id' | 'photos'>[];
  const watchIds = [...new Set(rows.map((r) => r.watch_id))];
  const privatePhotoUrls = rows.flatMap((r) => (Array.isArray(r.photos) ? r.photos.map((p) => p.uri) : []));

  // Read before deleting: the trigger removes these rows with the item.
  const { data: community } = watchIds.length
    ? await supabase.from('community_photos').select('image_url').eq('user_id', uid).in('watch_id', watchIds)
    : { data: [] };
  const communityUrls = ((community ?? []) as { image_url: string }[]).map((r) => r.image_url);

  const { error } = await supabase.from(TABLE).delete().eq('user_id', uid).eq(column, value);
  if (error) throw new Error(error.message);

  void deleteShelfFiles(uid, privatePhotoUrls, communityUrls);
}

async function deleteShelfFiles(uid: string, privateUrls: string[], communityUrls: string[]): Promise<void> {
  try {
    let removable = communityUrls;
    if (communityUrls.length > 0) {
      // Keep a file that is still in use: a Community Photo row that
      // survived (another shelf item of the same watch) or a feed post that
      // shows it.
      const [{ data: stillListed }, { data: inPosts }] = await Promise.all([
        supabase.from('community_photos').select('image_url').eq('user_id', uid).in('image_url', communityUrls),
        supabase.from('posts').select('image_url').eq('author_id', uid).in('image_url', communityUrls),
      ]);
      const keep = new Set(
        [...(stillListed ?? []), ...(inPosts ?? [])].map((r) => (r as { image_url: string }).image_url),
      );
      removable = communityUrls.filter((u) => !keep.has(u));
    }
    const paths = [...privateUrls, ...removable]
      .map(storagePathFromPublicUrl)
      .filter((p): p is string => p != null);
    await Promise.all(paths.map(deletePhoto));
  } catch {
    // Best effort — an orphaned file is harmless.
  }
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

/**
 * Selects a Community Photo (any approved photo of this watch, contributed
 * by any user) as this owner's personal cover for it. Only ever touches this
 * one collection_items row — never the global `watch_catalog` record, and
 * never another user's collection. Verifies the photo actually belongs to
 * the same canonical watch before writing, since a mismatched id here would
 * silently show the wrong watch's photo as this item's cover.
 */
export async function setSelectedCommunityPhoto(
  uid: string,
  itemId: string,
  watchId: string,
  communityPhotoId: string | null,
): Promise<void> {
  if (communityPhotoId) {
    const { data: photo, error: photoError } = await supabase
      .from('community_photos')
      .select('id, watch_id')
      .eq('id', communityPhotoId)
      .maybeSingle();
    if (photoError || !photo) throw new Error('That photo could not be found.');
    if ((photo as { watch_id: string }).watch_id !== watchId) {
      throw new Error('That photo does not belong to this watch.');
    }
  }
  const { error } = await supabase
    .from(TABLE)
    .update({ selected_community_photo_id: communityPhotoId })
    .eq('user_id', uid)
    .eq('id', itemId);
  if (error) throw new Error(error.message);
}

// ─── Ownership details ──────────────────────────────────────────────────────

// No purchase price here: a watch's value is locked to the catalog/AI price.
export type OwnershipDetails = {
  purchaseDate?: number;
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
