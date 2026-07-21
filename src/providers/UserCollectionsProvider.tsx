import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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
  /**
   * Force an immediate refetch of collection/wishlist membership from the DB.
   * Realtime (`listenTable`) also refetches on `postgres_changes`, but Postgres only
   * replicates the primary key on DELETE by default (no `user_id`), so a `user_id=eq.`
   * filtered DELETE subscription can silently never fire. Every mutation call-site must
   * call these explicitly rather than relying on realtime alone.
   */
  refreshCollection: () => Promise<void>;
  refreshWishlist: () => Promise<void>;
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

  const uidRef = useRef<string | undefined>(user?.uid);
  uidRef.current = user?.uid;

  const refreshCollection = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setCollectionItems(getLocalCollection());
      return;
    }
    const uid = uidRef.current;
    if (!uid) return;
    try {
      setCollectionItems(await fetchCollection(uid));
    } catch {
      // Keep whatever we had before — a transient refetch failure shouldn't blank the list.
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setWishlistItems(getLocalWishlist());
      return;
    }
    const uid = uidRef.current;
    if (!uid) return;
    try {
      setWishlistItems(await fetchWishlist(uid));
    } catch {
      // Keep whatever we had before — a transient refetch failure shouldn't blank the list.
    }
  }, []);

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
      refreshCollection,
      refreshWishlist,
    }),
    [
      collectionItems,
      wishlistItems,
      userCollectionItems,
      collectionLoading,
      wishlistLoading,
      userCollectionsLoading,
      refreshCollection,
      refreshWishlist,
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
  const { collection, collectionLoading, refreshCollection } = useUserCollectionsContext();
  return { items: collection, loading: collectionLoading, refresh: refreshCollection };
}

export function useWishlistFromProvider() {
  const { wishlist, wishlistLoading, refreshWishlist } = useUserCollectionsContext();
  return { items: wishlist, loading: wishlistLoading, refresh: refreshWishlist };
}

export function useUserCollectionsFromProvider() {
  const { userCollections, userCollectionsLoading } = useUserCollectionsContext();
  return { items: userCollections, loading: userCollectionsLoading };
}
