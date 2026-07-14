import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

const WINDOW_MS = 60_000;
const DEFAULT_MAX_REQUESTS = 30;

/** Per-UID sliding-window rate limit backed by Firestore (Cloud Functions only). */
export async function assertRateLimit(
  uid: string,
  action: string,
  maxRequests = DEFAULT_MAX_REQUESTS,
): Promise<void> {
  const db = getFirestore();
  const ref = db.doc(`rateLimits/${action}_${uid}`);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();

    if (!snap.exists) {
      tx.set(ref, { count: 1, windowStart: now });
      return;
    }

    const data = snap.data()!;
    const windowStart = data.windowStart as number;
    const count = data.count as number;

    if (now - windowStart > WINDOW_MS) {
      tx.set(ref, { count: 1, windowStart: now });
      return;
    }

    if (count >= maxRequests) {
      throw new HttpsError('resource-exhausted', 'Too many requests. Try again shortly.');
    }

    tx.update(ref, { count: count + 1 });
  });
}
