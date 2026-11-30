import { extractWatchAttributesFromImage, isVisionAvailable } from '@/services/watchVision';
import { buildSearchQuery, matchWatchesFromAttributes as matchLocalCatalog } from '@/services/matchWatchCatalog';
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

  return { attributes, searchQuery, matches };
}
