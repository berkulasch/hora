/**
 * Seed script — writes watches from watches.json into Firestore watchCatalog.
 *
 * SETUP (one-time)
 * ──────────────────────────────────────────────────────────────────────────
 * You need Firebase Admin credentials. Choose one:
 *
 * Option A — Service account file (recommended for local use)
 *   1. Firebase Console → Project Settings → Service accounts
 *   2. Click "Generate new private key" and download the JSON
 *   3. Save it as  firebase-service-account.json  in the project root
 *   4. Make sure it's listed in .gitignore (it already is)
 *
 * Option B — Google Application Default Credentials
 *   1. Install the Google Cloud CLI: https://cloud.google.com/sdk/docs/install
 *   2. Run:  gcloud auth application-default login
 *   3. No file needed — the SDK picks up the credentials automatically
 *
 * USAGE
 * ──────────────────────────────────────────────────────────────────────────
 *   npm run seed               — write all watches in watches.json
 *   npm run seed -- --dry-run  — preview what would be written (no Firestore writes)
 *
 * BEHAVIOUR
 * ──────────────────────────────────────────────────────────────────────────
 *   New watch   → document is created with all fields including community defaults
 *   Existing    → only brand/model/specs/price fields are updated;
 *                 community counters (collectorsCount, ratingAverage, …) are preserved
 */

import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { initFirebaseAdmin } from '../lib/admin';

initFirebaseAdmin();

const db = getFirestore();
const DRY_RUN = process.argv.includes('--dry-run');

type SeedWatch = {
  slug: string;
  brand: string;
  collection?: string;
  model: string;
  reference: string;
  nickname?: string | null;
  description?: string;
  category?: string;
  categories?: string[];
  releaseYear?: number;
  discontinued?: boolean;
  price?: {
    msrp?: number | null;
    currency?: string;
    marketPriceUsd?: number;
  };
  specifications?: {
    movementType?: string;
    caliber?: string | null;
    caseMaterial?: string;
    bezelMaterial?: string;
    crystal?: string;
    dialColor?: string;
    bracelet?: string;
    clasp?: string;
    diameter?: number;
    lugToLug?: number;
    thickness?: number;
    lugWidth?: number;
    waterResistance?: number;
    powerReserve?: number;
    jewels?: number;
    frequency?: string;
    weight?: string;
  };
  community?: {
    communityPhotoUrl?: string | null;
    collectorsCount?: number;
    wishlistCount?: number;
    reviewCount?: number;
    ratingAverage?: number | null;
    ratingDistribution?: Record<string, number>;
    photoCount?: number;
  };
};

async function main() {
  const seedPath = resolve(__dirname, 'watches.json');
  const watches: SeedWatch[] = JSON.parse(readFileSync(seedPath, 'utf8'));

  if (watches.length === 0) {
    console.log('watches.json is empty — add watch entries and re-run.');
    return;
  }

  console.log(
    `\nwatches.json: ${watches.length} watch(es)${DRY_RUN ? '  [DRY RUN — no Firestore writes]' : ''}\n`,
  );

  const now = new Date();
  let created = 0;
  let updated = 0;
  let failed = 0;

  for (const watch of watches) {
    const { slug, price, specifications, community, nickname, description, ...rest } = watch;

    const coreData: Record<string, unknown> = {
      slug,
      ...rest,
      discontinued: rest.discontinued ?? false,
      price: {
        msrp: price?.msrp ?? null,
        currency: price?.currency ?? 'USD',
        marketPriceUsd: price?.marketPriceUsd ?? 0,
      },
      specifications: specifications ?? {},
      updatedAt: now,
    };

    // Only include optional string fields when they have a real value
    if (nickname != null) coreData.nickname = nickname;
    if (description != null) coreData.description = description;

    const communityDefaults = {
      communityPhotoUrl: null,
      collectorsCount: 0,
      wishlistCount: 0,
      reviewCount: 0,
      ratingAverage: null,
      ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      photoCount: 0,
    };
    const communityData = community != null ? { ...communityDefaults, ...community } : communityDefaults;

    if (DRY_RUN) {
      console.log(`  [dry-run]  /watchCatalog/${slug}`);
      console.log('             ', JSON.stringify(coreData).slice(0, 120) + ' …');
      created++;
      continue;
    }

    const ref = db.collection('watchCatalog').doc(slug);

    try {
      const snap = await ref.get();

      if (snap.exists) {
        // Update existing: overwrite core fields, preserve community counters
        await ref.update(coreData);
        console.log(`  ~  updated   /watchCatalog/${slug}`);
        updated++;
      } else {
        // Create new: full document with community data (from JSON or defaults)
        await ref.set({
          ...coreData,
          community: communityData,
          createdAt: now,
        });
        console.log(`  +  created   /watchCatalog/${slug}`);
        created++;
      }
    } catch (err) {
      console.error(`  ✗  failed    /watchCatalog/${slug}:`, err instanceof Error ? err.message : err);
      failed++;
    }
  }

  const summary = DRY_RUN
    ? `\nDry-run complete. ${created} watch(es) would be written.`
    : `\nDone. created=${created}  updated=${updated}  failed=${failed}`;
  console.log(summary);

  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('\nSeed failed:', err instanceof Error ? err.message : err);
  console.error('\nIf the error mentions credentials or authentication:');
  console.error('  → Save your Firebase service account key as firebase-service-account.json');
  console.error('    (Firebase Console → Project Settings → Service accounts → Generate new private key)');
  console.error('  → Or run: gcloud auth application-default login');
  process.exit(1);
});
