import { getFirestore } from 'firebase-admin/firestore';

import { mapApiModelToWatch, type WatchResult } from './mapWatch';
import { searchModels } from './thewatchapi';

export type WatchAttributes = {
  brand?: string | null;
  model?: string | null;
  reference?: string | null;
  collection?: string | null;
  dialColor?: string | null;
  caseMaterial?: string | null;
  bezelType?: string | null;
  complications?: string[];
  confidence?: number;
  notes?: string | null;
};

export function buildSearchQuery(attributes: WatchAttributes): string {
  const parts = [
    attributes.reference,
    attributes.brand,
    attributes.collection,
    attributes.model,
  ].filter((part): part is string => Boolean(part?.trim()));

  return parts.join(' ').trim();
}

async function enrichFromCatalog(watches: WatchResult[]): Promise<WatchResult[]> {
  const db = getFirestore();
  return Promise.all(
    watches.map(async (w) => {
      let snap = await db.collection('watchCatalog').doc(w.slug).get();
      if (!snap.exists) {
        const byRef = await db
          .collection('watchCatalog')
          .where('reference', '==', w.reference)
          .limit(1)
          .get();
        snap = byRef.docs[0] ?? snap;
      }
      if (!snap.exists) return w;

      const data = snap.data()!;
      const dbPrice = (data.price as Record<string, unknown>) ?? {};
      const dbSpecs = (data.specifications as Record<string, unknown>) ?? {};
      const dbCommunity = (data.community as Record<string, unknown>) ?? {};

      return {
        ...w,
        slug: snap.id,
        model: String(data.model ?? w.model),
        price: {
          msrp: dbPrice.msrp != null ? Number(dbPrice.msrp) : null,
          currency: String(dbPrice.currency ?? 'USD'),
          marketPriceUsd: Number(dbPrice.marketPriceUsd ?? w.price.marketPriceUsd),
        },
        specifications: {
          ...w.specifications,
          movementType: dbSpecs.movementType
            ? String(dbSpecs.movementType)
            : w.specifications.movementType,
          diameter: dbSpecs.diameter != null ? Number(dbSpecs.diameter) : w.specifications.diameter,
        },
        community: {
          communityPhotoUrl:
            dbCommunity.communityPhotoUrl != null
              ? String(dbCommunity.communityPhotoUrl)
              : null,
          collectorsCount: Number(dbCommunity.collectorsCount ?? 0),
          wishlistCount: Number(dbCommunity.wishlistCount ?? 0),
          reviewCount: Number(dbCommunity.reviewCount ?? 0),
          ratingAverage: Number(dbCommunity.ratingAverage ?? 0),
          ratingDistribution:
            (dbCommunity.ratingDistribution as WatchResult['community']['ratingDistribution']) ??
            { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
          photoCount: Number(dbCommunity.photoCount ?? 0),
        },
      } as WatchResult;
    }),
  );
}

async function searchLocalCatalog(attributes: WatchAttributes): Promise<WatchResult[]> {
  const db = getFirestore();
  const results: WatchResult[] = [];
  const seen = new Set<string>();

  if (attributes.reference?.trim()) {
    const byRef = await db
      .collection('watchCatalog')
      .where('reference', '==', attributes.reference.trim())
      .limit(5)
      .get();

    for (const doc of byRef.docs) {
      if (seen.has(doc.id)) continue;
      seen.add(doc.id);
      results.push(mapFirestoreDoc(doc.id, doc.data()));
    }
  }

  if (attributes.brand?.trim()) {
    let query = db.collection('watchCatalog').where('brand', '==', attributes.brand.trim());
    if (attributes.model?.trim()) {
      query = query.where('model', '==', attributes.model.trim());
    }
    const snap = await query.limit(8).get();
    for (const doc of snap.docs) {
      if (seen.has(doc.id)) continue;
      seen.add(doc.id);
      results.push(mapFirestoreDoc(doc.id, doc.data()));
    }
  }

  return results;
}

function mapFirestoreDoc(id: string, data: Record<string, unknown>): WatchResult {
  const price = (data.price as Record<string, unknown>) ?? {};
  const specs = (data.specifications as Record<string, unknown>) ?? {};
  const community = (data.community as Record<string, unknown>) ?? {};

  return {
    slug: id,
    brand: String(data.brand ?? ''),
    model: String(data.model ?? ''),
    reference: String(data.reference ?? ''),
    price: {
      msrp: price.msrp != null ? Number(price.msrp) : null,
      currency: String(price.currency ?? 'USD'),
      marketPriceUsd: Number(price.marketPriceUsd ?? 0),
    },
    specifications: {
      movementType: specs.movementType ? String(specs.movementType) : undefined,
      caliber: specs.caliber ? String(specs.caliber) : null,
      caseMaterial: specs.caseMaterial ? String(specs.caseMaterial) : undefined,
      diameter: specs.diameter != null ? Number(specs.diameter) : undefined,
      waterResistance: specs.waterResistance != null ? Number(specs.waterResistance) : undefined,
      crystal: specs.crystal ? String(specs.crystal) : undefined,
      bracelet: specs.bracelet ? String(specs.bracelet) : undefined,
    },
    community: {
      communityPhotoUrl:
        community.communityPhotoUrl != null ? String(community.communityPhotoUrl) : null,
      collectorsCount: Number(community.collectorsCount ?? 0),
      wishlistCount: Number(community.wishlistCount ?? 0),
      reviewCount: Number(community.reviewCount ?? 0),
      ratingAverage: Number(community.ratingAverage ?? 0),
      ratingDistribution:
        (community.ratingDistribution as WatchResult['community']['ratingDistribution']) ??
        { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      photoCount: Number(community.photoCount ?? 0),
    },
    discontinued: Boolean(data.discontinued),
  };
}

export async function matchWatchesFromAttributes(
  attributes: WatchAttributes,
  watchApiToken?: string,
): Promise<WatchResult[]> {
  const localMatches = await searchLocalCatalog(attributes);
  const seen = new Set(localMatches.map((w) => w.slug));
  const merged = [...localMatches];

  const query = buildSearchQuery(attributes);
  if (query.length >= 2 && watchApiToken) {
    const apiModels = await searchModels(
      watchApiToken,
      query,
      attributes.brand?.trim() || undefined,
    );
    const apiMatches = await enrichFromCatalog(apiModels.map(mapApiModelToWatch));
    for (const watch of apiMatches) {
      if (seen.has(watch.slug)) continue;
      seen.add(watch.slug);
      merged.push(watch);
    }
  }

  return merged.slice(0, 8);
}
