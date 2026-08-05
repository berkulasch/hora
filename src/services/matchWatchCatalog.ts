import {
  fetchAllWatches,
  fetchWatchesByBrand,
  fetchWatchesByBrandCI,
  fetchWatchesByReferenceCI,
} from '@/services/watches';
import { Watch, WatchIdentificationAttributes } from '@/types';

export function buildSearchQuery(attributes: WatchIdentificationAttributes): string {
  const parts = [
    attributes.reference,
    attributes.brand,
    attributes.collection,
    attributes.model,
  ].filter((part): part is string => Boolean(part?.trim()));

  return parts.join(' ').trim();
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Trims whitespace and case for a safe, non-fuzzy reference comparison. Two
 * references only count as the same if they are identical once whitespace and
 * case differences are removed — no substring/partial matching, so a photo
 * never gets attached to the wrong variant (e.g. "116610LN" vs "116610LV"). */
export function normalizeReferenceValue(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, '');
}

function brandsMatch(a: string, b: string): boolean {
  return normalize(a) === normalize(b);
}

/**
 * "Catalog Matches" must only ever show the *genuinely same* watch, never a
 * visually- or textually-similar one. Priority order, per product spec:
 *   1. Exact normalized reference-number match (brand must also agree).
 *   2. Exact brand + model match, and ONLY when no reference is available at
 *      all to check — a reference, when present, is authoritative and a
 *      brand+model-only match is not attempted alongside it.
 * AI confidence/similarity never promotes a result to "exact" on its own —
 * that tier was deliberately removed: an AI similarity suggestion belongs in
 * "possible matches" (see suggestPossibleCatalogMatches), never here.
 */
export function isExactCatalogMatch(watch: Watch, attributes: WatchIdentificationAttributes): boolean {
  const attrBrand = attributes.brand?.trim();
  const attrModel = attributes.model?.trim();
  const attrRef = attributes.reference?.trim();
  if (!attrBrand) return false;

  if (attrRef) {
    return (
      brandsMatch(watch.brand, attrBrand) &&
      normalizeReferenceValue(watch.reference) === normalizeReferenceValue(attrRef)
    );
  }

  // No reference to check at all — fall back to an exact brand + model match.
  if (!attrModel) return false;
  return brandsMatch(watch.brand, attrBrand) && normalize(watch.model) === normalize(attrModel);
}

async function loadExactCandidateWatches(
  attributes: WatchIdentificationAttributes,
): Promise<Watch[]> {
  if (!attributes.brand?.trim()) return [];

  const seen = new Set<string>();
  const results: Watch[] = [];
  function add(watches: Watch[]) {
    for (const watch of watches) {
      if (seen.has(watch.id)) continue;
      seen.add(watch.id);
      results.push(watch);
    }
  }

  // Fetch by reference too, not just brand — a brand-scoped fetch alone would
  // never see a catalog row whose brand text happens to be cased differently.
  if (attributes.reference?.trim()) {
    add(await fetchWatchesByReferenceCI(attributes.reference.trim()));
  }
  add(await fetchWatchesByBrandCI(attributes.brand.trim()));

  return results;
}

/** Returns only exact-identity matches — see isExactCatalogMatch. Never a "similar" watch. */
export async function matchWatchesFromAttributes(
  attributes: WatchIdentificationAttributes,
): Promise<Watch[]> {
  const candidates = await loadExactCandidateWatches(attributes);
  if (candidates.length === 0) return [];
  return candidates.filter((watch) => isExactCatalogMatch(watch, attributes));
}

function scorePossibleMatch(watch: Watch, attributes: WatchIdentificationAttributes): number {
  let score = 0;

  if (attributes.brand?.trim()) {
    const brand = normalize(attributes.brand);
    const watchBrand = normalize(watch.brand);
    if (watchBrand === brand) score += 40;
    else if (watchBrand.includes(brand) || brand.includes(watchBrand)) score += 20;
  }

  if (attributes.model?.trim()) {
    const model = normalize(attributes.model);
    const watchModel = normalize(watch.model);
    if (watchModel === model) score += 30;
    else if (watchModel.includes(model) || model.includes(watchModel)) score += 15;
  }

  if (attributes.reference?.trim()) {
    const ref = normalize(attributes.reference);
    const watchRef = normalize(watch.reference);
    if (watchRef.includes(ref) || ref.includes(watchRef)) score += 15;
  }

  if (attributes.collection?.trim()) {
    const collection = normalize(attributes.collection);
    const watchCollection = normalize(watch.collection ?? '');
    const watchModel = normalize(watch.model);
    if (watchCollection && (watchCollection === collection || watchCollection.includes(collection))) {
      score += 15;
    } else if (watchModel.includes(collection)) {
      score += 8;
    }
  }

  return score;
}

/**
 * Loose, same-brand-first suggestions for the "Possible matches" section —
 * visually or nominally similar watches that are deliberately NOT treated as
 * an exact Catalog Match. These always require the user to explicitly tap one
 * before it's used for anything; nothing here is auto-applied.
 */
export async function suggestPossibleCatalogMatches(
  attributes: WatchIdentificationAttributes,
  exclude: Watch[] = [],
): Promise<Watch[]> {
  if (!attributes.brand?.trim()) return [];
  const excludeIds = new Set(exclude.map((w) => w.id));

  let candidates = await fetchWatchesByBrand(attributes.brand.trim());
  if (candidates.length === 0) {
    candidates = await fetchWatchesByBrandCI(attributes.brand.trim());
  }
  if (candidates.length < 5) {
    const all = await fetchAllWatches();
    const seen = new Set(candidates.map((w) => w.id));
    for (const watch of all) {
      if (!seen.has(watch.id)) {
        seen.add(watch.id);
        candidates.push(watch);
      }
    }
  }

  return candidates
    .filter((watch) => !excludeIds.has(watch.id))
    .map((watch) => ({ watch, score: scorePossibleMatch(watch, attributes) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map(({ watch }) => watch);
}
