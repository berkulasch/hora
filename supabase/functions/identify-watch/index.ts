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
const FALLBACK_MODEL = 'gemini-flash-latest';
const ALLOWED_MODELS = new Set([DEFAULT_MODEL, FALLBACK_MODEL, 'gemini-3.1-pro-preview']);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // base64 length cap ≈ 6 MB decoded

// Any uncaught throw (a fetch to Gemini failing, a non-JSON reply) used to
// surface as a bare "Internal Server Error" with no clue. Catch it and return
// the reason so the app (and the Metro log) shows what actually broke.
Deno.serve(async (req) => {
  try {
    return await handle(req);
  } catch (e) {
    const reason = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    console.error('identify-watch crashed', reason);
    return Response.json({ error: `identify-watch crashed — ${reason}` }, { status: 500 });
  }
});

async function handle(req: Request): Promise<Response> {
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
  const chosenModel = ALLOWED_MODELS.has(model) ? model : DEFAULT_MODEL;
  const endpoint = (m: string) =>
    `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`;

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
  const call = (m: string, payload: unknown) =>
    fetch(endpoint(m), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

  // Tuned request first; if the model rejects an optional tuning field, retry plain.
  const attempt = async (m: string) => {
    const r = await call(m, build(true));
    return r.status === 400 ? call(m, build(false)) : r;
  };

  // Gemini returns 503 ("model is overloaded") / 429 / 500 / 504 transiently
  // under load. Retry with backoff, then fall back to another allowed model.
  const TRANSIENT = new Set([429, 500, 503, 504]);
  const models = [chosenModel, FALLBACK_MODEL].filter((m, i, a) => a.indexOf(m) === i);
  let res!: Response;
  let usedModel = chosenModel;
  outer: for (const m of models) {
    usedModel = m;
    for (let i = 0; i < 3; i++) {
      res = await attempt(m);
      if (!TRANSIENT.has(res.status)) break outer;
      console.warn('Gemini transient error', m, res.status, `attempt ${i + 1}`);
      await res.body?.cancel();
      await new Promise((r) => setTimeout(r, 600 * 2 ** i));
    }
  }

  if (!res.ok) {
    const detail = (await res.text()).slice(0, 200);
    console.error('Gemini error', usedModel, res.status, detail);
    // A 404 here almost always means Google retired the model name.
    const hint =
      res.status === 404
        ? ` — model "${usedModel}" is unavailable`
        : TRANSIENT.has(res.status)
          ? ' — the AI service is busy, please try again shortly'
          : '';
    return Response.json({ error: `Vision API failed (${res.status})${hint}` }, { status: 502 });
  }

  const json = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text =
    json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? '';
  if (!text) return Response.json({ error: 'Vision API returned no analysis' }, { status: 502 });

  return Response.json({ text });
}
