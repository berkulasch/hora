import { auth } from '@/lib/firebase';

/** Ensures Auth has restored and Firestore requests carry a valid ID token. */
export async function waitForFirestoreAuth(): Promise<void> {
  if (!auth) return;
  await auth.authStateReady();
  const user = auth.currentUser;
  if (user) await user.getIdToken();
}
