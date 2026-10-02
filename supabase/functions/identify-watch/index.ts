// Supabase Edge Function: proxies watch-identification requests to Gemini so
// the API key never ships inside the app bundle. The client builds the prompt
// and parses the reply; this function only holds the key and forwards.
//
// Deploy:  supabase functions deploy identify-watch
// Secrets: supabase secrets set GEMINI_API_KEY=<key from aistudio.google.com/apikey>
// JWT verification stays ON (default) so only signed-in users can call it.

import { createClient } from 'npm:@supabase/supabase-js@2';

type RequestBody = {
  prompt: string;
  imageBase64: string;
  mimeType: string;
  model: string;
};

const DEFAULT_MODEL = 'gemini-3.8-flash';
const ALLOWED_MODELS = new Set([DEFAULT_MODEL, 'gemini-flash-latest']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // base64 length cap ≈ 6 MB decoded
const MAX_PROMPT_CHARS = 8000;
// Per-user cap so a signed-in account can't run up the Gemini bill.
const RATE_LIMIT_PER_HOUR = 30;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  // Belt-and-braces: the gateway already verified the JWT, but resolve the user
  // anyway so an anonymous key alone can never drive the Gemini bill.
  const auth = req.headers.get('Authorization') ?? '';
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return new Response('Unauthorized', { status: 401 });

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) return Response.json({ error: 'GEMINI_API_KEY is not configured' }, { status: 500 });

  let body: RequestBody;
  try {
    body = (await req.json()) as RequestBody;
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const { prompt, imageBase64, mimeType, model } = body;
  if (!prompt || !imageBase64 || !mimeType) {
    return Response.json({ error: 'prompt, imageBase64 and mimeType are required' }, { status: 400 });
  }
  if (imageBase64.length > MAX_IMAGE_BYTES) {
    return Response.json({ error: 'Image too large' }, { status: 413 });
  }
  if (typeof prompt !== 'string' || prompt.length > MAX_PROMPT_CHARS) {
    return Response.json({ error: 'Prompt too long' }, { status: 400 });
  }
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return Response.json({ error: 'Unsupported image type' }, { status: 415 });
  }

  // vision_requests has RLS on and no client policies, so only the service
  // role can read/write it (see supabase/security_hardening.sql).
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await admin
    .from('vision_requests')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userData.user.id)
    .gte('created_at', since);
  if (countError) {
    console.error('rate limit lookup failed', countError);
    return Response.json({ error: 'Rate limit check failed' }, { status: 500 });
  }
  if ((count ?? 0) >= RATE_LIMIT_PER_HOUR) {
    return Response.json({ error: 'Too many identification requests. Try again later.' }, { status: 429 });
  }
  await admin.from('vision_requests').insert({ user_id: userData.user.id });

  const chosenModel = ALLOWED_MODELS.has(model) ? model : DEFAULT_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${chosenModel}:generateContent`;

  const image = { inline_data: { mime_type: mimeType, data: imageBase64 } };
  const build = (tuned: boolean) => ({
    contents: [
      {
        parts: [
          { text: prompt },
          tuned ? { ...image, media_resolution: { level: 'media_resolution_high' } } : image,
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      ...(tuned ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
    },
  });
  const call = (payload: unknown) =>
    fetch(url, {
      method: 'POST',
      // Key in a header, not the URL, so it can't leak via logged request URLs.
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(payload),
    });

  // Tuned request first; if the model rejects an optional tuning field, retry plain.
  let res = await call(build(true));
  if (res.status === 400) res = await call(build(false));

  if (!res.ok) {
    const detail = (await res.text()).slice(0, 200);
    console.error('Gemini error', res.status, detail);
    // A 404 here almost always means Google retired the model name.
    const hint = res.status === 404 ? ` — model "${chosenModel}" is unavailable` : '';
    return Response.json({ error: `Vision API failed (${res.status})${hint}` }, { status: 502 });
  }

  const json = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text =
    json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? '';
  if (!text) return Response.json({ error: 'Vision API returned no analysis' }, { status: 502 });

  return Response.json({ text });
});
