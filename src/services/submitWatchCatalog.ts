import { isSupabaseConfigured, supabase, SUPABASE_SETUP_MESSAGE } from '@/lib/supabase';
import { catalogPhotoPath, uploadPhoto } from '@/services/storage';
import { fetchWatch } from '@/services/watches';
import { Watch, WatchCategory, WatchIdentificationAttributes } from '@/types';
import { watchSlug } from '@/utils/watchSlug';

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

export async function submitWatchToCatalog(
  uid: string,
  attributes: WatchIdentificationAttributes,
  photoLocalUri: string,
): Promise<Watch> {
  if (!isSupabaseConfigured) {
    throw new Error(SUPABASE_SETUP_MESSAGE);
  }

  if (!attributes.brand?.trim() || !attributes.model?.trim()) {
    throw new Error('Brand and model are required to add a watch to the catalog. Try a clearer photo.');
  }

  const brand = attributes.brand.trim();
  const model = attributes.model.trim();
  const reference = attributes.reference?.trim() || `COMM-${Date.now().toString(36)}`;
  const slug = watchSlug(brand, model, reference);

  const existing = await fetchWatch(slug);
  if (existing) {
    throw new Error('This watch is already in the catalog. Select it from the matches instead.');
  }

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
    typeof attributes.estimatedPriceUsd === 'number' && attributes.estimatedPriceUsd > 0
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
    price: { msrp: null, currency: 'USD', marketPriceUsd: estimatedPrice },
    specifications,
    community_photo_url: photoUrl,
    photo_count: 1,
  });
  if (error) throw new Error(error.message);

  const created = await fetchWatch(slug);
  if (created) return created;

  const now = Date.now();
  return {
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
    price: { msrp: null, currency: 'USD', marketPriceUsd: estimatedPrice },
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
  };
}
