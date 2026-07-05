import { httpsCallable } from 'firebase/functions';
import { functions, isFirebaseConfigured } from '@/lib/firebase';
import { Watch } from '@/types';

type SearchWatchesRequest = {
  query: string;
  brand?: string;
};

type SearchWatchesResponse = {
  watches: Watch[];
};

export async function searchWatchesRemote(
  query: string,
  brand?: string | null,
): Promise<Watch[]> {
  if (!isFirebaseConfigured || !functions) return [];

  const callable = httpsCallable<SearchWatchesRequest, SearchWatchesResponse>(
    functions,
    'searchWatches',
  );

  const { data } = await callable({
    query: query.trim(),
    brand: brand ?? undefined,
  });

  return data.watches ?? [];
}
