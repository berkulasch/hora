import type { WatchApiModel } from './thewatchapi';

export type WatchResult = {
  slug: string;
  brand: string;
  model: string;
  reference: string;

  price: {
    msrp: number | null;
    currency: string;
    marketPriceUsd: number;
  };

  specifications: {
    movementType?: string;
    caliber?: string | null;
    caseMaterial?: string;
    diameter?: number;
    waterResistance?: number;
    powerReserve?: number;
    crystal?: string;
    bracelet?: string;
  };

  community: {
    communityPhotoUrl: string | null;
    collectorsCount: number;
    wishlistCount: number;
    reviewCount: number;
    ratingAverage: number;
    ratingDistribution: { 1: number; 2: number; 3: number; 4: number; 5: number };
    photoCount: number;
  };

  discontinued: boolean;
};

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function watchSlug(brand: string, model: string, reference: string): string {
  const refDigits = reference.replace(/\D/g, '');
  return `${slugify(brand)}-${slugify(model)}-${refDigits}`;
}

function parseCaseDiameterMm(value?: string): number | undefined {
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

export function mapApiModelToWatch(item: WatchApiModel): WatchResult {
  const movement = item.movement || undefined;
  const model = stripBrandPrefix(item.model, item.brand);
  return {
    slug: watchSlug(item.brand, model, item.reference_number),
    brand: item.brand,
    model,
    reference: item.reference_number,
    price: {
      msrp: null,
      currency: 'USD',
      marketPriceUsd: 0,
    },
    specifications: {
      movementType: inferMovementType(movement),
      diameter: parseCaseDiameterMm(item.case_diameter),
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
