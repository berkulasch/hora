// Supabase Edge Function: sign in with a username instead of an email.
// Looks up the account's email with the service role (emails never reach the
// client), then signs in with the anon key and returns the session.
//
// Deploy: supabase functions deploy username-sign-in --no-verify-jwt
// (JWT verification must be OFF: callers aren't signed in yet.)
//
// Always answers 200 with either { session } or { error }, so the app can
// show the message; wrong username and wrong password give the same error.

import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const INVALID = 'Invalid login credentials';

function reply(body: Record<string, unknown>, status = 200): Response {
  return Response.json(body, { status, headers: CORS });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);

  let username = '';
  let password = '';
  try {
    const body = await req.json();
    username = String(body?.username ?? '').trim().toLowerCase().replace(/^@/, '');
    password = String(body?.password ?? '');
  } catch {
    return reply({ error: INVALID });
  }
  if (!/^[a-z0-9_]{1,40}$/.test(username) || !password) return reply({ error: INVALID });

  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  const { data: profile } = await admin
    .from('profiles')
    .select('id')
    .eq('username', username)
    .maybeSingle();
  if (!profile) return reply({ error: INVALID });

  const { data: userData, error: userError } = await admin.auth.admin.getUserById(profile.id);
  const email = userData?.user?.email;
  if (userError || !email) return reply({ error: INVALID });

  const anon = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: { persistSession: false },
  });
  const { data, error } = await anon.auth.signInWithPassword({ email, password });
  if (error || !data.session) return reply({ error: error?.message ?? INVALID });

  return reply({
    session: {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    },
  });
});
