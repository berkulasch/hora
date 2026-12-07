import {
  isSupabaseConfigured,
  supabase,
  supabaseAnonKey,
  supabaseUrl,
  SUPABASE_SETUP_MESSAGE,
} from '@/lib/supabase';
import { WatchIdentificationAttributes } from '@/types';
import { cleanModelName } from '@/utils/watchName';

const VALID_CATEGORIES = new Set([
  'Dive', 'Dress', 'Chronograph', 'GMT', 'Field', 'Pilot', 'Racing', 'Moonphase', 'Worldtimer',
]);

export const WATCH_IDENTIFY_PROMPT = `You are a master horologist and professional watch appraiser. Identify the wristwatch in this image as precisely as possible.

Work methodically before answering:
1. Read every piece of visible text: the dial (brand signature, model line, depth rating, "Swiss Made", "Automatic"/"Chronometer"), the crown logo, the bezel insert, the caseback engravings, and any reference/serial numbers on the case flank, rehaut, or bracelet clasp.
2. Study the design language: case shape and lugs, bezel type, dial layout and sub-dial arrangement, hand and marker style, date window position, crown guards, and bracelet/strap pattern. These distinguish models even when text is unreadable.
3. Combine these cues to narrow to the exact brand, collection, model, and reference. Prefer the most specific answer the evidence supports; do NOT invent a reference number you cannot substantiate.

Then return ONLY valid JSON (no markdown, no commentary) with EXACTLY these fields:
{
  "brand": string | null,
  "model": string | null,
  "reference": string | null,
  "collection": string | null,
  "dialColor": string | null,
  "caseMaterial": string | null,
  "bezelType": string | null,
  "bezelMaterial": string | null,
  "bracelet": string | null,
  "crystal": string | null,
  "movementType": string | null,
  "caliber": string | null,
  "diameter": number | null,
  "waterResistance": number | null,
  "description": string | null,
  "categories": string[],
  "complications": string[],
  "confidence": number,
  "notes": string | null,
  "estimatedPriceUsd": number | null
}

Field rules:
- brand: manufacturer name (e.g. "Rolex", "Omega", "Seiko"). Null only if genuinely unreadable.
- collection: watch line/family (e.g. "Submariner", "Speedmaster", "Nautilus").
- model: the manufacturer's official model name, short (usually 1-4 words), exactly as the brand catalogues it (e.g. "Submariner Date", "Speedmaster Moonwatch", "MTP-V001D"). NO parentheses, NO colors, materials, sizes, gender or style descriptions — those go in the specification fields and description. The same watch must always get the same model name.
- reference: exact reference number ONLY if you can read it or are highly confident from the configuration; otherwise null.
- Specification fields (dialColor, caseMaterial, bezelType, bezelMaterial, bracelet, crystal, movementType, caliber, diameter, waterResistance): this is a catalogue entry, so once you have identified the brand and model, FILL THESE IN from your knowledge of that model's published specifications, not only from what is visible in the photo. Use what the photo shows (dial color, bracelet type) when it is visible. Only use null when you genuinely do not know the model's spec.
- movementType: "Automatic", "Manual-winding", "Quartz", "Spring Drive", "Solar", "Smartwatch", etc.
- caliber: movement caliber / module (e.g. "3235", "Cal. 321", "Miyota 2035").
- diameter: case diameter in mm (the model's published size; estimate from proportions only if unknown).
- waterResistance: depth rating in meters, printed or known for the model.
- categories: choose only from Dive, Dress, Chronograph, GMT, Field, Pilot, Racing, Moonphase, Worldtimer.
- complications: lowercase feature list, e.g. "date", "chronograph", "gmt", "dive bezel", "moonphase".
- description: one concise catalog-style sentence.
- confidence: calibrated 0.0-1.0 for brand + model/reference together. Use >=0.85 only when brand AND model/reference are clearly established; 0.5-0.8 when brand is clear but the exact reference is inferred; <0.4 when mostly guessing.
- notes: brief note on the specific visual/textual evidence you used.
- estimatedPriceUsd: a fair market estimate in US dollars for a typical example of this watch in used but very good condition. Base it on what this reference/model has traded for on the secondary market recently. Use retail MSRP as an upper anchor for current production; discontinued grails should reflect market realities, not old MSRPs. Whole USD, no currency symbol. Use null only if you truly cannot judge (e.g. brand unidentified).
- Use null (not empty strings) for fields you genuinely cannot determine. Output must be a single JSON object.`;

// Must be in the edge function's ALLOWED_MODELS. deepseek-flash is DeepSeek's
// only image-capable model; if it's ever renamed, bump this and the edge
// function's allow-list together.
export const WATCH_VISION_MODEL = 'deepseek-flash';

// The DeepSeek API key lives only in the `identify-watch` edge function
// (supabase/functions/identify-watch). The app sends prompt + image, gets
// the model's raw text back, and parses it here. Requires a signed-in user.
//
// Bypasses supabase.functions.invoke so failure responses aren't collapsed
// into the generic "Edge Function returned a non-2xx status code" wrapper —
// we need the HTTP status and the function's own error body verbatim to
// diagnose DeepSeek vs auth vs config failures.
async function callVision(prompt: string, imageBase64: string, mimeType: string): Promise<string> {
  if (!isSupabaseConfigured) throw new Error(SUPABASE_SETUP_MESSAGE);

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token ?? supabaseAnonKey;

  const url = `${supabaseUrl.replace(/\/$/, '')}/functions/v1/identify-watch`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify({ prompt, imageBase64, mimeType, model: WATCH_VISION_MODEL }),
    });
  } catch (netErr) {
    const netMsg = netErr instanceof Error ? netErr.message : 'network error';
    throw new Error(`Network error reaching identify-watch: ${netMsg}`);
  }

  if (!res.ok) {
    let detail = '';
    try {
      // The function's own errors use `error`; the Supabase gateway (e.g. an
      // undeployed function: 404 "Requested function was not found") uses `message`.
      const asJson = (await res.clone().json()) as { error?: string; message?: string };
      detail = asJson.error ?? asJson.message ?? '';
    } catch {
      try {
        detail = (await res.text()).trim();
      } catch {
        // ignore
      }
    }
    if (detail.length > 240) detail = detail.slice(0, 240) + '…';
    // Every diagnostic in one place. Watch the Metro terminal for this line.
    console.warn('[identify-watch] non-2xx', {
      status: res.status,
      statusText: res.statusText,
      detail,
      url,
    });
    throw new Error(
      detail
        ? `identify-watch [${res.status}]: ${detail}`
        : `identify-watch returned HTTP ${res.status} ${res.statusText || ''}`.trim(),
    );
  }

  const body = (await res.json()) as { text?: string; error?: string };
  if (body.error) throw new Error(body.error);
  const text = body.text?.trim();
  if (!text) throw new Error('Vision API returned no analysis.');
  return text;
}

function parseOptionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function parseName(value: unknown): string | null {
  const s = parseOptionalString(value);
  return s ? cleanModelName(s) : null;
}

function parseOptionalNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const match = value.match(/(\d+(?:\.\d+)?)/);
    return match ? Number(match[1]) : null;
  }
  return null;
}

export function parseWatchAttributes(raw: string): WatchIdentificationAttributes {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '');

  const parsed = JSON.parse(cleaned) as Record<string, unknown>;
  const complications = Array.isArray(parsed.complications)
    ? parsed.complications.map(String)
    : [];
  const categories = Array.isArray(parsed.categories)
    ? parsed.categories.map(String).filter((c) => VALID_CATEGORIES.has(c))
    : [];

  return {
    brand: parseOptionalString(parsed.brand),
    model: parseName(parsed.model),
    reference: parseOptionalString(parsed.reference),
    collection: parseName(parsed.collection),
    dialColor: parseOptionalString(parsed.dialColor),
    caseMaterial: parseOptionalString(parsed.caseMaterial),
    bezelType: parseOptionalString(parsed.bezelType),
    bezelMaterial: parseOptionalString(parsed.bezelMaterial),
    bracelet: parseOptionalString(parsed.bracelet),
    crystal: parseOptionalString(parsed.crystal),
    movementType: parseOptionalString(parsed.movementType),
    caliber: parseOptionalString(parsed.caliber),
    diameter: parseOptionalNumber(parsed.diameter),
    waterResistance: parseOptionalNumber(parsed.waterResistance),
    description: parseOptionalString(parsed.description),
    categories,
    complications,
    confidence:
      typeof parsed.confidence === 'number'
        ? Math.min(1, Math.max(0, parsed.confidence))
        : 0.5,
    notes: parseOptionalString(parsed.notes),
    estimatedPriceUsd: (() => {
      const n = parseOptionalNumber(parsed.estimatedPriceUsd);
      if (n == null) return null;
      // Guard against runaway or negative outputs.
      if (n <= 0 || n > 10_000_000) return null;
      return Math.round(n);
    })(),
  };
}

export async function extractWatchAttributesFromImage(
  imageBase64: string,
  mimeType: string,
): Promise<WatchIdentificationAttributes> {
  const text = await callVision(WATCH_IDENTIFY_PROMPT, imageBase64, mimeType);
  try {
    return parseWatchAttributes(text);
  } catch {
    throw new Error('Could not parse watch attributes from the image.');
  }
}

/** Photo identification is available whenever the backend is configured. */
export function isVisionAvailable(): boolean {
  return isSupabaseConfigured;
}

export function canSubmitToCatalog(attributes: WatchIdentificationAttributes): boolean {
  return Boolean(attributes.brand?.trim() && attributes.model?.trim());
}
