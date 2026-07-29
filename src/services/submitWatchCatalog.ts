import { isSupabaseConfigured, supabase, SUPABASE_SETUP_MESSAGE } from '@/lib/supabase';
import { matchWatchesFromAttributes } from '@/services/matchWatchCatalog';
import { catalogPhotoPath, uploadPhoto } from '@/services/storage';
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

function normalizeReferenceValue(value: string): string {
  return value.toUpperCase().replace(/\s+/g, '');
}

async function insertCatalogWatch(
  uid: string,
  attributes: WatchIdentificationAttributes,
  photoLocalUri: string,
  brand: string,
  model: string,
  reference: string,
  slug: string,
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
  if (attributes.powerReserve != null) specifications.powerReserve = attributes.powerReserve;

  const categories = inferCategories(attributes);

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
    price: { msrp: null, currency: 'USD', marketPriceUsd: 0 },
    specifications,
    community_photo_url: photoUrl,
    photo_count: 1,
  });
  if (error) {
    // 23505 = unique_violation on the slug primary key — a concurrent request
    // (e.g. a duplicate tap) already created this exact watch. Link to it.
    if (error.code === '23505') {
      const created = await fetchWatch(slug);
      if (created) return { watch: created, isNew: false };
    }
    throw new Error(error.message);
  }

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
      price: { msrp: null, currency: 'USD', marketPriceUsd: 0 },
      specifications: specifications as Watch['specifications'],
      community: {
        communityPhotoUrl: photoUrl,
        stockPhotoUrl: null,
        collectorsCount: 0,
        wishlistCount: 0,
        reviewCount: 0,
        ratingCount: 0,
        ratingAverage: 0,
        ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0 },
        photoCount: 1,
      },
      createdAt: now,
      updatedAt: now,
    },
  };
}

/**
 * Finds the exact watch this identification refers to if it's already in the
 * catalog, otherwise creates it. Never creates a duplicate catalog record —
 * checked via (in order) an exact-identity match against the live catalog,
 * then the primary-key slug itself.
 */
export async function resolveOrCreateCatalogWatch(
  uid: string,
  attributes: WatchIdentificationAttributes,
  photoLocalUri: string,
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

  return insertCatalogWatch(uid, attributes, photoLocalUri, brand, model, reference, slug);
}
