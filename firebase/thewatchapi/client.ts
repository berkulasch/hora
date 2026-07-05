import type {
  WatchApiErrorResponse,
  WatchApiModelSearchResponse,
  WatchApiReferencePriceHistoryResponse,
} from './types';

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

export class TheWatchApiClient {
  constructor(private readonly apiToken: string) {}

  private async get<T>(path: string, params: Record<string, string | undefined>): Promise<T> {
    const url = new URL(`${BASE_URL}${path}`);
    url.searchParams.set('api_token', this.apiToken);
    for (const [key, value] of Object.entries(params)) {
      if (value != null && value !== '') url.searchParams.set(key, value);
    }

    const res = await fetch(url.toString());
    const body = (await res.json()) as T & WatchApiErrorResponse;

    if (!res.ok) {
      throw new WatchApiError(
        body.error?.message ?? `Watch API request failed (${res.status})`,
        res.status,
        body.error?.code,
      );
    }

    return body;
  }

  /** Search models (HIGH USAGE — debounce in UI). */
  searchModels(
    search: string,
    options?: {
      brand?: string;
      searchAttributes?: string;
    },
  ) {
    return this.get<WatchApiModelSearchResponse>('/model/search', {
      search,
      search_attributes: options?.searchAttributes ?? 'brand,model,reference_number',
      brand: options?.brand,
    });
  }

  /** Latest market price (USD) from reference price history. */
  async getLatestReferencePriceUsd(referenceNumber: string): Promise<number | null> {
    const body = await this.get<WatchApiReferencePriceHistoryResponse>(
      '/reference/price/history',
      {
        reference_number: referenceNumber,
        date_from: daysAgoIso(30),
      },
    );

    if (!body.data?.length) return null;

    const latest = [...body.data].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    )[0];

    return latest?.price ?? null;
  }
}

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
