import {
  isSupabaseConfigured,
  supabase,
  supabaseAnonKey,
  supabaseUrl,
  SUPABASE_SETUP_MESSAGE,
} from '@/lib/supabase';
import { ConfirmedWatchDetails, WatchIdentificationAttributes } from '@/types';

const VALID_CATEGORIES = new Set([
  'Dive', 'Dress', 'Chronograph', 'GMT', 'Field', 'Pilot', 'Racing', 'Moonphase', 'Worldtimer',
]);

export const WATCH_IDENTIFY_PROMPT = `You are a master horologist and professional watch appraiser. Identify the wristwatch in this image as precisely as possible.

Work methodically before answering:
1. Read every piece of visible text: the dial (brand signature, model line, depth rating, "Swiss Made", "Automatic"/"Chronometer"), the crown logo, the bezel insert, the caseback engravings, and any reference/serial numbers on the case flank, rehaut, or bracelet clasp.
2. Study the design language: case shape and lugs, bezel type, dial layout and sub-dial arrangement, hand and marker style, date window position, crown guards, and bracelet/strap pattern. These distinguish models even when text is unreadable.
3. Combine these cues to narrow to the exact brand, collection, model, and reference. Prefer the most specific answer the evidence supports; do NOT invent a reference number you cannot substantiate.

If the image does NOT clearly show a real wristwatch (e.g. a person, food, a phone, a wall clock, a drawing, a screenshot, a blank or blurry image), set "isWatch" to false, every other field to null/empty, and "confidence" to 0.

Then return ONLY valid JSON (no markdown, no commentary) with EXACTLY these fields:
{
  "isWatch": boolean,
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
- model: specific model/variant name if identifiable.
- reference: exact reference number ONLY if you can read it or are highly confident from the configuration; otherwise null.
- movementType: "Automatic", "Manual-winding", "Quartz", "Spring Drive", etc.
- caliber: movement caliber if known (e.g. "3235", "Cal. 321").
- diameter: case diameter in mm if estimable from proportions.
- waterResistance: depth rating in meters if printed or known for the model.
- categories: choose only from Dive, Dress, Chronograph, GMT, Field, Pilot, Racing, Moonphase, Worldtimer.
- complications: lowercase feature list, e.g. "date", "chronograph", "gmt", "dive bezel", "moonphase".
- description: one concise catalog-style sentence.
- confidence: calibrated 0.0-1.0 for brand + model/reference together. Use >=0.85 only when brand AND model/reference are clearly established; 0.5-0.8 when brand is clear but the exact reference is inferred; <0.4 when mostly guessing.
- notes: brief note on the specific visual/textual evidence you used.
- estimatedPriceUsd: a fair market estimate in US dollars for a typical example of this watch in used but very good condition. Base it on what this reference/model has traded for on the secondary market recently. Use retail MSRP as an upper anchor for current production; discontinued grails should reflect market realities, not old MSRPs. Whole USD, no currency symbol. Use null only if you truly cannot judge (e.g. brand unidentified).
- Use null (not empty strings) for unknown fields. Output must be a single JSON object.`;

// Must be in the edge function's ALLOWED_MODELS. Google retires older models
// (gemini-2.5-flash / 3-flash-preview started returning 404 "no longer
// available"), which surfaces as "Vision API failed (404)" — when that
// happens, bump this and the edge function's allow-list together.
export const WATCH_VISION_MODEL = 'gemini-3.8-flash';

// The Gemini API key lives only in the `identify-watch` edge function
// (supabase/functions/identify-watch). The app sends prompt + image, gets
// the model's raw text back, and parses it here. Requires a signed-in user.
//
// Bypasses supabase.functions.invoke so failure responses aren't collapsed
// into the generic "Edge Function returned a non-2xx status code" wrapper —
// we need the HTTP status and the function's own error body verbatim to
// diagnose Gemini vs auth vs config failures.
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
    // Only an explicit `false` counts as "not a watch"; recognisability is
    // judged separately (see assertRecognisedWatch).
    isWatch: parsed.isWatch !== false,
    brand: parseOptionalString(parsed.brand),
    model: parseOptionalString(parsed.model),
    reference: parseOptionalString(parsed.reference),
    collection: parseOptionalString(parsed.collection),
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

// ─── Enrichment around a user-confirmed identity ────────────────────────────
// After the user corrects Brand/Model/Reference/Price/Currency in the "Edit
// details" form and no exact catalog match exists for it, this re-derives the
// remaining specification fields (collection, movement, diameter, dial, ...)
// around that CONFIRMED identity instead of the model's original raw guess.
// The confirmed fields are never sent back through the model for re-guessing
// — they're stated as fact in the prompt, and the parser below simply never
// reads them back out of the response.

function buildEnrichPrompt(confirmed: {
  brand: string;
  model: string;
  reference: string;
  collection?: string;
}): string {
  return `You are a master horologist. The exact identity of the watch in this photo has ALREADY been confirmed by its owner — do not question or restate it:
- Brand: ${confirmed.brand}
- Model: ${confirmed.model}
- Reference: ${confirmed.reference}
${confirmed.collection ? `- Collection: ${confirmed.collection}` : ''}

Your job is ONLY to fill in the remaining specification details for this exact, already-confirmed watch, using the photo plus your own knowledge of this reference. Do not second-guess or vary the brand, model, reference, or collection stated above.

Return ONLY valid JSON (no markdown, no commentary) with EXACTLY these fields:
{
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
  "notes": string | null
}

Field rules mirror standard catalog conventions: diameter in mm, waterResistance in meters, categories chosen only from Dive, Dress, Chronograph, GMT, Field, Pilot, Racing, Moonphase, Worldtimer, complications as a lowercase feature list. Use null for anything you cannot determine — never invent unverifiable specifics. Output must be a single JSON object.`;
}

function parseEnrichedAttributes(
  raw: string,
  confirmed: ConfirmedWatchDetails,
): WatchIdentificationAttributes {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '');
  const parsed = JSON.parse(cleaned) as Record<string, unknown>;

  const complications = Array.isArray(parsed.complications) ? parsed.complications.map(String) : [];
  const categories = Array.isArray(parsed.categories)
    ? parsed.categories.map(String).filter((c) => VALID_CATEGORIES.has(c))
    : [];

  return {
    // Confirmed identity fields are never read from the model's response —
    // they're echoed back exactly as the user entered them.
    brand: confirmed.brand,
    model: confirmed.model,
    reference: confirmed.reference,
    collection: confirmed.collection?.trim() || parseOptionalString(parsed.collection),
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
    confidence: 1,
    notes: parseOptionalString(parsed.notes),
    // The user's own price is authoritative — never the AI's estimate.
    estimatedPriceUsd: confirmed.priceUsd,
  };
}

/**
 * Re-runs enrichment around a confirmed identity. Falls back to the
 * confirmed-only attributes (no enrichment) if the model call fails, since a
 * failed enrichment must never block the user from proceeding with what they
 * already confirmed.
 */
export async function enrichWatchDetails(
  imageBase64: string,
  mimeType: string,
  confirmed: ConfirmedWatchDetails,
): Promise<WatchIdentificationAttributes> {
  const fallback: WatchIdentificationAttributes = {
    brand: confirmed.brand,
    model: confirmed.model,
    reference: confirmed.reference,
    collection: confirmed.collection?.trim() || null,
    confidence: 1,
    estimatedPriceUsd: confirmed.priceUsd,
  };

  try {
    const text = await callVision(buildEnrichPrompt(confirmed), imageBase64, mimeType);
    return parseEnrichedAttributes(text, confirmed);
  } catch {
    return fallback;
  }
}

/** Photo identification is available whenever the backend is configured. */
export function isVisionAvailable(): boolean {
  return isSupabaseConfigured;
}

export function canSubmitToCatalog(attributes: WatchIdentificationAttributes): boolean {
  return Boolean(attributes.brand?.trim() && attributes.model?.trim());
}
