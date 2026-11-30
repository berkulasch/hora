import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useKeyedResult } from '@/hooks/useKeyedResult';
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

const NO_COLLECTION: CollectionItem[] = [];
const NO_WISHLIST: WishlistItem[] = [];
const NO_USER_COLLECTIONS: UserCollection[] = [];
const noop = () => {};

export function UserCollectionsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();

  // Remote mode: results keyed by uid, so switching or signing out never
  // needs a synchronous reset — stale data is hidden during render.
  const remoteKey = isSupabaseConfigured ? (user?.uid ?? null) : null;
  const collection = useKeyedResult(remoteKey, NO_COLLECTION);
  const wishlist = useKeyedResult(remoteKey, NO_WISHLIST);
  const userCollections = useKeyedResult(remoteKey, NO_USER_COLLECTIONS);
  const setCollection = collection.set;
  const setWishlist = wishlist.set;
  const setUserCollections = userCollections.set;

  // Local preview mode (no backend configured).
  const [local, setLocal] = useState(() => ({
    collection: NO_COLLECTION,
    wishlist: NO_WISHLIST,
    userCollections: NO_USER_COLLECTIONS,
    loaded: false,
  }));

  useEffect(() => {
    if (isSupabaseConfigured) return;
    const syncLocal = () =>
      setLocal({
        collection: getLocalCollection(),
        wishlist: getLocalWishlist(),
        userCollections: getLocalUserCollections(),
        loaded: true,
      });
    const unsubscribe = subscribeLocalStore(syncLocal);
    queueMicrotask(syncLocal);
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!remoteKey) return;
    const uid = remoteKey;
    const unsubCollection = listenTable({
      table: 'collection_items',
      filter: `user_id=eq.${uid}`,
      fetch: () => fetchCollection(uid),
      onData: (items) => setCollection(uid, items),
      ownsDeleted: (old, items) => items.some((i) => i.id === old.id),
      fallback: [],
    });
    const unsubWishlist = listenTable({
      table: 'wishlist_items',
      filter: `user_id=eq.${uid}`,
      fetch: () => fetchWishlist(uid),
      onData: (items) => setWishlist(uid, items),
      ownsDeleted: (old, items) => items.some((i) => i.id === old.id),
      fallback: [],
    });
    const unsubUserCollections = listenUserCollections(
      uid,
      (items) => setUserCollections(uid, items),
      noop,
    );

    return () => {
      unsubCollection();
      unsubWishlist();
      unsubUserCollections();
    };
  }, [remoteKey, setCollection, setWishlist, setUserCollections]);

  const value = useMemo<UserCollectionsState>(
    () =>
      isSupabaseConfigured
        ? {
            collection: collection.data,
            wishlist: wishlist.data,
            userCollections: userCollections.data,
            collectionLoading: collection.loading,
            wishlistLoading: wishlist.loading,
            userCollectionsLoading: userCollections.loading,
          }
        : {
            collection: local.collection,
            wishlist: local.wishlist,
            userCollections: local.userCollections,
            collectionLoading: !local.loaded,
            wishlistLoading: !local.loaded,
            userCollectionsLoading: !local.loaded,
          },
    [
      collection.data,
      collection.loading,
      wishlist.data,
      wishlist.loading,
      userCollections.data,
      userCollections.loading,
      local,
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
