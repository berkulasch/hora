// Supabase Edge Function: deletes the calling user's account (App Store
// guideline 5.1.1(v) requires in-app deletion). Removes their uploaded photos,
// then the auth user; every profile-owned row cascades from auth.users.
//
// Deploy: supabase functions deploy delete-account
// JWT verification stays ON so only the account owner can call it.

import { createClient } from 'npm:@supabase/supabase-js@2';

const BUCKET = 'watch-photos';

async function removeFolder(
  admin: ReturnType<typeof createClient>,
  prefix: string,
): Promise<void> {
  // Storage has no recursive delete; walk the tree and delete file paths.
  // Page through every entry first — list() caps each call at `limit`.
  const PAGE = 1000;
  const files: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data: entries, error } = await admin.storage
      .from(BUCKET)
      .list(prefix, { limit: PAGE, offset });
    if (error) throw error;
    if (!entries || entries.length === 0) break;
    for (const entry of entries) {
      const path = `${prefix}/${entry.name}`;
      if (entry.id) files.push(path);
      else await removeFolder(admin, path); // folders have no id
    }
    if (entries.length < PAGE) break;
  }
  for (let i = 0; i < files.length; i += PAGE) {
    const { error } = await admin.storage.from(BUCKET).remove(files.slice(i, i + PAGE));
    if (error) throw error;
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const auth = req.headers.get('Authorization') ?? '';
  const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  const { data, error } = await asUser.auth.getUser();
  if (error || !data.user) return new Response('Unauthorized', { status: 401 });
  const uid = data.user.id;

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  try {
    await removeFolder(admin, `users/${uid}`);
  } catch (e) {
    // Photos are publicly readable, so leaving them behind would break the
    // deletion promise. Fail before removing the auth user so the user can retry.
    console.error('storage cleanup failed', e);
    return Response.json({ error: 'Could not delete your photos. Please try again.' }, { status: 500 });
  }

  const { error: delError } = await admin.auth.admin.deleteUser(uid);
  if (delError) {
    console.error('deleteUser failed', delError);
    return Response.json({ error: delError.message }, { status: 500 });
  }
  return Response.json({ ok: true });
});
