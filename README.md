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

