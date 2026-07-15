import { WatchIdentificationAttributes } from '@/types';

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
  "powerReserve": number | null,
  "description": string | null,
  "categories": string[],
  "complications": string[],
  "confidence": number,
  "notes": string | null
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
- powerReserve: power reserve in hours if known for the model/caliber; otherwise null.
- categories: choose only from Dive, Dress, Chronograph, GMT, Field, Pilot, Racing, Moonphase, Worldtimer.
- complications: lowercase feature list, e.g. "date", "chronograph", "gmt", "dive bezel", "moonphase".
- description: one concise catalog-style sentence.
- confidence: calibrated 0.0-1.0 for brand + model/reference together. Use >=0.85 only when brand AND model/reference are clearly established; 0.5-0.8 when brand is clear but the exact reference is inferred; <0.4 when mostly guessing.
- notes: brief note on the specific visual/textual evidence you used.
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
    powerReserve: parseOptionalNumber(parsed.powerReserve),
    description: parseOptionalString(parsed.description),
    categories,
    complications,
    confidence:
      typeof parsed.confidence === 'number'
        ? Math.min(1, Math.max(0, parsed.confidence))
        : 0.5,
    notes: parseOptionalString(parsed.notes),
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

export function getGeminiApiKey(): string | null {
  const key = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim();
  return key || null;
}

export function canSubmitToCatalog(attributes: WatchIdentificationAttributes): boolean {
  return Boolean(attributes.brand?.trim() && attributes.model?.trim());
}

// ─── Reference-number correction pass ───────────────────────────────────────
// Lets the owner type in the exact reference from the case back / bracelet
// clasp when the first visual guess is wrong, and has Gemini re-derive the
// structured attributes with that reference taking priority over the guess.

export type ReferenceVerificationStatus = 'confirmed' | 'inconsistent' | 'unverifiable';

export type ReferenceRefinementOutcome = {
  attributes: WatchIdentificationAttributes;
  status: ReferenceVerificationStatus;
};

function buildRefinePrompt(
  referenceNumber: string,
  previous: WatchIdentificationAttributes,
): string {
  return `You are a master horologist correcting an earlier watch identification using a reference number the owner has typed in from their own watch (case back or bracelet/strap clasp).

Your FIRST visual guess for this photo was:
- Brand: ${previous.brand ?? 'unknown'}
- Collection: ${previous.collection ?? 'unknown'}
- Model: ${previous.model ?? 'unknown'}
- Reference: ${previous.reference ?? 'unknown'}

The owner has now entered this exact reference number: "${referenceNumber}"

RULE: the entered reference number takes priority over your first visual guess. If it identifies a specific, known production watch, use THAT model's real specifications even where they differ from your first guess (including a different brand, if the reference points to one). Only fall back to the photo's visual evidence for details the reference alone doesn't pin down (e.g. a dial-color variant shared across a reference).

Work in order:
1. Decide whether "${referenceNumber}" is a real, recognizable reference number for a production watch.
2. If recognizable, look at the photo again and judge whether what's visible (case shape, dial layout, bezel, bracelet/strap) is broadly consistent with that reference's known configuration.
3. Produce corrected structured data reflecting the reference, not your first guess.

Return ONLY valid JSON (no markdown, no commentary) with EXACTLY these fields:
{
  "verificationStatus": "confirmed" | "inconsistent" | "unverifiable",
  "brand": string | null,
  "collection": string | null,
  "model": string | null,
  "reference": string | null,
  "movementType": string | null,
  "diameter": number | null,
  "dialColor": string | null,
  "caseMaterial": string | null,
  "bezelType": string | null,
  "bracelet": string | null,
  "waterResistance": number | null,
  "powerReserve": number | null,
  "notes": string | null
}

verificationStatus rules:
- "unverifiable": "${referenceNumber}" is not a reference number you can identify at all (unrecognized format, or no known watch uses it). In this case set reference to the entered text and leave every other field exactly as the first guess above.
- "inconsistent": the reference IS a real, known reference, but what's visible in the photo does not clearly match its known appearance. Still return the corrected data for that reference's actual specification.
- "confirmed": the reference is real and the photo is consistent with (or does not contradict) it.

reference: when recognizable, normalize to the reference's standard published form; when unverifiable, return exactly what the owner typed.
Use null (not empty strings) for fields you don't know. Output must be a single JSON object.`;
}

function parseRefinedAttributes(
  raw: string,
  previous: WatchIdentificationAttributes,
): ReferenceRefinementOutcome {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '');

  const parsed = JSON.parse(cleaned) as Record<string, unknown>;
  const status: ReferenceVerificationStatus =
    parsed.verificationStatus === 'confirmed' ||
    parsed.verificationStatus === 'inconsistent' ||
    parsed.verificationStatus === 'unverifiable'
      ? parsed.verificationStatus
      : 'unverifiable';

  if (status === 'unverifiable') {
    return { attributes: previous, status };
  }

  const attributes: WatchIdentificationAttributes = {
    ...previous,
    brand: parseOptionalString(parsed.brand) ?? previous.brand ?? null,
    collection: parseOptionalString(parsed.collection) ?? previous.collection ?? null,
    model: parseOptionalString(parsed.model) ?? previous.model ?? null,
    reference: parseOptionalString(parsed.reference) ?? previous.reference ?? null,
    movementType: parseOptionalString(parsed.movementType) ?? previous.movementType ?? null,
    diameter: parseOptionalNumber(parsed.diameter) ?? previous.diameter ?? null,
    dialColor: parseOptionalString(parsed.dialColor) ?? previous.dialColor ?? null,
    caseMaterial: parseOptionalString(parsed.caseMaterial) ?? previous.caseMaterial ?? null,
    bezelType: parseOptionalString(parsed.bezelType) ?? previous.bezelType ?? null,
    bracelet: parseOptionalString(parsed.bracelet) ?? previous.bracelet ?? null,
    waterResistance: parseOptionalNumber(parsed.waterResistance) ?? previous.waterResistance ?? null,
    powerReserve: parseOptionalNumber(parsed.powerReserve) ?? previous.powerReserve ?? null,
    notes: parseOptionalString(parsed.notes) ?? previous.notes ?? null,
  };
  return { attributes, status };
}

export async function refineWatchAttributesByReference(
  apiKey: string,
  imageBase64: string,
  mimeType: string,
  referenceNumber: string,
  previousAttributes: WatchIdentificationAttributes,
): Promise<ReferenceRefinementOutcome> {
  const prompt = buildRefinePrompt(referenceNumber, previousAttributes);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${WATCH_VISION_MODEL}:generateContent?key=${apiKey}`;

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

  let res = await call(buildRequestBody(prompt, tunedPart, true));
  if (res.status === 400) {
    res = await call(buildRequestBody(prompt, plainPart, false));
  }

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Vision API failed (${res.status}). ${body.slice(0, 120)}`);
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
    return parseRefinedAttributes(text, previousAttributes);
  } catch {
    throw new Error('Could not parse the corrected watch details.');
  }
}
