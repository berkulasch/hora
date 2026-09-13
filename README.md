# WristShelf

The social platform for watch collectors. Track. Collect. Share.

Built with [Expo](https://expo.dev) (React Native + TypeScript) and [Supabase](https://supabase.com) (Auth, Postgres, Storage). Ships to the App Store and Google Play via [EAS](https://expo.dev/eas).

## Stack

- App: Expo SDK 56, Expo Router, React Native 0.85
- Auth: Supabase Auth (email/password, Sign in with Apple on iOS)
- Data: Supabase Postgres with Row Level Security
- Storage: Supabase Storage (`watch-photos` bucket)
- Watch identification: Gemini Vision, called from the `identify-watch` Supabase edge function (the key never ships in the app)
- Build/Submit: EAS Build + EAS Submit

## Getting started

```bash
npm install
cp .env.example .env   # if present; otherwise create .env manually
# fill in EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (see supabase/README.md)
npm start
```

Open the project on an iOS simulator (`i`), Android emulator (`a`), or scan the QR code in the Expo Go app.

Apple Sign-In and auth session persistence require a native runtime, so for a full end-to-end test build a development client with EAS rather than relying on Expo Go.

## Releasing

See [`RELEASING.md`](./RELEASING.md) for the store checklist.

## Supabase setup

See [`supabase/README.md`](./supabase/README.md) for one-time project setup, schema migration, and env vars.

## Project structure

```
app/                   Expo Router screens
  (auth)/login,register
  (tabs)/explore,collection,wishlist,profile
  watch/[id]
src/
  components/          Shared UI (WatchCard, ValueHeader, PrimaryButton, ...)
  hooks/               useAuth, useWatches, useCollection, useWishlist
  services/            Supabase read/write helpers
  lib/supabase.ts      Supabase client initialization
  theme/               Colors, spacing, typography from the design mockup
  types/               Shared TypeScript types
supabase/
  schema.sql           Database schema, RLS policies, storage bucket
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
- Use separate Supabase projects for `dev` and `prod` to keep test users out of production data.

## Notes

- The watch catalog starts empty. Watches are added through the app's photo scan flow, or bulk-inserted into `watch_catalog` via the Supabase SQL editor.
- Roadmap phases 2–5 (social feed, reviews, advanced analytics, marketplace, AI scan) are intentionally out of scope for v1.
