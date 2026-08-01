import { isSupabaseConfigured, supabase, SUPABASE_SETUP_MESSAGE } from '@/lib/supabase';
import { submitCommunityPhoto } from '@/services/communityPhotos';
import { matchWatchesFromAttributes, normalizeReferenceValue } from '@/services/matchWatchCatalog';
import { catalogPhotoPath, deletePhoto, uploadPhoto } from '@/services/storage';
import { fetchWatch } from '@/services/watches';
import { Watch, WatchCategory, WatchIdentificationAttributes } from '@/types';
import { slugify, watchSlug } from '@/utils/watchSlug';

function inferCategories(attributes: WatchIdentificationAttributes): WatchCategory[] {
  const fromAgent = (attributes.categories ?? []).filter(
    (c): c is WatchCategory =>
      ['Dive', 'Dress', 'Chronograph', 'GMT', 'Field', 'Pilot', 'Racing', 'Moonphase', 'Worldtimer'].includes(c),
  );
  if (fromAgent.length > 0) return fromAgent;

  const hints = [
    ...(attributes.complications ?? []),
    attributes.collection ?? '',
    attributes.model ?? '',
    attributes.bezelType ?? '',
  ]
    .join(' ')
    .toLowerCase();

  const inferred: WatchCategory[] = [];
  if (hints.includes('dive') || hints.includes('diver')) inferred.push('Dive');
  if (hints.includes('chrono')) inferred.push('Chronograph');
  if (hints.includes('gmt')) inferred.push('GMT');
  if (hints.includes('pilot') || hints.includes('aviation')) inferred.push('Pilot');
  if (hints.includes('field') || hints.includes('military')) inferred.push('Field');
  if (hints.includes('dress')) inferred.push('Dress');
  return inferred;
}

/**
 * Creates the catalog row AND its first Community Photo in one step. The
 * photo is uploaded once and inserted into `community_photos` —
 * `watch_catalog.photo_count` / `community_photo_url` are then filled in
 * automatically by the DB trigger in supabase/community_photos_sync.sql, not
 * set directly here. This is what keeps "Add to Catalog" from ever silently
 * creating a catalog watch with zero real Community Photos rows.
 */
async function insertCatalogWatch(
  uid: string,
  attributes: WatchIdentificationAttributes,
  photoLocalUri: string,
  brand: string,
  model: string,
  reference: string,
  slug: string,
  currency: string,
  priceSource: 'user' | 'ai_estimate',
): Promise<{ watch: Watch; isNew: boolean }> {
  const photoUrl = await uploadPhoto(photoLocalUri, catalogPhotoPath(uid, slug));

  const description =
    attributes.description?.trim() ||
    [brand, attributes.collection, model].filter(Boolean).join(' ').trim();

  const specifications: Record<string, unknown> = {};
  if (attributes.movementType) specifications.movementType = attributes.movementType;
  if (attributes.caliber) specifications.caliber = attributes.caliber;
  if (attributes.caseMaterial) specifications.caseMaterial = attributes.caseMaterial;
  if (attributes.bezelMaterial ?? attributes.bezelType) {
    specifications.bezelMaterial = attributes.bezelMaterial ?? attributes.bezelType;
  }
  if (attributes.crystal) specifications.crystal = attributes.crystal;
  if (attributes.dialColor) specifications.dialColor = attributes.dialColor;
  if (attributes.bracelet) specifications.bracelet = attributes.bracelet;
  if (attributes.diameter != null) specifications.diameter = attributes.diameter;
  if (attributes.waterResistance != null) specifications.waterResistance = attributes.waterResistance;

  const categories = inferCategories(attributes);
  const estimatedPrice =
    typeof attributes.estimatedPriceUsd === 'number' && attributes.estimatedPriceUsd >= 0
      ? Math.round(attributes.estimatedPriceUsd)
      : 0;

  const { error } = await supabase.from('watch_catalog').insert({
    slug,
    brand,
    model,
    reference,
    collection_name: attributes.collection?.trim() || null,
    description,
    categories,
    discontinued: false,
    submitted_by: uid,
    price: { msrp: null, currency, marketPriceUsd: estimatedPrice, source: priceSource },
    specifications,
  });
  if (error) {
    // 23505 = unique_violation on the slug primary key — a concurrent request
    // (e.g. a duplicate tap) already created this exact watch. Link to it
    // instead of leaving the just-uploaded photo orphaned.
    if (error.code === '23505') {
      await deletePhoto(catalogPhotoPath(uid, slug));
      const created = await fetchWatch(slug);
      if (created) return { watch: created, isNew: false };
    }
    throw new Error(error.message);
  }

  // The watch's first Community Photo — not a separate legacy display field.
  await submitCommunityPhoto(uid, slug, photoUrl);

  const created = await fetchWatch(slug);
  if (created) return { watch: created, isNew: true };

  const now = Date.now();
  return {
    isNew: true,
    watch: {
      id: slug,
      slug,
      brand,
      model,
      reference,
      collection: attributes.collection?.trim() || undefined,
      description,
      categories,
      discontinued: false,
      submittedBy: uid,
      price: { msrp: null, currency, marketPriceUsd: estimatedPrice, source: priceSource },
      specifications: specifications as Watch['specifications'],
      community: {
        communityPhotoUrl: photoUrl,
        collectorsCount: 0,
        wishlistCount: 0,
        reviewCount: 0,
        ratingAverage: 0,
        ratingCount: 0,
        ratingDistribution: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0 },
        photoCount: 1,
      },
      createdAt: now,
      updatedAt: now,
    },
  };
}

/**
 * Finds the exact watch this identification refers to if it's already in the
 * catalog, otherwise creates it. Never creates a duplicate catalog record for
 * the same normalized reference — checked via (in order):
 *   1. An exact-identity match against the live catalog (matchWatchesFromAttributes
 *      — reference-first, brand+model only when no reference is available;
 *      never a fuzzy/AI-similarity match).
 *   2. The primary-key slug itself, as a final concurrent-write safety net.
 * `attributes` is treated as authoritative here — when the caller is coming
 * from the "Edit details" correction + AI-enrichment path, it has already
 * had the user-confirmed brand/model/reference/price folded in, and AI is
 * only ever supplying the *other* fields, never these.
 */
export async function resolveOrCreateCatalogWatch(
  uid: string,
  attributes: WatchIdentificationAttributes,
  photoLocalUri: string,
  currency = 'USD',
  priceSource: 'user' | 'ai_estimate' = 'ai_estimate',
): Promise<{ watch: Watch; isNew: boolean }> {
  if (!isSupabaseConfigured) {
    throw new Error(SUPABASE_SETUP_MESSAGE);
  }
  if (!attributes.brand?.trim() || !attributes.model?.trim()) {
    throw new Error('Brand and model are required to add a watch to the catalog. Try a clearer photo.');
  }

  // Exact-identity check across the live catalog — the same gate that decides
  // whether "Catalog Matches" is shown, so the two can never disagree.
  const [exact] = await matchWatchesFromAttributes(attributes);
  if (exact) return { watch: exact, isNew: false };

  const brand = attributes.brand.trim();
  const model = attributes.model.trim();
  const reference = attributes.reference?.trim() || `COMM-${Date.now().toString(36)}`;
  let slug = watchSlug(brand, model, reference);

  // watchSlug keeps only reference *digits*, so two references differing by a
  // letter suffix only (116610LN vs 116610LV) can collide on the same slug.
  // If that slug is already taken by a watch with a genuinely different
  // reference, disambiguate instead of misattributing this photo to it.
  const bySlug = await fetchWatch(slug);
  if (bySlug) {
    if (normalizeReferenceValue(bySlug.reference) === normalizeReferenceValue(reference)) {
      return { watch: bySlug, isNew: false };
    }
    slug = `${slug}-${slugify(reference)}`;
  }

  return insertCatalogWatch(uid, attributes, photoLocalUri, brand, model, reference, slug, currency, priceSource);
}

/**
 * Persists a user-confirmed price onto an EXISTING catalog watch — the case
 * `resolveOrCreateCatalogWatch`/the exact-match path never covers, since
 * matching an existing watch by design never touches its price. Callers must
 * decide for themselves whether this call should even happen (no valid price
 * yet, or the user explicitly confirmed overwriting one that already has a
 * value) — this function unconditionally sets the given price and stamps
 * `source: 'user'`; it never invents a decision about *whether* to overwrite.
 * Refetches after writing so the caller gets the persisted row back, not a
 * stale pre-update copy.
 */
export async function setUserPriceOnCatalogWatch(
  watchId: string,
  priceUsd: number,
  currency: string,
): Promise<Watch> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);
  const current = await fetchWatch(watchId);
  if (!current) throw new Error('Watch not found.');

  const price = {
    msrp: current.price.msrp ?? null,
    currency,
    marketPriceUsd: Math.round(priceUsd),
    source: 'user' as const,
  };

  const { error } = await supabase.from('watch_catalog').update({ price }).eq('slug', watchId);
  if (error) throw new Error(error.message);

  const updated = await fetchWatch(watchId);
  return updated ?? { ...current, price };
}
