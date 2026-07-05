import { useWishlistFromProvider } from '@/providers/UserCollectionsProvider';

export function useWishlist() {
  return useWishlistFromProvider();
}
