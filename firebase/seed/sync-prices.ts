import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { initFirebaseAdmin } from '../lib/admin';
import { requireEnv } from '../lib/env';
import { sleep, TheWatchApiClient, WatchApiError } from '../thewatchapi/client';
initFirebaseAdmin();

const db = getFirestore();
const api = new TheWatchApiClient(requireEnv('THEWATCHAPI_API_TOKEN'));

type PriceEntry = { slug: string; brand?: string; reference: string; price?: { marketPriceUsd?: number } };

/** Ms between price API calls (free tier: 25 req/day). */
const DELAY_MS = Number(process.env.SYNC_PRICE_DELAY_MS ?? 1500);
const UPDATE_JSON = process.argv.includes('--write-json');

async function main() {
  const seedPath = resolve(__dirname, 'watches.json');
  const watches: PriceEntry[] = JSON.parse(readFileSync(seedPath, 'utf8'));
  console.log(`Syncing market prices for ${watches.length} watches...`);

  let updated = 0;
  let skipped = 0;
  let failed = 0;

  for (const watch of watches) {
    try {
      const price = await api.getLatestReferencePriceUsd(watch.reference);
      await sleep(DELAY_MS);

      if (price == null || !Number.isFinite(price)) {
        console.warn(`  no price: ${watch.brand} ${watch.reference}`);
        skipped++;
        continue;
      }

      const rounded = Math.round(price);
      if (!watch.price) watch.price = {};
      watch.price.marketPriceUsd = rounded;

      await db.collection('watchCatalog').doc(watch.slug).update({
        'price.marketPriceUsd': rounded,
        updatedAt: new Date(),
      });

      console.log(`  ${watch.reference}: ${rounded.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}`);
      updated++;
    } catch (err) {
      failed++;
      if (err instanceof WatchApiError && err.code === 'usage_limit_reached') {
        console.error('\nAPI usage limit reached. Try again tomorrow or upgrade your plan.');
        break;
      }
      console.warn(`  failed ${watch.reference}:`, err instanceof Error ? err.message : err);
    }
  }

  if (UPDATE_JSON && updated > 0) {
    writeFileSync(seedPath, `${JSON.stringify(watches, null, 2)}\n`);
    console.log(`Updated ${seedPath}`);
  }

  console.log(`\nDone. updated=${updated} skipped=${skipped} failed=${failed}`);
}

main().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});
