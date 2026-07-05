import { useCollectionFromProvider } from '@/providers/UserCollectionsProvider';

export function useCollection() {
  return useCollectionFromProvider();
}
