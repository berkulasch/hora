import { extractWatchAttributesFromImage, isVisionAvailable } from '@/services/geminiVision';
import {
  buildSearchQuery,
  matchWatchesFromAttributes as matchLocalCatalog,
  suggestPossibleCatalogMatches,
} from '@/services/matchWatchCatalog';
import { WatchIdentificationAttributes, WatchIdentificationResult } from '@/types';

/** Below this the model is "mostly guessing" (see the confidence rules in
 *  WATCH_IDENTIFY_PROMPT), which isn't good enough to add to a shelf. */
const MIN_CONFIDENCE = 0.4;

/**
 * Only photos of a watch the model actually recognised may be added. Throwing
 * here lands the add screen in its error state, which offers no add or
 * "correct details" actions — just retake / choose another photo.
 */
function assertRecognisedWatch(attributes: WatchIdentificationAttributes): void {
  if (attributes.isWatch === false) {
    throw new Error("This photo doesn't show a watch. Upload a clear photo of your wristwatch.");
  }
  if (
    !attributes.brand?.trim() ||
    !attributes.model?.trim() ||
    (attributes.confidence ?? 0) < MIN_CONFIDENCE
  ) {
    throw new Error(
      "We couldn't recognise this watch, so it can't be added. Try a clearer photo with the dial and brand visible.",
    );
  }
}

export async function identifyWatchFromPhoto(
  imageBase64: string,
  mimeType = 'image/jpeg',
): Promise<WatchIdentificationResult> {
  if (!isVisionAvailable()) {
    throw new Error('Photo identification needs the Supabase backend configured (see supabase/README.md).');
  }

  const attributes = await extractWatchAttributesFromImage(imageBase64, mimeType);
  assertRecognisedWatch(attributes);
  const searchQuery = buildSearchQuery(attributes);
  const matches = await matchLocalCatalog(attributes);
  // Suggestions are only useful when there's no confident exact match already —
  // never shown alongside/instead of a genuine Catalog Match.
  const possibleMatches =
    matches.length === 0 ? await suggestPossibleCatalogMatches(attributes, matches) : [];

  return { attributes, searchQuery, matches, possibleMatches };
}
