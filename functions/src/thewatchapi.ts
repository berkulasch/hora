type WatchApiModel = {
  brand: string;
  reference_number: string;
  model: string;
  movement: string;
  case_diameter?: string;
};

type WatchApiModelSearchResponse = {
  data: WatchApiModel[];
};

type WatchApiErrorResponse = {
  error?: { code?: string; message?: string };
};

const BASE_URL = 'https://api.thewatchapi.com/v1';

export class WatchApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'WatchApiError';
  }
}

export async function searchModels(
  apiToken: string,
  search: string,
  brand?: string,
): Promise<WatchApiModel[]> {
  const url = new URL(`${BASE_URL}/model/search`);
  url.searchParams.set('api_token', apiToken);
  url.searchParams.set('search', search);
  url.searchParams.set('search_attributes', 'brand,model,reference_number');
  if (brand) url.searchParams.set('brand', brand);

  const res = await fetch(url.toString());
  const body = (await res.json()) as WatchApiModelSearchResponse & WatchApiErrorResponse;

  if (!res.ok) {
    throw new WatchApiError(
      body.error?.message ?? `Watch API request failed (${res.status})`,
      res.status,
      body.error?.code,
    );
  }

  return body.data ?? [];
}

export type { WatchApiModel };
