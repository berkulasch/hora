/**
 * Delete specific watch documents from Firestore watchCatalog.
 * Usage:  npm run seed:delete
 */

import { getFirestore } from 'firebase-admin/firestore';
import { initFirebaseAdmin } from '../lib/admin';

initFirebaseAdmin();
const db = getFirestore();

const SLUGS_TO_DELETE = [
  'omega-speedmaster-moonwatch-professional-31030425001002',
];

async function main() {
  console.log(`\nDeleting ${SLUGS_TO_DELETE.length} document(s) from /watchCatalog ...\n`);

  for (const slug of SLUGS_TO_DELETE) {
    const ref = db.collection('watchCatalog').doc(slug);
    const snap = await ref.get();
    if (snap.exists) {
      await ref.delete();
      console.log(`  ✓  deleted   /watchCatalog/${slug}`);
    } else {
      console.log(`  -  not found /watchCatalog/${slug}  (already removed)`);
    }
  }

  console.log('\nDone.');
}

main().catch((err) => {
  console.error('Delete failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
