import { useUserCollectionsFromProvider } from '@/providers/UserCollectionsProvider';

export function useUserCollections() {
  return useUserCollectionsFromProvider();
}
