import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  DocumentData,
  onSnapshot,
  orderBy,
  query,
  QueryDocumentSnapshot,
} from 'firebase/firestore';
import { warnFirestoreRulesNotDeployed } from '@/lib/firestorePermissionHint';
import { auth, db } from '@/lib/firebase';
import { waitForFirestoreAuth } from '@/lib/waitForFirestoreAuth';

type Subcollection = 'collection' | 'wishlist';

export function listenUserSubcollection<T>(
  uid: string,
  subcollection: Subcollection,
  mapDoc: (doc: QueryDocumentSnapshot<DocumentData>) => T,
  handlers: {
    onData: (items: T[]) => void;
    onLoading: (loading: boolean) => void;
  },
): () => void {
  const firestore = db!;
  let unsubscribeSnapshot: (() => void) | undefined;
  let cancelled = false;

  const startSnapshot = async (ownerUid: string) => {
    unsubscribeSnapshot?.();
    await waitForFirestoreAuth();
    if (cancelled) return;

    const current = auth!.currentUser;
    if (!current || current.uid !== ownerUid) {
      handlers.onData([]);
      handlers.onLoading(false);
      return;
    }

    const q = query(
      collection(firestore, 'users', ownerUid, subcollection),
      orderBy('addedAt', 'desc'),
    );
    unsubscribeSnapshot = onSnapshot(
      q,
      (snap) => {
        if (cancelled) return;
        handlers.onData(snap.docs.map(mapDoc));
        handlers.onLoading(false);
      },
      (err) => {
        if (cancelled) return;
        if (err.code === 'permission-denied') {
          warnFirestoreRulesNotDeployed();
          handlers.onData([]);
          handlers.onLoading(false);
          return;
        }
        console.warn(`[wristshelf] ${subcollection} listener:`, err.message);
        handlers.onData([]);
        handlers.onLoading(false);
      },
    );
  };

  let unsubscribeAuth: (() => void) | undefined;

  void auth!.authStateReady().then(() => {
    if (cancelled) return;
    unsubscribeAuth = onAuthStateChanged(auth!, (user) => {
      if (cancelled) return;
      unsubscribeSnapshot?.();
      unsubscribeSnapshot = undefined;

      if (!user || user.uid !== uid) {
        handlers.onData([]);
        handlers.onLoading(false);
        return;
      }

      handlers.onLoading(true);
      void startSnapshot(user.uid);
    });
  });

  return () => {
    cancelled = true;
    unsubscribeAuth?.();
    unsubscribeSnapshot?.();
  };
}
