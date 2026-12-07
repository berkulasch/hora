// Supabase Edge Function: proxies watch-identification requests to DeepSeek so
// the API key never ships inside the app bundle. The client builds the prompt
// and parses the reply; this function only holds the key and forwards.
//
// Two-step pipeline:
//   1. deepseek-flash (the only DeepSeek model with image input) looks at the
//      photo and writes a plain-text observation report: every readable piece
//      of text plus the visual design cues. It does NOT identify the watch.
//   2. deepseek-v4-pro (stronger, text-only) reads that report and answers the
//      client's identification prompt — brand/model/reference, specs, price.
// If step 2 fails, we fall back to the old single-call path (flash answers the
// client prompt directly with the image) so identification never gets worse
// than before.
//
// Deploy:  supabase functions deploy identify-watch
// Secrets: supabase secrets set DEEPSEEK_API_KEY=<key from platform.deepseek.com/api_keys>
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
const VISION_MODEL = 'deepseek-flash';
const REASONING_MODEL = 'deepseek-v4-pro';
const ENDPOINT = 'https://api.deepseek.com/chat/completions';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // base64 length cap ≈ 6 MB decoded
const TRANSIENT = new Set([429, 500, 502, 503, 504]);

const OBSERVE_PROMPT = `You are the eyes for a watch expert who cannot see this photo. Do NOT try to name the watch model; just report what is visible, as precisely as possible. Plain text, no JSON.

1. TEXT — transcribe every legible piece of text exactly as printed, and say where it is: dial (top, bottom, sub-dials), bezel insert, rehaut/inner ring, crown, caseback, case flank, clasp, strap. Include numbers, units (m/ft, ATM), "Swiss Made", "Automatic", "Chronometer", logos (describe them if not text). Mark uncertain characters with [?].
2. DIAL — color and finish (sunburst, matte, gloss, enamel, textured pattern), hour markers (applied/printed, shape, numerals type), hands (shape and color), lume, sub-dials (count, positions, scales), date/day window (position, frame, magnifier/cyclops).
3. CASE — shape, apparent material and finish (polished/brushed, gold/steel/two-tone/ceramic/titanium), lug style, crown (size, guards, screw-down look), pushers.
4. BEZEL — type (fixed, unidirectional dive, GMT 24h, tachymeter, fluted, smooth), insert material and colors, scale markings.
5. STRAP/BRACELET — type (Oyster-style, Jubilee-style, President-style, integrated, mesh, leather, rubber, NATO), links, clasp.
6. ANYTHING ELSE distinctive (crystal shape, case proportions, photo quality issues that hide details).

Be factual and exhaustive; say "not visible" rather than guessing.`;

const REASON_PREFIX = `You cannot see the photo directly. A vision assistant examined it and wrote the observation report below; treat it as your view of the image. Trust transcribed text over impressions, be careful with characters marked [?], and base confidence on how strongly the report supports your answer.

=== OBSERVATION REPORT ===
`;

// Appended to the client's prompt (server-side, so shipped builds get it too):
// names must be stable or the same watch gets a new catalog entry each time.
const NAMING_RULES = `

Naming rules (strict): "model" and "collection" are the manufacturer's official names only — short (usually 1-4 words), exactly as the brand catalogues them. NO parentheses, NO colors, materials, sizes, gender or style descriptions; put those in the specification fields and "description". The same watch must always get the same model name.`;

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

class DeepSeekError extends Error {
  constructor(public status: number, public detail: string, public model: string) {
    super(`DeepSeek ${model} ${status}: ${detail}`);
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

  const apiKey = Deno.env.get('DEEPSEEK_API_KEY');
  if (!apiKey) return Response.json({ error: 'DEEPSEEK_API_KEY is not configured' }, { status: 500 });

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

  const image = {
    type: 'image_url',
    image_url: { url: `data:${mimeType};base64,${imageBase64}`, detail: 'high' },
  };
  const ask = (model: string, content: unknown, maxTokens: number, jsonMode: boolean) =>
    deepseek(apiKey, { model, messages: [{ role: 'user', content }], max_tokens: maxTokens }, jsonMode);

  try {
    // Step 1: flash describes the photo.
    const observations = await ask(VISION_MODEL, [{ type: 'text', text: OBSERVE_PROMPT }, image], 1500, false);
    // Step 2: V4 Pro identifies from the description, answering the client's prompt.
    const text = await ask(
      REASONING_MODEL,
      `${REASON_PREFIX}${observations}\n=== END OF REPORT ===\n\n${prompt}`,
      2048,
      true,
    );
    return Response.json({ text: tidyNames(text) });
  } catch (e) {
    // Fatal account problems won't be fixed by the fallback; report them.
    if (e instanceof DeepSeekError && (e.status === 401 || e.status === 402)) return errorResponse(e);
    console.warn('two-step identification failed, falling back to single flash call', String(e));
  }

  // Fallback: the previous single-call behavior.
  try {
    const text = await ask(VISION_MODEL, [{ type: 'text', text: prompt }, image], 2048, true);
    return Response.json({ text: tidyNames(text) });
  } catch (e) {
    if (e instanceof DeepSeekError) return errorResponse(e);
    throw e;
  }
}

function errorResponse(e: DeepSeekError): Response {
  const hint =
    e.status === 401
      ? ' — DEEPSEEK_API_KEY is invalid'
      : e.status === 402
        ? ' — DeepSeek account has insufficient balance'
        : TRANSIENT.has(e.status)
          ? ' — the AI service is busy, please try again shortly'
          : e.status === 0
            ? ' — empty reply from the AI service'
            : '';
  return Response.json({ error: `Vision API failed (${e.status})${hint}` }, { status: 502 });
}

/** One chat completion with JSON-mode fallback and transient-error retries.
 *  Returns the reply text or throws DeepSeekError. */
async function deepseek(apiKey: string, payload: Record<string, unknown>, jsonMode: boolean): Promise<string> {
  const model = String(payload.model);
  const call = (json: boolean) =>
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(json ? { ...payload, response_format: { type: 'json_object' } } : payload),
    });

  // JSON mode first when asked; if it's rejected (400) retry without it — the
  // prompt already demands JSON and the client strips stray ``` fences.
  const attempt = async () => {
    if (!jsonMode) return call(false);
    const r = await call(true);
    if (r.status !== 400) return r;
    console.warn('DeepSeek rejected json_object mode, retrying plain', model, (await r.text()).slice(0, 200));
    return call(false);
  };

  let res!: Response;
  for (let i = 0; i < 3; i++) {
    res = await attempt();
    if (!TRANSIENT.has(res.status)) break;
    console.warn('DeepSeek transient error', model, res.status, `attempt ${i + 1}`);
    if (i < 2) {
      await res.body?.cancel();
      await new Promise((r) => setTimeout(r, 600 * 2 ** i));
    }
  }

  if (!res.ok) {
    const detail = (await res.text()).slice(0, 200);
    console.error('DeepSeek error', model, res.status, detail);
    throw new DeepSeekError(res.status, detail, model);
  }

  const json = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
  const text = json.choices?.[0]?.message?.content?.trim() ?? '';
  if (!text) throw new DeepSeekError(0, 'empty reply', model);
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
