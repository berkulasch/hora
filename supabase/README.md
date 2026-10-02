# Supabase setup

The app's entire backend (auth, database, photo storage) runs on Supabase.

## One-time setup

1. **Create the project**: go to [supabase.com](https://supabase.com) → New project (free tier is fine). Pick any name, e.g. `wristshelf`.

2. **Run the schema**: Dashboard → **SQL Editor** → New query → paste the full contents of [`schema.sql`](./schema.sql) → **Run**. This creates every table, all Row Level Security policies, the counter triggers, the signup trigger, and the `watch-photos` storage bucket with its policies.

   Then run [`security_hardening.sql`](./security_hardening.sql) (after any other migrations). First edit `watch_photo_prefix()` in it to your project URL. It adds column-level grants, unique usernames, server-stamped post authors, image-URL checks, bucket size/type limits, and the `identify-watch` rate-limit table.

3. **Auth settings**: Dashboard → **Authentication → Sign In / Up**:
   - Email provider is enabled by default.
   - **Password policy** (Authentication → Policies / Passwords): set minimum length to **8**, require letters + digits, and enable **leaked password protection**. The app's 8-character check is UX only — this is the real enforcement.
   - For local development you can disable **"Confirm email"** so new accounts sign in immediately. **Turn it back on before release.**
   - Apple sign-in (used on iOS) needs the **Apple** provider configured with your Apple credentials; until then, use email/password.

4. **Env vars**: Dashboard → **Project Settings → API**, then fill in `.env`:

   ```
   EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon public key>
   ```

5. Restart the dev server (`npx expo start`).

## Edge functions (required for production)

Three functions live in `supabase/functions/`. Deploy them once after linking the project
(`supabase link --project-ref <project-ref>`):

| Function | Purpose | Secrets |
|---|---|---|
| `identify-watch` | Proxies watch-photo identification to Gemini so the API key stays server-side | `GEMINI_API_KEY` (from aistudio.google.com/apikey) |
| `delete-account` | In-app account deletion (App Store requirement); clears the user's photos and auth row | none |
| `push-notify` | Sends Expo push notifications on new `notifications` rows (see below) | `PUSH_WEBHOOK_SECRET` |

```
supabase secrets set GEMINI_API_KEY=<key> PUSH_WEBHOOK_SECRET=<random string>
supabase functions deploy identify-watch
supabase functions deploy delete-account
supabase functions deploy push-notify --no-verify-jwt
```

Without `identify-watch`, "Add by photo" fails with a vision-service error; everything else works.

## Push notifications (optional, one-time)

In-app notifications work with the schema alone. Device pushes need the
`push-notify` edge function plus a database webhook that calls it on every
new `notifications` row:

1. Deploy `push-notify` and set `PUSH_WEBHOOK_SECRET` (see Edge functions above).
2. Dashboard → **Database → Webhooks → Create a new hook**:
   - Table `notifications`, event **Insert**
   - Type **HTTP Request**, method POST, URL `https://<project-ref>.supabase.co/functions/v1/push-notify`
   - HTTP header `x-webhook-secret: <the same random string>`
3. Add an EAS project id to `app.json` (`eas init`) — the Expo push service needs it.
4. Run the app in a **development build** on a physical device (`eas build --profile development`).
   Expo Go can't receive remote pushes. On first sign-in the app asks for permission and stores
   the device token in `push_tokens`; sign-out removes it.

Applying to an existing project: run `rooms_migration.sql` instead of the full schema.

## Notes

- Photo uploads are written to the public `watch-photos` bucket under `users/{uid}/…`; storage RLS only lets a signed-in user write inside their own folder.
- Likes/comments/members/followers counters are maintained by Postgres triggers — clients never write counters directly.
- The watch catalog starts empty. Watches get added through the app's "scan photo → add new watch to catalog" flow, or you can bulk-insert rows into `watch_catalog` via the SQL editor.
