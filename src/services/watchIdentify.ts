import {
  extractWatchAttributesFromImage,
  getGeminiApiKey,
  refineWatchAttributesByReference,
  ReferenceVerificationStatus,
} from '@/services/geminiVision';
import {
  buildSearchQuery,
  matchWatchesFromAttributes as matchLocalCatalog,
} from '@/services/matchWatchCatalog';
import { WatchIdentificationAttributes, WatchIdentificationResult } from '@/types';

const NO_GEMINI_KEY_MESSAGE =
  'Add EXPO_PUBLIC_GEMINI_API_KEY to .env for photo identification (get a key at aistudio.google.com/apikey), then restart the dev server.';

export async function identifyWatchFromPhoto(
  imageBase64: string,
  mimeType = 'image/jpeg',
): Promise<WatchIdentificationResult> {
  const geminiKey = getGeminiApiKey();

  if (!geminiKey) {
    throw new Error(NO_GEMINI_KEY_MESSAGE);
  }

  const attributes = await extractWatchAttributesFromImage(geminiKey, imageBase64, mimeType);
  const searchQuery = buildSearchQuery(attributes);
  const matches = await matchLocalCatalog(attributes);

  return { attributes, searchQuery, matches };
}

export type ReferenceRefinementResult = WatchIdentificationResult & {
  status: ReferenceVerificationStatus;
};

/**
 * Re-checks the first identification against a reference number the owner
 * typed in, letting Gemini correct the structured attributes with that
 * reference taking priority over the original visual guess.
 */
export async function refineWatchIdentificationByReference(
  imageBase64: string,
  mimeType: string,
  referenceNumber: string,
  previousAttributes: WatchIdentificationAttributes,
): Promise<ReferenceRefinementResult> {
  const geminiKey = getGeminiApiKey();
  if (!geminiKey) {
    throw new Error(NO_GEMINI_KEY_MESSAGE);
  }

  const { attributes, status } = await refineWatchAttributesByReference(
    geminiKey,
    imageBase64,
    mimeType,
    referenceNumber,
    previousAttributes,
  );

  if (status === 'unverifiable') {
    return {
      attributes: previousAttributes,
      searchQuery: buildSearchQuery(previousAttributes),
      matches: [],
      status,
    };
  }

  const searchQuery = buildSearchQuery(attributes);
  const matches = await matchLocalCatalog(attributes);
  return { attributes, searchQuery, matches, status };
}
