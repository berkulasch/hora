import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '@/lib/firebase';
import { waitForFirestoreAuth } from '@/lib/waitForFirestoreAuth';
import { Watch } from '@/types';

const COLLECTION = 'watchCatalog';

function fromDoc(id: string, data: Record<string, unknown>): Watch {
  const price = (data.price as Record<string, unknown>) ?? {};
  const specs = (data.specifications as Record<string, unknown>) ?? {};
  const community = (data.community as Record<string, unknown>) ?? {};

  return {
    id,
    slug: String(data.slug ?? id),

    brand: String(data.brand ?? ''),
    collection: data.collection != null ? String(data.collection) : undefined,
    model: String(data.model ?? ''),
    reference: String(data.reference ?? ''),
    nickname: data.nickname != null ? String(data.nickname) : undefined,
    description: data.description != null ? String(data.description) : undefined,
    categories: Array.isArray(data.categories)
      ? (data.categories as Watch['categories'])
      : undefined,
    releaseYear: data.releaseYear != null ? Number(data.releaseYear) : undefined,
    discontinued: Boolean(data.discontinued ?? false),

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
      communityPhotoUrl: community.communityPhotoUrl != null ? String(community.communityPhotoUrl) : null,
      collectorsCount: Number(community.collectorsCount ?? 0),
      wishlistCount: Number(community.wishlistCount ?? 0),
      reviewCount: Number(community.reviewCount ?? 0),
      ratingAverage: Number(community.ratingAverage ?? 0),
      ratingDistribution:
        (community.ratingDistribution as Watch['community']['ratingDistribution']) ??
        { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      photoCount: Number(community.photoCount ?? 0),
    },

    createdAt: Number(data.createdAt ?? 0),
    updatedAt: Number(data.updatedAt ?? 0),
  };
}

export async function fetchAllWatches(): Promise<Watch[]> {
  if (!isFirebaseConfigured || !db) return [];
  try {
    await waitForFirestoreAuth();
    const snap = await getDocs(
      query(collection(db, COLLECTION), orderBy('brand'), orderBy('model')),
    );
    console.log(`[watchCatalog] fetchAllWatches: ${snap.size} doc(s)`, snap.docs.map((d) => d.id));
    return snap.docs.map((d) => fromDoc(d.id, d.data()));
  } catch (err) {
    console.error('[watchCatalog] fetchAllWatches failed:', err);
    return [];
  }
}

export async function fetchWatch(id: string): Promise<Watch | null> {
  if (!isFirebaseConfigured || !db) return null;
  try {
    await waitForFirestoreAuth();
    const snap = await getDoc(doc(db, COLLECTION, id));
    if (!snap.exists()) return null;
    return fromDoc(snap.id, snap.data());
  } catch {
    return null;
  }
}

export async function fetchWatchesByIds(ids: string[]): Promise<Watch[]> {
  if (ids.length === 0) return [];
  const results = await Promise.all(ids.map((id) => fetchWatch(id)));
  return results.filter((w): w is Watch => w !== null);
}

export async function fetchWatchesByBrand(brand: string): Promise<Watch[]> {
  if (!isFirebaseConfigured || !db) return [];
  try {
    await waitForFirestoreAuth();
    const snap = await getDocs(
      query(collection(db, COLLECTION), where('brand', '==', brand), orderBy('model')),
    );
    return snap.docs.map((d) => fromDoc(d.id, d.data()));
  } catch {
    return [];
  }
}

export async function fetchWatchesByCategory(category: string): Promise<Watch[]> {
  if (!isFirebaseConfigured || !db) return [];
  try {
    await waitForFirestoreAuth();
    const snap = await getDocs(
      query(collection(db, COLLECTION), where('category', '==', category), orderBy('brand'), orderBy('model')),
    );
    return snap.docs.map((d) => fromDoc(d.id, d.data()));
  } catch {
    return [];
  }
}

export async function fetchRecentlyAdded(count = 20): Promise<Watch[]> {
  if (!isFirebaseConfigured || !db) return [];
  try {
    await waitForFirestoreAuth();
    const snap = await getDocs(
      query(collection(db, COLLECTION), orderBy('createdAt', 'desc'), limit(count)),
    );
    return snap.docs.map((d) => fromDoc(d.id, d.data()));
  } catch {
    return [];
  }
}

export async function fetchTopRated(count = 20): Promise<Watch[]> {
  if (!isFirebaseConfigured || !db) return [];
  try {
    await waitForFirestoreAuth();
    const snap = await getDocs(
      query(collection(db, COLLECTION), orderBy('community.ratingAverage', 'desc'), limit(count)),
    );
    return snap.docs.map((d) => fromDoc(d.id, d.data()));
  } catch (err) {
    console.error('[watchCatalog] fetchTopRated failed:', err);
    return [];
  }
}

export async function fetchMostCollected(count = 20): Promise<Watch[]> {
  if (!isFirebaseConfigured || !db) return [];
  try {
    await waitForFirestoreAuth();
    const snap = await getDocs(
      query(collection(db, COLLECTION), orderBy('community.collectorsCount', 'desc'), limit(count)),
    );
    return snap.docs.map((d) => fromDoc(d.id, d.data()));
  } catch (err) {
    console.error('[watchCatalog] fetchMostCollected failed:', err);
    return [];
  }
}

export async function fetchMostWishlisted(count = 20): Promise<Watch[]> {
  if (!isFirebaseConfigured || !db) return [];
  try {
    await waitForFirestoreAuth();
    const snap = await getDocs(
      query(collection(db, COLLECTION), orderBy('community.wishlistCount', 'desc'), limit(count)),
    );
    return snap.docs.map((d) => fromDoc(d.id, d.data()));
  } catch (err) {
    console.error('[watchCatalog] fetchMostWishlisted failed:', err);
    return [];
  }
}
