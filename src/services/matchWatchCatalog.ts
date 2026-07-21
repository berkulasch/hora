import { fetchWatchesByBrandCI, fetchWatchesByReferenceCI } from '@/services/watches';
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

function normalizeReferenceValue(value: string): string {
  return value.toUpperCase().replace(/\s+/g, '');
}

/** Loosely related brand strings — same after normalizing, or one contains the
 * other (e.g. "Hamilton" vs "Hamilton Watch Co.", "Rolex" vs "Rolex SA"). Only
 * used for tier 1, where an exact reference match already does the heavy
 * lifting — this just stops harmless brand-text variance across two
 * identifications of the same physical watch from blocking the match. */
function brandRelated(a: string, b: string): boolean {
  const na = normalize(a);
  const nb = normalize(b);
  return na === nb || na.includes(nb) || nb.includes(na);
}

/**
 * "Catalog Matches" must only ever show the *same exact watch*, never a
 * visually-similar one (e.g. a Rolex Submariner surfaced for a GUESS watch
 * just because both have a "steel case" or "green dial"). A watch only
 * counts as an exact match when one of these holds, in priority order:
 *   1. Normalized reference number matches exactly (brand must also agree —
 *      two unrelated brands occasionally reuse a bare reference string).
 *   2. No usable reference from Gemini, but brand + model (+ collection/
 *      variant, when given) match exactly.
 *   3. A high-confidence Gemini result (>=0.85) that agrees with the catalog
 *      record on every core identity field it stated.
 * Generic visual similarity (dial color, bezel type, bracelet, case shape)
 * never contributes to a match on its own.
 */
export function isExactCatalogMatch(watch: Watch, attributes: WatchIdentificationAttributes): boolean {
  const attrBrand = attributes.brand?.trim();
  const attrModel = attributes.model?.trim();
  const attrRef = attributes.reference?.trim();
  if (!attrBrand) return false;

  // Tier 1 — exact reference match (strongest possible signal). Brand only
  // needs to be *related*, not textually identical: two identifications of the
  // literal same watch can spell the brand slightly differently
  // ("Hamilton" vs "Hamilton Watch Co."), and the reference match itself is
  // already strong enough evidence — this is what actually stops a duplicate
  // catalog row being created for the same reference.
  if (attrRef && brandRelated(watch.brand, attrBrand)) {
    if (normalizeReferenceValue(watch.reference) === normalizeReferenceValue(attrRef)) {
      return true;
    }
  }

  const brandMatches = normalize(watch.brand) === normalize(attrBrand);
  if (!brandMatches) return false;
  if (!attrModel) return false;
  const modelMatches = normalize(watch.model) === normalize(attrModel);

  // Tier 2 — no reference to go on; require exact brand + model (+ variant).
  if (!attrRef && modelMatches) {
    if (attributes.collection?.trim()) {
      return normalize(watch.collection ?? '') === normalize(attributes.collection.trim());
    }
    return true;
  }

  // Tier 3 — high-confidence Gemini agreement across every stated field.
  const confidence = attributes.confidence ?? 0;
  if (confidence >= 0.85 && modelMatches) {
    const refOk = !attrRef || normalizeReferenceValue(watch.reference) === normalizeReferenceValue(attrRef);
    const collectionOk =
      !attributes.collection?.trim() ||
      normalize(watch.collection ?? '') === normalize(attributes.collection.trim());
    if (refOk && collectionOk) return true;
  }

  return false;
}

async function loadCandidateWatches(
  attributes: WatchIdentificationAttributes,
): Promise<Watch[]> {
  // Every tier above requires the brand to agree (or at least relate), so
  // there is never a valid exact match without a brand hint at all — no need
  // to fall back to the whole catalog.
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
  // never even see a catalog row whose brand text differs from this
  // identification's guess, no matter how well the reference matches.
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
  const candidates = await loadCandidateWatches(attributes);
  if (candidates.length === 0) return [];
  return candidates.filter((watch) => isExactCatalogMatch(watch, attributes));
}
