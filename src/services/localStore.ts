import AsyncStorage from '@react-native-async-storage/async-storage';
import { CollectionItem, UserCollection, WishlistItem } from '@/types';

const COLLECTION_KEY = 'local_collection';
const WISHLIST_KEY = 'local_wishlist';
const USER_COLLECTIONS_KEY = 'local_user_collections';

let collectionItems: CollectionItem[] = [];
let wishlistItems: WishlistItem[] = [];
let userCollectionItems: UserCollection[] = [];

let initPromise: Promise<void> | null = null;

function init(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const [col, wish, uc] = await Promise.all([
        AsyncStorage.getItem(COLLECTION_KEY),
        AsyncStorage.getItem(WISHLIST_KEY),
        AsyncStorage.getItem(USER_COLLECTIONS_KEY),
      ]);
      collectionItems = col ? (JSON.parse(col) as CollectionItem[]) : [];
      wishlistItems = wish ? (JSON.parse(wish) as WishlistItem[]) : [];
      userCollectionItems = uc ? (JSON.parse(uc) as UserCollection[]) : [];
    } catch {
      collectionItems = [];
      wishlistItems = [];
      userCollectionItems = [];
    }
    notify();
  })();
  return initPromise;
}

type Listener = () => void;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((l) => l());
}

export function subscribeLocalStore(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getLocalCollection(): CollectionItem[] {
  return collectionItems;
}

export function getLocalWishlist(): WishlistItem[] {
  return wishlistItems;
}

export function getLocalUserCollections(): UserCollection[] {
  return userCollectionItems;
}

export async function ensureLocalInitialized(): Promise<void> {
  await init();
}

export async function localAddToCollection(
  watchId: string,
  collectionId?: string | null,
): Promise<void> {
  await init();
  if (collectionItems.some((i) => i.watchId === watchId)) return;
  const item: CollectionItem = {
    id: `local_${Date.now()}`,
    watchId,
    addedAt: Date.now(),
    photos: [],
    collectionId: collectionId ?? undefined,
  };
  collectionItems = [...collectionItems, item];
  await AsyncStorage.setItem(COLLECTION_KEY, JSON.stringify(collectionItems));
  notify();
}

export async function localRemoveFromCollectionByWatchId(watchId: string): Promise<void> {
  await init();
  collectionItems = collectionItems.filter((i) => i.watchId !== watchId);
  await AsyncStorage.setItem(COLLECTION_KEY, JSON.stringify(collectionItems));
  notify();
}

export async function localAddToWishlist(watchId: string): Promise<void> {
  await init();
  if (wishlistItems.some((i) => i.watchId === watchId)) return;
  const item: WishlistItem = {
    id: `local_${Date.now()}`,
    watchId,
    addedAt: Date.now(),
  };
  wishlistItems = [...wishlistItems, item];
  await AsyncStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlistItems));
  notify();
}

export async function localRemoveFromWishlistByWatchId(watchId: string): Promise<void> {
  await init();
  wishlistItems = wishlistItems.filter((i) => i.watchId !== watchId);
  await AsyncStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlistItems));
  notify();
}

export type LocalUserCollectionInput = {
  name: string;
  description?: string;
  icon: string;
  color: string;
  coverPhotoUri?: string;
};

export async function localCreateUserCollection(
  input: LocalUserCollectionInput,
): Promise<UserCollection> {
  await init();
  const item: UserCollection = {
    id: `local_uc_${Date.now()}`,
    name: input.name,
    description: input.description,
    icon: input.icon,
    color: input.color,
    coverPhotoUri: input.coverPhotoUri,
    createdAt: Date.now(),
  };
  userCollectionItems = [...userCollectionItems, item];
  await AsyncStorage.setItem(USER_COLLECTIONS_KEY, JSON.stringify(userCollectionItems));
  notify();
  return item;
}

export async function localUpdateUserCollection(
  id: string,
  input: Partial<LocalUserCollectionInput>,
): Promise<void> {
  await init();
  userCollectionItems = userCollectionItems.map((c) =>
    c.id === id ? { ...c, ...input } : c,
  );
  await AsyncStorage.setItem(USER_COLLECTIONS_KEY, JSON.stringify(userCollectionItems));
  notify();
}

export async function localDeleteUserCollection(id: string): Promise<void> {
  await init();
  userCollectionItems = userCollectionItems.filter((c) => c.id !== id);
  await AsyncStorage.setItem(USER_COLLECTIONS_KEY, JSON.stringify(userCollectionItems));
  notify();
}

// Kick off load immediately so data is ready by the time components mount.
init();
