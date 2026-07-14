# Supabase setup

The app's entire backend (auth, database, photo storage) runs on Supabase.

## One-time setup

1. **Create the project**: go to [supabase.com](https://supabase.com) → New project (free tier is fine). Pick any name, e.g. `wristshelf`.

2. **Run the schema**: Dashboard → **SQL Editor** → New query → paste the full contents of [`schema.sql`](./schema.sql) → **Run**. This creates every table, all Row Level Security policies, the counter triggers, the signup trigger, and the `watch-photos` storage bucket with its policies.

3. **Auth settings**: Dashboard → **Authentication → Sign In / Up**:
   - Email provider is enabled by default.
   - For the smoothest dev experience, disable **"Confirm email"** so new accounts can sign in immediately. (If you keep it on, users must click the confirmation link before signing in.)
   - Apple sign-in (used on iOS) needs the **Apple** provider configured with your Apple credentials; until then, use email/password.

4. **Env vars**: Dashboard → **Project Settings → API**, then fill in `.env`:

   ```
   EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon public key>
   ```

5. Restart the dev server (`npx expo start`).

## Notes

- Photo uploads are written to the public `watch-photos` bucket under `users/{uid}/…`; storage RLS only lets a signed-in user write inside their own folder.
- Likes/comments/members/followers counters are maintained by Postgres triggers — clients never write counters directly.
- The old Firebase code (`firebase/`, `functions/`, the `firebase:*` npm scripts) is no longer used by the app and can be deleted once you're happy with the migration.
- The watch catalog starts empty. Watches get added through the app's "scan photo → add new watch to catalog" flow, or you can bulk-insert rows into `watch_catalog` via the SQL editor.
