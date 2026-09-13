# Releasing WristShelf

Everything in the repo is release-ready; the steps below are the parts that live
outside it. Do them roughly in order — the account steps have waiting time.

## 1. Accounts
- [ ] Apple Developer Program (developer.apple.com, $99/yr; approval 1-2 days)
- [ ] Google Play Console (play.google.com/console, $25 once; identity check can take days)
- [ ] Expo account: `npm i -g eas-cli && eas login`

## 2. One-time project wiring
- [ ] `eas init` — writes `owner` and `extra.eas.projectId` into `app.json`
- [ ] `eas env:create --scope project --name EXPO_PUBLIC_SUPABASE_URL --value <url> --visibility plaintext`
      and the same for `EXPO_PUBLIC_SUPABASE_ANON_KEY` (EAS Build does not read `.env`)
- [ ] `eas credentials` — let EAS manage the iOS distribution cert and Android keystore
- [ ] Android push: create a Firebase project, download `google-services.json` into the repo root
      (gitignored) and add `"googleServicesFile": "./google-services.json"` under `expo.android`
      in `app.json`; upload the FCM key with `eas credentials` → Android → Push Notifications
- [ ] Supabase: apply `supabase/rooms_migration.sql`, deploy the three edge functions
      (`supabase/README.md`), re-enable **Confirm email**, configure the **Apple** auth provider
      (Services ID + `.p8` key + Team ID from the Apple developer portal)

## 3. Legal & listing content
- [ ] Privacy policy at a public URL. Must cover: email + display name, photos you upload,
      photos being sent to Google Gemini for identification, Supabase (EU/US region) as host,
      push tokens, in-app account deletion. Put the URL in `app.json` → `extra.privacyPolicyUrl`.
- [ ] Terms of use URL → `extra.termsUrl` (optional but recommended)
- [ ] A monitored support email (App Store Connect requires one)
- [ ] Replace the placeholder "W" icon in `assets/` with final artwork if you have it
      (`icon.png` 1024×1024 no alpha; `adaptive-icon.png` glyph on transparent; `splash.png`)

## 4. Build & test
```
eas build --profile production --platform all
```
- [ ] iOS: `eas submit -p ios` → TestFlight → install → test: Sign in with Apple, Add by photo,
      push notification arrives, Delete account removes the user (check `auth.users` in Supabase)
- [ ] Android: `eas submit -p android` → Internal testing → same tests.
      New personal Play accounts must run a **closed test with 12 testers for 14 days** before
      production is unlocked — start this as early as possible.

## 5. Store listings
- [ ] App Store Connect: name, subtitle, description, keywords, category (Lifestyle),
      age rating, support URL, privacy policy URL, **App Privacy** questionnaire
      (Contact info: email; User content: photos, other; Identifiers: user ID — all "linked to you")
- [ ] Screenshots: 6.9"/6.7" and 6.5" iPhone (iPad not required; tablet support is off)
- [ ] Play Console: listing, **Data safety** form (same data as above), content rating,
      feature graphic 1024×500, phone screenshots
- [ ] Submit for review (Apple 1-3 days, Google 1-7 days for a first release)

## 6. Each later release
```
eas build --profile production --platform all && eas submit --platform all
```
Version bumps: `expo.version` in `app.json` by hand; build numbers auto-increment on EAS.
