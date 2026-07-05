import { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { auth, isFirebaseConfigured } from '@/lib/firebase';
import { listenUserSubcollection } from '@/lib/userSubcollectionListener';
import {
  getLocalCollection,
  getLocalUserCollections,
  getLocalWishlist,
  subscribeLocalStore,
} from '@/services/localStore';
import { listenUserCollections } from '@/services/userCollections';
import {
  CollectionItem,
  UserCollection,
  WatchCondition,
  WatchPhoto,
  WarrantyStatus,
  WishlistItem,
  WishlistPriority,
} from '@/types';

type UserCollectionsState = {
  collection: CollectionItem[];
  wishlist: WishlistItem[];
  userCollections: UserCollection[];
  collectionLoading: boolean;
  wishlistLoading: boolean;
  userCollectionsLoading: boolean;
};

const UserCollectionsContext = createContext<UserCollectionsState | null>(null);

function mapCollectionDoc(d: QueryDocumentSnapshot<DocumentData>): CollectionItem {
  const data = d.data();
  const rawPhotos = Array.isArray(data.photos) ? data.photos : [];
  return {
    id: d.id,
    watchId: data.watchId as string,
    addedAt: data.addedAt?.toMillis?.() ?? Date.now(),
    collectionId: data.collectionId as string | undefined,

    photos: rawPhotos.map((p: Record<string, unknown>) => ({
      id: p.id as string,
      uri: p.uri as string,
      addedAt: p.addedAt as number,
    })) as WatchPhoto[],
    coverPhotoId: data.coverPhotoId as string | undefined,

    purchaseDate: data.purchaseDate as number | undefined,
    purchasePriceUsd: data.purchasePriceUsd as number | undefined,
    condition: data.condition as WatchCondition | undefined,
    warrantyStatus: data.warrantyStatus as WarrantyStatus | undefined,
    hasBoxAndPapers: data.hasBoxAndPapers as boolean | undefined,
    notes: data.notes as string | undefined,

    isPublic: data.isPublic as boolean | undefined,
    likesCount: data.likesCount as number | undefined,
  };
}

function mapWishlistDoc(d: QueryDocumentSnapshot<DocumentData>): WishlistItem {
  const data = d.data();
  return {
    id: d.id,
    watchId: data.watchId as string,
    addedAt: data.addedAt?.toMillis?.() ?? Date.now(),
    priority: data.priority as WishlistPriority | undefined,
    targetPriceUsd: data.targetPriceUsd as number | undefined,
    notes: data.notes as string | undefined,
    isPublic: data.isPublic as boolean | undefined,
    likesCount: data.likesCount as number | undefined,
  };
}

export function UserCollectionsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [collectionItems, setCollectionItems] = useState<CollectionItem[]>([]);
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [userCollectionItems, setUserCollectionItems] = useState<UserCollection[]>([]);
  const [collectionLoading, setCollectionLoading] = useState(true);
  const [wishlistLoading, setWishlistLoading] = useState(true);
  const [userCollectionsLoading, setUserCollectionsLoading] = useState(true);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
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

    const unsubCollection = listenUserSubcollection(uid, 'collection', mapCollectionDoc, {
      onData: setCollectionItems,
      onLoading: setCollectionLoading,
    });
    const unsubWishlist = listenUserSubcollection(uid, 'wishlist', mapWishlistDoc, {
      onData: setWishlistItems,
      onLoading: setWishlistLoading,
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
