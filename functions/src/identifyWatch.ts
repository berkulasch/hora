import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import {
  buildSearchQuery,
  matchWatchesFromAttributes,
  type WatchAttributes,
} from './matchCatalog';
import type { WatchResult } from './mapWatch';
import { assertRateLimit } from './rateLimit';

const geminiApiKey = defineSecret('GEMINI_API_KEY');
const watchApiToken = defineSecret('THEWATCHAPI_API_TOKEN');

// Free-tier eligible Flash model (gemini-2.0-flash was shut down 2026-06-01).
// Upgrade to 'gemini-3.5-flash' (paid tier) for best accuracy at higher volume.
const WATCH_VISION_MODEL = 'gemini-3-flash-preview';

const IDENTIFY_PROMPT = `You are a master horologist and professional watch appraiser. Identify the wristwatch in this image as precisely as possible.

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
  "complications": string[],
  "confidence": number,
  "notes": string | null
}

Field rules:
- brand: manufacturer name (e.g. "Rolex", "Omega", "Seiko"). Null only if genuinely unreadable.
- model: specific model name if readable.
- reference: exact reference number ONLY if you can read it or are highly confident from the configuration; otherwise null.
- collection: watch line/family if identifiable (e.g. "Submariner", "Speedmaster").
- confidence: calibrated 0.0-1.0 for brand + model/reference together. Use >=0.85 only when brand AND model/reference are clearly established; 0.5-0.8 when brand is clear but the exact reference is inferred; <0.4 when mostly guessing.
- complications: lowercase feature list, e.g. "date", "chronograph", "gmt", "dive bezel".
- notes: brief note on the specific visual/textual evidence you used.
- Use null (not empty strings) for unknown fields. Return only JSON, no markdown.`;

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

function parseAttributes(raw: string): WatchAttributes {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '');

  const parsed = JSON.parse(cleaned) as Record<string, unknown>;
  const complications = Array.isArray(parsed.complications)
    ? parsed.complications.map(String)
    : [];

  return {
    brand: typeof parsed.brand === 'string' ? parsed.brand : null,
    model: typeof parsed.model === 'string' ? parsed.model : null,
    reference: typeof parsed.reference === 'string' ? parsed.reference : null,
    collection: typeof parsed.collection === 'string' ? parsed.collection : null,
    dialColor: typeof parsed.dialColor === 'string' ? parsed.dialColor : null,
    caseMaterial: typeof parsed.caseMaterial === 'string' ? parsed.caseMaterial : null,
    bezelType: typeof parsed.bezelType === 'string' ? parsed.bezelType : null,
    complications,
    confidence:
      typeof parsed.confidence === 'number'
        ? Math.min(1, Math.max(0, parsed.confidence))
        : 0.5,
    notes: typeof parsed.notes === 'string' ? parsed.notes : null,
  };
}

async function extractAttributesFromImage(
  apiKey: string,
  imageBase64: string,
  mimeType: string,
): Promise<WatchAttributes> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${WATCH_VISION_MODEL}:generateContent?key=${apiKey}`;

  // High media resolution greatly improves reading of tiny reference numbers and
  // engravings. Send a tuned request first; if the model rejects an optional
  // tuning field, retry once with a plain request so identification never breaks.
  const tunedPart: GeminiPart = {
    inline_data: { mime_type: mimeType, data: imageBase64 },
    media_resolution: { level: 'media_resolution_high' },
  };
  const plainPart: GeminiPart = { inline_data: { mime_type: mimeType, data: imageBase64 } };

  const call = (reqBody: unknown) =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reqBody),
    });

  let res = await call(buildRequestBody(IDENTIFY_PROMPT, tunedPart, true));
  if (res.status === 400) {
    res = await call(buildRequestBody(IDENTIFY_PROMPT, plainPart, false));
  }

  if (!res.ok) {
    const body = await res.text();
    throw new HttpsError('internal', `Vision API failed (${res.status}): ${body.slice(0, 200)}`);
  }

  const body = (await res.json()) as GeminiResponse;
  const text = body.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? '')
    .join('')
    .trim();
  if (!text) {
    throw new HttpsError('internal', 'Vision API returned no analysis.');
  }

  try {
    return parseAttributes(text);
  } catch {
    throw new HttpsError('internal', 'Could not parse watch attributes from the image.');
  }
}

export type IdentifyWatchResponse = {
  attributes: WatchAttributes;
  searchQuery: string;
  matches: WatchResult[];
};

export const identifyWatchFromPhoto = onCall(
  {
    secrets: [geminiApiKey, watchApiToken],
    region: 'us-central1',
    timeoutSeconds: 60,
    memory: '512MiB',
  },
  async (request): Promise<IdentifyWatchResponse> => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Sign in to identify watches from photos.');
    }

    const imageBase64 = request.data?.imageBase64?.trim() ?? '';
    const mimeType = request.data?.mimeType?.trim() || 'image/jpeg';

    if (!imageBase64) {
      throw new HttpsError('invalid-argument', 'A watch photo is required.');
    }

    if (imageBase64.length > 8_000_000) {
      throw new HttpsError('invalid-argument', 'Image is too large. Use a photo under 6 MB.');
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];
    if (!allowedTypes.includes(mimeType)) {
      throw new HttpsError('invalid-argument', 'Unsupported image type.');
    }

    await assertRateLimit(request.auth.uid, 'identifyWatchFromPhoto', 10);

    const geminiKey = geminiApiKey.value();
    if (!geminiKey) {
      throw new HttpsError(
        'failed-precondition',
        'Watch identification is not configured. Set the GEMINI_API_KEY secret.',
      );
    }

    const attributes = await extractAttributesFromImage(geminiKey, imageBase64, mimeType);
    const searchQuery = buildSearchQuery(attributes);
    const token = watchApiToken.value() || undefined;
    const matches = await matchWatchesFromAttributes(attributes, token);

    return { attributes, searchQuery, matches };
  },
);
