import { ConfirmedWatchDetails, WatchIdentificationAttributes } from '@/types';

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

// Free-tier eligible Flash model (gemini-2.0-flash was shut down 2026-06-01).
// Upgrade to 'gemini-3.5-flash' (paid tier) for best accuracy at higher volume.
export const WATCH_VISION_MODEL = 'gemini-3-flash-preview';

type GeminiResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
};

type GeminiPart =
  | { text: string }
  | {
      inline_data: { mime_type: string; data: string };
      media_resolution?: { level: 'media_resolution_high' };
    };

function buildRequestBody(prompt: string, part: GeminiPart, tuned: boolean) {
  return {
    contents: [{ parts: [{ text: prompt }, part] }],
    generationConfig: {
      responseMimeType: 'application/json',
      // Gemini 3.x degrades / can loop at low temperature — leave at default.
      ...(tuned ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
    },
  };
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
  apiKey: string,
  imageBase64: string,
  mimeType: string,
): Promise<WatchIdentificationAttributes> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${WATCH_VISION_MODEL}:generateContent?key=${apiKey}`;

  // High media resolution greatly improves reading of tiny reference numbers and
  // engravings. Send a tuned request first; if the model rejects an optional
  // tuning field, retry once with a plain request so identification never breaks.
  const tunedPart: GeminiPart = {
    inline_data: { mime_type: mimeType, data: imageBase64 },
    media_resolution: { level: 'media_resolution_high' },
  };
  const plainPart: GeminiPart = { inline_data: { mime_type: mimeType, data: imageBase64 } };

  async function call(body: unknown): Promise<Response> {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  let res = await call(buildRequestBody(WATCH_IDENTIFY_PROMPT, tunedPart, true));
  if (res.status === 400) {
    res = await call(buildRequestBody(WATCH_IDENTIFY_PROMPT, plainPart, false));
  }

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Vision API failed (${res.status}). Check your Gemini API key. ${body.slice(0, 120)}`);
  }

  const body = (await res.json()) as GeminiResponse;
  const text = body.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? '')
    .join('')
    .trim();
  if (!text) {
    throw new Error('Vision API returned no analysis.');
  }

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
  apiKey: string,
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

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${WATCH_VISION_MODEL}:generateContent?key=${apiKey}`;
  const prompt = buildEnrichPrompt(confirmed);
  const tunedPart: GeminiPart = {
    inline_data: { mime_type: mimeType, data: imageBase64 },
    media_resolution: { level: 'media_resolution_high' },
  };
  const plainPart: GeminiPart = { inline_data: { mime_type: mimeType, data: imageBase64 } };

  async function call(body: unknown): Promise<Response> {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  try {
    let res = await call(buildRequestBody(prompt, tunedPart, true));
    if (res.status === 400) {
      res = await call(buildRequestBody(prompt, plainPart, false));
    }
    if (!res.ok) return fallback;

    const body = (await res.json()) as GeminiResponse;
    const text = body.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim();
    if (!text) return fallback;

    return parseEnrichedAttributes(text, confirmed);
  } catch {
    return fallback;
  }
}

export function getGeminiApiKey(): string | null {
  const key = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim();
  return key || null;
}

export function canSubmitToCatalog(attributes: WatchIdentificationAttributes): boolean {
  return Boolean(attributes.brand?.trim() && attributes.model?.trim());
}
