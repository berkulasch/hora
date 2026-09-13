import { extractWatchAttributesFromImage, isVisionAvailable } from '@/services/geminiVision';
import {
  buildSearchQuery,
  matchWatchesFromAttributes as matchLocalCatalog,
  suggestPossibleCatalogMatches,
} from '@/services/matchWatchCatalog';
import { WatchIdentificationResult } from '@/types';

export async function identifyWatchFromPhoto(
  imageBase64: string,
  mimeType = 'image/jpeg',
): Promise<WatchIdentificationResult> {
  if (!isVisionAvailable()) {
    throw new Error('Photo identification needs the Supabase backend configured (see supabase/README.md).');
  }

  const attributes = await extractWatchAttributesFromImage(imageBase64, mimeType);
  const searchQuery = buildSearchQuery(attributes);
  const matches = await matchLocalCatalog(attributes);
  // Suggestions are only useful when there's no confident exact match already —
  // never shown alongside/instead of a genuine Catalog Match.
  const possibleMatches =
    matches.length === 0 ? await suggestPossibleCatalogMatches(attributes, matches) : [];

  return { attributes, searchQuery, matches, possibleMatches };
}
