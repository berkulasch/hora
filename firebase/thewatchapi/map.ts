import type { WatchApiModel } from './types';

export type CatalogWatch = {
  slug: string;
  brand: string;
  collection?: string;
  model: string;
  reference: string;

  price: {
    msrp?: number | null;
    currency: string;
    marketPriceUsd: number;
  };

  specifications: {
    movementType?: string;
    caliber?: string | null;
    caseMaterial?: string;
    bezelMaterial?: string;
    crystal?: string;
    dialColor?: string;
    bracelet?: string;
    clasp?: string;
    diameter?: number;
    lugToLug?: number;
    thickness?: number;
    lugWidth?: number;
    waterResistance?: number;
    powerReserve?: number;
    jewels?: number;
    frequency?: string;
    weight?: string;
  };

  community: {
    communityPhotoUrl: null;
    collectorsCount: 0;
    wishlistCount: 0;
    reviewCount: 0;
    ratingAverage: 0;
    ratingDistribution: { 1: 0; 2: 0; 3: 0; 4: 0; 5: 0 };
    photoCount: 0;
  };

  discontinued: false;
};

function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function watchSlugFromApi(brand: string, model: string, reference: string): string {
  const refDigits = reference.replace(/\D/g, '');
  return `${slug(brand)}-${slug(model)}-${refDigits}`;
}

export function parseCaseDiameterMm(value?: string): number | undefined {
  if (!value) return undefined;
  const match = value.match(/(\d+(?:\.\d+)?)/);
  return match ? Math.round(Number(match[1])) : undefined;
}

function stripBrandPrefix(model: string, brand: string): string {
  const prefix = `${brand} `;
  return model.startsWith(prefix) ? model.slice(prefix.length) : model;
}

function inferMovementType(movement?: string): string | undefined {
  if (!movement) return undefined;
  const m = movement.toLowerCase();
  if (m.includes('quartz')) return 'Quartz';
  if (m.includes('manual') || m.includes('hand')) return 'Manual-winding';
  if (m.includes('automatic') || m.includes('auto') || m.includes('spring drive')) return 'Automatic';
  return undefined;
}

export function mapApiModelToWatch(
  item: WatchApiModel,
  catalogByReference?: Map<string, CatalogWatch>,
): CatalogWatch {
  const refKey = item.reference_number.toUpperCase();
  const existing = catalogByReference?.get(refKey);

  const movementType = inferMovementType(item.movement || undefined);
  const diameter = parseCaseDiameterMm(item.case_diameter);
  const model = stripBrandPrefix(item.model, item.brand);
  const watchSlug = watchSlugFromApi(item.brand, model, item.reference_number);

  if (existing) {
    return {
      ...existing,
      specifications: {
        ...existing.specifications,
        movementType: movementType ?? existing.specifications.movementType,
        diameter: diameter ?? existing.specifications.diameter,
      },
    };
  }

  return {
    slug: watchSlug,
    brand: item.brand,
    model,
    reference: item.reference_number,
    price: {
      msrp: null,
      currency: 'USD',
      marketPriceUsd: 0,
    },
    specifications: {
      movementType,
      diameter,
    },
    community: {
      communityPhotoUrl: null,
      collectorsCount: 0,
      wishlistCount: 0,
      reviewCount: 0,
      ratingAverage: 0,
      ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      photoCount: 0,
    },
    discontinued: false,
  };
}

export function buildCatalogByReference(watches: CatalogWatch[]): Map<string, CatalogWatch> {
  const map = new Map<string, CatalogWatch>();
  for (const w of watches) {
    map.set(w.reference.toUpperCase(), w);
  }
  return map;
}
