import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { loadDotEnv } from './env';

loadDotEnv();

const defaultCredentialsPath = resolve(process.cwd(), 'firebase-service-account.json');
const credentialsPath = resolve(
  process.cwd(),
  process.env.GOOGLE_APPLICATION_CREDENTIALS ?? defaultCredentialsPath,
);

export function initFirebaseAdmin() {
  if (getApps().length > 0) return;

  if (existsSync(credentialsPath)) {
    const serviceAccount = JSON.parse(readFileSync(credentialsPath, 'utf8'));
    initializeApp({ credential: cert(serviceAccount) });
    return;
  }

  try {
    initializeApp({ credential: applicationDefault() });
    return;
  } catch {
    // fall through
  }

  console.error(
    `Service account not found at ${credentialsPath}.\n\n` +
      '1. Firebase Console → Project settings → Service accounts → Generate new private key\n' +
      `2. Save as ${defaultCredentialsPath}\n` +
      '3. Or set GOOGLE_APPLICATION_CREDENTIALS in .env\n',
  );
  process.exit(1);
}
