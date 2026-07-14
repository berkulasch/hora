import { fetchAllWatches, fetchWatchesByBrand } from '@/services/watches';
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

function scoreWatch(watch: Watch, attributes: WatchIdentificationAttributes): number {
  let score = 0;

  if (attributes.reference?.trim()) {
    const ref = normalize(attributes.reference);
    const watchRef = normalize(watch.reference);
    if (watchRef === ref) score += 100;
    else if (watchRef.includes(ref) || ref.includes(watchRef)) score += 60;
  }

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

  if (attributes.collection?.trim()) {
    const collection = normalize(attributes.collection);
    const watchCollection = normalize(watch.collection ?? '');
    const watchModel = normalize(watch.model);
    if (watchCollection && (watchCollection === collection || watchCollection.includes(collection))) {
      score += 20;
    } else if (watchModel.includes(collection)) {
      score += 12;
    }
  }

  const query = buildSearchQuery(attributes);
  if (query.length >= 2) {
    const haystack = normalize(
      `${watch.brand} ${watch.collection ?? ''} ${watch.model} ${watch.reference}`,
    );
    const tokens = normalize(query).split(' ').filter(Boolean);
    const matchedTokens = tokens.filter((token) => haystack.includes(token)).length;
    score += matchedTokens * 4;
  }

  return score;
}

async function loadCandidateWatches(
  attributes: WatchIdentificationAttributes,
): Promise<Watch[]> {
  const seen = new Set<string>();
  const results: Watch[] = [];

  function add(watches: Watch[]) {
    for (const watch of watches) {
      if (seen.has(watch.id)) continue;
      seen.add(watch.id);
      results.push(watch);
    }
  }

  if (attributes.brand?.trim()) {
    add(await fetchWatchesByBrand(attributes.brand.trim()));
  }

  if (results.length < 8) {
    const all = await fetchAllWatches();
    add(all);
  }

  return results;
}

export async function matchWatchesFromAttributes(
  attributes: WatchIdentificationAttributes,
): Promise<Watch[]> {
  const candidates = await loadCandidateWatches(attributes);
  if (candidates.length === 0) return [];

  return candidates
    .map((watch) => ({ watch, score: scoreWatch(watch, attributes) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map(({ watch }) => watch);
}
