# WristShelf

The social platform for watch collectors. Track. Collect. Share.

Built with [Expo](https://expo.dev) (React Native + TypeScript) and [Firebase](https://firebase.google.com) (Auth + Firestore). Ships to the App Store and Google Play via [EAS](https://expo.dev/eas).

## Stack

- App: Expo SDK 56, Expo Router, React Native 0.85
- Auth: Firebase Authentication (email/password, Sign in with Apple on iOS)
- Data: Cloud Firestore
- Build/Submit: EAS Build + EAS Submit

## Getting started

```bash
npm install
cp .env.example .env
# fill in the EXPO_PUBLIC_FIREBASE_* values from your Firebase project
npm start
```

Open the project on an iOS simulator (`i`), Android emulator (`a`), or scan the QR code in the Expo Go app.

Apple Sign-In and Firebase Auth persistence require a native runtime, so for a full end-to-end test build a development client with EAS rather than relying on Expo Go.

## Firebase setup

1. Create a project in the [Firebase Console](https://console.firebase.google.com).
2. Add a web app and copy the config into `.env`.
3. Enable Authentication providers: Email/Password and Apple.
4. Create a Firestore database in production mode.
5. Deploy security rules and indexes from this repo:

   ```bash
   npx -y firebase-tools@latest login
   npx -y firebase-tools@latest use --add <your-project-id>
   npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes,storage
   ```

6. Seed the watch catalog:

   - Generate a service account JSON in Project Settings → Service accounts and save it as `firebase-service-account.json` (already gitignored).
   - Run `npm run seed`.

## Project structure

```
app/                   Expo Router screens
  (auth)/login,register
  (tabs)/explore,collection,wishlist,profile
  watch/[id]
src/
  components/          Shared UI (WatchCard, ValueHeader, PrimaryButton, ...)
  hooks/               useAuth, useWatches, useCollection, useWishlist
  services/            Firestore read/write helpers
  lib/firebase.ts      Firebase initialization
  theme/               Colors, spacing, typography from the design mockup
  types/               Shared TypeScript types
firebase/
  firestore.rules
  firestore.indexes.json
  seed/                Catalog seed script + watches.json
mvp/                   Original design mockup
```

## Publishing

```bash
npm install -g eas-cli
eas login
eas init                                        # link to an EAS project
eas build --profile production --platform all
eas submit --profile production --platform all
```

Before submitting:

- Provide app icon (`assets/icon.png`, 1024x1024), splash image (`assets/splash.png`), Android adaptive icon, web favicon.
- Apple: an Apple Developer account, App Store Connect listing, privacy policy URL, screenshots, and an account-deletion path. Sign in with Apple is configured because Apple requires it when other social login is offered.
- Google: a Play Console account, Data Safety form, content rating, store listing assets.
- Use separate Firebase projects for `dev` and `prod` to keep test users out of production data.

## Notes

- The seed catalog in `firebase/seed/watches.json` covers the brands shown in the mockup. Update `marketPriceUsd` periodically with a scheduled script or admin tool.
- Roadmap phases 2–5 (social feed, reviews, advanced analytics, marketplace, AI scan) are intentionally out of scope for v1.
