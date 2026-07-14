import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { identifyWatchFromPhoto } from './identifyWatch';
import { mapApiModelToWatch, type WatchResult } from './mapWatch';
import { assertRateLimit } from './rateLimit';
import { searchModels, WatchApiError } from './thewatchapi';

export { identifyWatchFromPhoto };

initializeApp();

const watchApiToken = defineSecret('THEWATCHAPI_API_TOKEN');

export const searchWatches = onCall(
  {
    secrets: [watchApiToken],
    region: 'us-central1',
  },
  async (request): Promise<{ watches: WatchResult[] }> => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Sign in to search the catalog.');
    }

    const query = request.data?.query?.trim() ?? '';
    if (query.length < 2) {
      throw new HttpsError('invalid-argument', 'Search query must be at least 2 characters.');
    }
    if (query.length > 100) {
      throw new HttpsError('invalid-argument', 'Search query must be at most 100 characters.');
    }

    const brandFilter = request.data?.brand?.trim() || undefined;
    if (brandFilter && brandFilter.length > 50) {
      throw new HttpsError('invalid-argument', 'Brand filter must be at most 50 characters.');
    }

    await assertRateLimit(request.auth.uid, 'searchWatches');
    const token = watchApiToken.value();
    if (!token) {
      throw new HttpsError('failed-precondition', 'Watch API is not configured on the server.');
    }

    try {
      const models = await searchModels(token, query, brandFilter);
      const watches = models.map(mapApiModelToWatch);

      const db = getFirestore();
      const enriched = await Promise.all(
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
              movementType: dbSpecs.movementType ? String(dbSpecs.movementType) : w.specifications.movementType,
              diameter: dbSpecs.diameter != null ? Number(dbSpecs.diameter) : w.specifications.diameter,
            },
            community: {
              communityPhotoUrl: dbCommunity.communityPhotoUrl != null ? String(dbCommunity.communityPhotoUrl) : null,
              collectorsCount: Number(dbCommunity.collectorsCount ?? 0),
              wishlistCount: Number(dbCommunity.wishlistCount ?? 0),
              reviewCount: Number(dbCommunity.reviewCount ?? 0),
              ratingAverage: Number(dbCommunity.ratingAverage ?? 0),
              ratingDistribution: (dbCommunity.ratingDistribution as WatchResult['community']['ratingDistribution']) ?? { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
              photoCount: Number(dbCommunity.photoCount ?? 0),
            },
          } as WatchResult;
        }),
      );

      return { watches: enriched };
    } catch (err) {
      if (err instanceof WatchApiError) {
        if (err.code === 'usage_limit_reached' || err.status === 402) {
          throw new HttpsError('resource-exhausted', 'Watch API usage limit reached.');
        }
        if (err.status === 429) {
          throw new HttpsError('resource-exhausted', 'Too many search requests. Try again shortly.');
        }
        throw new HttpsError('internal', err.message);
      }
      throw err;
    }
  },
);
