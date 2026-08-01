import { WatchPhoto } from '@/types';

/**
 * The single cover-image resolution rule shared by Watch Detail's hero and
 * every My Collection card, so the two can never disagree about which photo
 * represents a watch in the signed-in user's collection:
 *
 *   1. A Community Photo the owner explicitly selected as their cover.
 *   2. Their own private collection-item cover photo (or its first photo).
 *   3. The catalog/stock photo (watch_catalog's legacy single-photo field).
 *   4. null — callers render their own placeholder.
 */
export function resolveWatchCoverUri(params: {
  communityPhotoUrl: string | null;
  userPhotos?: WatchPhoto[];
  coverPhotoId?: string;
  selectedCommunityPhotoUrl?: string | null;
}): string | null {
  const { communityPhotoUrl, userPhotos, coverPhotoId, selectedCommunityPhotoUrl } = params;

  if (selectedCommunityPhotoUrl) return selectedCommunityPhotoUrl;

  if (userPhotos && userPhotos.length > 0) {
    const cover = coverPhotoId ? userPhotos.find((p) => p.id === coverPhotoId) : undefined;
    return (cover ?? userPhotos[0]).uri;
  }

  return communityPhotoUrl;
}
