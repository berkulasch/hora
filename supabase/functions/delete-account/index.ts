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
  const { data: entries } = await admin.storage.from(BUCKET).list(prefix, { limit: 1000 });
  if (!entries) return;
  const files: string[] = [];
  for (const entry of entries) {
    const path = `${prefix}/${entry.name}`;
    if (entry.id) files.push(path);
    else await removeFolder(admin, path); // folders have no id
  }
  if (files.length > 0) await admin.storage.from(BUCKET).remove(files);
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
    // Photos are public and harmless if orphaned; never block deletion on them.
    console.error('storage cleanup failed', e);
  }

  const { error: delError } = await admin.auth.admin.deleteUser(uid);
  if (delError) {
    console.error('deleteUser failed', delError);
    return Response.json({ error: delError.message }, { status: 500 });
  }
  return Response.json({ ok: true });
});
