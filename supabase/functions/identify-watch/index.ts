// Supabase Edge Function: proxies watch-identification requests to DeepSeek so
// the API key never ships inside the app bundle. The client builds the prompt
// and parses the reply; this function only holds the key and forwards.
//
// Deploy:  supabase functions deploy identify-watch
// Secrets: supabase secrets set DEEPSEEK_API_KEY=<key from platform.deepseek.com/api_keys>
// JWT verification stays ON (default) so only signed-in users can call it.

import { createClient } from 'npm:@supabase/supabase-js@2';

type RequestBody = {
  prompt: string;
  imageBase64: string;
  mimeType: string;
  model: string;
};

// deepseek-flash is the only DeepSeek model that accepts image input
// (deepseek-v4-pro is text-only), so there is no second model to fall back to.
const DEFAULT_MODEL = 'deepseek-flash';
const ALLOWED_MODELS = new Set([DEFAULT_MODEL]);
const ENDPOINT = 'https://api.deepseek.com/chat/completions';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // base64 length cap ≈ 6 MB decoded

// Any uncaught throw (a fetch to DeepSeek failing, a non-JSON reply) used to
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
  // anyway so an anonymous key alone can never drive the API bill.
  const auth = req.headers.get('Authorization') ?? '';
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return new Response('Unauthorized', { status: 401 });

  const apiKey = Deno.env.get('DEEPSEEK_API_KEY');
  if (!apiKey) return Response.json({ error: 'DEEPSEEK_API_KEY is not configured' }, { status: 500 });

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

  const build = (jsonMode: boolean) => ({
    model: chosenModel,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          {
            type: 'image_url',
            image_url: { url: `data:${mimeType};base64,${imageBase64}`, detail: 'high' },
          },
        ],
      },
    ],
    max_tokens: 2048,
    ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
  });
  const call = (payload: unknown) =>
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(payload),
    });

  // JSON mode first; DeepSeek's docs don't say it combines with image input,
  // so if it's rejected (400) retry without it — the prompt already demands
  // JSON and the client strips stray ``` fences.
  const attempt = async () => {
    const r = await call(build(true));
    if (r.status !== 400) return r;
    console.warn('DeepSeek rejected json_object mode, retrying plain', (await r.text()).slice(0, 200));
    return call(build(false));
  };

  // 429 (rate limit), 500, 503 (server overloaded) are transient. Retry with backoff.
  const TRANSIENT = new Set([429, 500, 502, 503, 504]);
  let res!: Response;
  for (let i = 0; i < 3; i++) {
    res = await attempt();
    if (!TRANSIENT.has(res.status)) break;
    console.warn('DeepSeek transient error', chosenModel, res.status, `attempt ${i + 1}`);
    if (i < 2) {
      await res.body?.cancel();
      await new Promise((r) => setTimeout(r, 600 * 2 ** i));
    }
  }

  if (!res.ok) {
    const detail = (await res.text()).slice(0, 200);
    console.error('DeepSeek error', chosenModel, res.status, detail);
    const hint =
      res.status === 401
        ? ' — DEEPSEEK_API_KEY is invalid'
        : res.status === 402
          ? ' — DeepSeek account has insufficient balance'
          : TRANSIENT.has(res.status)
            ? ' — the AI service is busy, please try again shortly'
            : '';
    return Response.json({ error: `Vision API failed (${res.status})${hint}` }, { status: 502 });
  }

  const json = (await res.json()) as {
    choices?: { message?: { content?: string | null } }[];
  };
  const text = json.choices?.[0]?.message?.content?.trim() ?? '';
  if (!text) return Response.json({ error: 'Vision API returned no analysis' }, { status: 502 });

  return Response.json({ text });
}
