import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { PortfolioSnapshot } from '@/types';

function snapshotsPath(uid: string) {
  if (!db) return null;
  return collection(db, 'users', uid, 'portfolioSnapshots');
}

export function todayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function recordPortfolioSnapshot(
  uid: string,
  value: number,
  watchCount: number,
): Promise<void> {
  if (!db) return;
  const date = todayDateStr();
  const ref = doc(db, 'users', uid, 'portfolioSnapshots', date);
  await setDoc(ref, { date, value, watchCount, recordedAt: Date.now() }, { merge: true });
}

export async function fetchPortfolioSnapshots(uid: string): Promise<PortfolioSnapshot[]> {
  const col = snapshotsPath(uid);
  if (!col) return [];
  const q = query(col, orderBy('date', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      date: data.date as string,
      value: data.value as number,
      watchCount: data.watchCount as number,
      recordedAt: data.recordedAt as number,
    };
  });
}
