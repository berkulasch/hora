import AsyncStorage from '@react-native-async-storage/async-storage';
import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth, initializeAuth } from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';
import { Functions, getFunctions } from 'firebase/functions';
import { FirebaseStorage, getStorage } from 'firebase/storage';
import { Platform } from 'react-native';

// `getReactNativePersistence` is only exported by the React Native build of
// `@firebase/auth`. Metro picks it up automatically via the `react-native`
// package condition, but the top-level `firebase/auth` type entry shadows
// the platform-specific types, so we suppress the type error here.
// @ts-expect-error platform-specific export missing from umbrella types
import { getReactNativePersistence } from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey?.trim() && firebaseConfig.projectId?.trim(),
);

export const FIREBASE_SETUP_MESSAGE =
  'Firebase is not configured. Copy .env.example to .env, add your EXPO_PUBLIC_FIREBASE_* values, and restart the dev server.';

let firebaseApp: FirebaseApp | undefined;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let functionsInstance: Functions | null = null;
let storageInstance: FirebaseStorage | null = null;

if (isFirebaseConfigured) {
  firebaseApp = getApps()[0] ?? initializeApp(firebaseConfig as Record<string, string>);

  try {
    authInstance =
      Platform.OS === 'web'
        ? getAuth(firebaseApp)
        : initializeAuth(firebaseApp, {
            persistence: getReactNativePersistence(AsyncStorage),
          });
  } catch {
    authInstance = getAuth(firebaseApp);
  }

  dbInstance = getFirestore(firebaseApp);
  functionsInstance = getFunctions(firebaseApp, 'us-central1');
  storageInstance = getStorage(firebaseApp);
} else {
  console.warn(`[wristshelf] ${FIREBASE_SETUP_MESSAGE} Running in local preview mode.`);
}

export { firebaseApp };

// Exports are typed non-null for ergonomic call-sites. The auth gate in
// `app/_layout.tsx` prevents app code from running unauthenticated, and a
// missing config falls through to the runtime warning above before any of
// these are touched in a real session.
export const auth = authInstance as Auth;
export const db = dbInstance as Firestore;
export const functions = functionsInstance as Functions;
export const storage = storageInstance as FirebaseStorage;
