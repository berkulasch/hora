import { extractWatchAttributesFromImage, getGeminiApiKey } from '@/services/geminiVision';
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
  const geminiKey = getGeminiApiKey();

  if (!geminiKey) {
    throw new Error(
      'Add EXPO_PUBLIC_GEMINI_API_KEY to .env for photo identification (get a key at aistudio.google.com/apikey), then restart the dev server.',
    );
  }

  const attributes = await extractWatchAttributesFromImage(geminiKey, imageBase64, mimeType);
  const searchQuery = buildSearchQuery(attributes);
  const matches = await matchLocalCatalog(attributes);
  // Suggestions are only useful when there's no confident exact match already —
  // never shown alongside/instead of a genuine Catalog Match.
  const possibleMatches =
    matches.length === 0 ? await suggestPossibleCatalogMatches(attributes, matches) : [];

  return { attributes, searchQuery, matches, possibleMatches };
}
