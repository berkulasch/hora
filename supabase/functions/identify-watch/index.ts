// Supabase Edge Function: proxies watch-identification requests to OpenAI so
// the API key never ships inside the app bundle. The client builds the prompt
// and parses the reply; this function only holds the key and forwards.
//
// One call: GPT-5.6 Luna takes the photo and the client's identification
// prompt together and answers with the JSON the app parses. (The old DeepSeek
// setup needed a two-step pipeline because its strong model was text-only.)
//
// Deploy:  supabase functions deploy identify-watch
// Secrets: supabase secrets set OPENAI_API_KEY=<key from platform.openai.com/api-keys>
// Optional: supabase secrets set OPENAI_VISION_MODEL=<model id> to switch
//           models without redeploying.
// JWT verification stays ON (default) so only signed-in users can call it.

import { createClient } from 'npm:@supabase/supabase-js@2';

type RequestBody = {
  prompt: string;
  imageBase64: string;
  mimeType: string;
  model?: string;
};

// Model choice lives here, not in the app: the client's `model` field is
// ignored, so switching models never needs a new app build.
const DEFAULT_MODEL = 'gpt-5.6-luna';
const ENDPOINT = 'https://api.openai.com/v1/chat/completions';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // base64 length cap ≈ 6 MB decoded
const TRANSIENT = new Set([429, 500, 502, 503, 504]);
// Reasoning models count their hidden reasoning against this budget, so it is
// well above the ~1k tokens the JSON answer needs.
const MAX_COMPLETION_TOKENS = 8000;

// Appended to the client's prompt (server-side, so shipped builds get it too):
// names must be stable or the same watch gets a new catalog entry each time.
const NAMING_RULES = `

Naming rules (strict): "model" and "collection" are the manufacturer's official names only — short (usually 1-4 words), exactly as the brand catalogues them. NO parentheses, NO colors, materials, sizes, gender or style descriptions; put those in the specification fields and "description". The same watch must always get the same model name.`;

// Any uncaught throw (a fetch to OpenAI failing, a non-JSON reply) would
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

class VisionApiError extends Error {
  constructor(public status: number, public detail: string, public model: string) {
    super(`OpenAI ${model} ${status}: ${detail}`);
  }
}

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

  const apiKey = Deno.env.get('OPENAI_API_KEY');
  if (!apiKey) return Response.json({ error: 'OPENAI_API_KEY is not configured' }, { status: 500 });
  const model = Deno.env.get('OPENAI_VISION_MODEL')?.trim() || DEFAULT_MODEL;

  let body: RequestBody;
  try {
    body = (await req.json()) as RequestBody;
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const { imageBase64, mimeType } = body;
  if (!body.prompt || !imageBase64 || !mimeType) {
    return Response.json({ error: 'prompt, imageBase64 and mimeType are required' }, { status: 400 });
  }
  if (imageBase64.length > MAX_IMAGE_BYTES) {
    return Response.json({ error: 'Image too large' }, { status: 413 });
  }
  const prompt = body.prompt + NAMING_RULES;

  const content = [
    { type: 'text', text: prompt },
    { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}`, detail: 'high' } },
  ];

  try {
    const text = await complete(apiKey, {
      model,
      messages: [{ role: 'user', content }],
      max_completion_tokens: MAX_COMPLETION_TOKENS,
    });
    return Response.json({ text: tidyNames(text) });
  } catch (e) {
    if (e instanceof VisionApiError) return errorResponse(e);
    throw e;
  }
}

function errorResponse(e: VisionApiError): Response {
  const hint =
    e.status === 401
      ? ' — OPENAI_API_KEY is invalid'
      : e.status === 404
        ? ` — model "${e.model}" not found for this API key`
        : e.status === 429 && e.detail.includes('insufficient_quota')
          ? ' — OpenAI account is out of credit'
          : TRANSIENT.has(e.status)
            ? ' — the AI service is busy, please try again shortly'
            : e.status === 0
              ? ' — empty reply from the AI service'
              : '';
  return Response.json({ error: `Vision API failed (${e.status})${hint}` }, { status: 502 });
}

/** One chat completion in JSON mode, with a plain-mode fallback and
 *  transient-error retries. Returns the reply text or throws VisionApiError. */
async function complete(apiKey: string, payload: Record<string, unknown>): Promise<string> {
  const model = String(payload.model);
  const call = (json: boolean) =>
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(json ? { ...payload, response_format: { type: 'json_object' } } : payload),
    });

  // JSON mode first; if it's rejected (400) retry without it — the prompt
  // already demands JSON and the client strips stray ``` fences.
  const attempt = async () => {
    const r = await call(true);
    if (r.status !== 400) return r;
    console.warn('OpenAI rejected json_object mode, retrying plain', model, (await r.text()).slice(0, 300));
    return call(false);
  };

  let res!: Response;
  for (let i = 0; i < 3; i++) {
    res = await attempt();
    if (!TRANSIENT.has(res.status)) break;
    // Out of credit also comes back as 429; retrying won't help.
    if (res.status === 429) {
      const peek = await res.clone().text();
      if (peek.includes('insufficient_quota')) break;
    }
    console.warn('OpenAI transient error', model, res.status, `attempt ${i + 1}`);
    if (i < 2) {
      await res.body?.cancel();
      await new Promise((r) => setTimeout(r, 600 * 2 ** i));
    }
  }

  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    console.error('OpenAI error', model, res.status, detail);
    throw new VisionApiError(res.status, detail, model);
  }

  const json = (await res.json()) as {
    choices?: { message?: { content?: string | null }; finish_reason?: string }[];
  };
  const choice = json.choices?.[0];
  const text = choice?.message?.content?.trim() ?? '';
  if (!text) throw new VisionApiError(0, `empty reply (finish_reason: ${choice?.finish_reason ?? '?'})`, model);
  return text;
}

/** Mirrors cleanModelName() in src/utils/watchName.ts. */
function cleanName(value: string): string {
  const cleaned = value
    .replace(/\s*[([][^)\]]*[)\]]/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[\s,;:–—-]+$/, '')
    .trim();
  return cleaned || value.trim();
}

/** Strips descriptive asides from model/collection in the model's JSON reply,
 *  so builds already in TestFlight get clean, stable names. Leaves the text
 *  untouched if it isn't parseable JSON (the client reports that itself). */
function tidyNames(text: string): string {
  const raw = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    for (const key of ['model', 'collection']) {
      if (typeof obj[key] === 'string') obj[key] = cleanName(obj[key] as string);
    }
    return JSON.stringify(obj);
  } catch {
    return text;
  }
}
