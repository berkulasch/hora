import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { isSupabaseConfigured } from '@/lib/supabase';
import { listenTable } from '@/lib/supabaseRealtime';
import { fetchCollection } from '@/services/collection';
import {
  getLocalCollection,
  getLocalUserCollections,
  getLocalWishlist,
  subscribeLocalStore,
} from '@/services/localStore';
import { listenUserCollections } from '@/services/userCollections';
import { fetchWishlist } from '@/services/wishlist';
import { CollectionItem, UserCollection, WishlistItem } from '@/types';

type UserCollectionsState = {
  collection: CollectionItem[];
  wishlist: WishlistItem[];
  userCollections: UserCollection[];
  collectionLoading: boolean;
  wishlistLoading: boolean;
  userCollectionsLoading: boolean;
};

const UserCollectionsContext = createContext<UserCollectionsState | null>(null);

export function UserCollectionsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [collectionItems, setCollectionItems] = useState<CollectionItem[]>([]);
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [userCollectionItems, setUserCollectionItems] = useState<UserCollection[]>([]);
  const [collectionLoading, setCollectionLoading] = useState(true);
  const [wishlistLoading, setWishlistLoading] = useState(true);
  const [userCollectionsLoading, setUserCollectionsLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      function syncLocal() {
        setCollectionItems(getLocalCollection());
        setWishlistItems(getLocalWishlist());
        setUserCollectionItems(getLocalUserCollections());
        setCollectionLoading(false);
        setWishlistLoading(false);
        setUserCollectionsLoading(false);
      }
      syncLocal();
      return subscribeLocalStore(syncLocal);
    }

    const uid = user?.uid;
    if (!uid) {
      setCollectionItems([]);
      setWishlistItems([]);
      setUserCollectionItems([]);
      setCollectionLoading(false);
      setWishlistLoading(false);
      setUserCollectionsLoading(false);
      return;
    }

    const unsubCollection = listenTable({
      table: 'collection_items',
      filter: `user_id=eq.${uid}`,
      fetch: () => fetchCollection(uid),
      onData: setCollectionItems,
      onLoading: setCollectionLoading,
      fallback: [],
    });
    const unsubWishlist = listenTable({
      table: 'wishlist_items',
      filter: `user_id=eq.${uid}`,
      fetch: () => fetchWishlist(uid),
      onData: setWishlistItems,
      onLoading: setWishlistLoading,
      fallback: [],
    });
    const unsubUserCollections = listenUserCollections(
      uid,
      setUserCollectionItems,
      setUserCollectionsLoading,
    );

    return () => {
      unsubCollection();
      unsubWishlist();
      unsubUserCollections();
    };
  }, [user?.uid]);

  const value = useMemo(
    () => ({
      collection: collectionItems,
      wishlist: wishlistItems,
      userCollections: userCollectionItems,
      collectionLoading,
      wishlistLoading,
      userCollectionsLoading,
    }),
    [
      collectionItems,
      wishlistItems,
      userCollectionItems,
      collectionLoading,
      wishlistLoading,
      userCollectionsLoading,
    ],
  );

  return (
    <UserCollectionsContext.Provider value={value}>{children}</UserCollectionsContext.Provider>
  );
}

function useUserCollectionsContext(): UserCollectionsState {
  const ctx = useContext(UserCollectionsContext);
  if (!ctx) {
    throw new Error('useCollection/useWishlist must be used within UserCollectionsProvider');
  }
  return ctx;
}

export function useCollectionFromProvider() {
  const { collection, collectionLoading } = useUserCollectionsContext();
  return { items: collection, loading: collectionLoading };
}

export function useWishlistFromProvider() {
  const { wishlist, wishlistLoading } = useUserCollectionsContext();
  return { items: wishlist, loading: wishlistLoading };
}

export function useUserCollectionsFromProvider() {
  const { userCollections, userCollectionsLoading } = useUserCollectionsContext();
  return { items: userCollections, loading: userCollectionsLoading };
}
