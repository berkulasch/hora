export type WatchApiModel = {
  brand: string;
  reference_number: string;
  model: string;
  movement: string;
  year_of_production?: string;
  case_material?: string;
  case_diameter?: string;
  description?: string;
  last_updated?: string;
};

export type WatchApiModelSearchResponse = {
  meta?: { results?: number };
  data: WatchApiModel[];
};

export type WatchApiPricePoint = {
  date: string;
  price: number;
};

export type WatchApiReferencePriceHistoryResponse = {
  meta?: { brand?: string; reference_number?: string };
  data: WatchApiPricePoint[];
};

export type WatchApiErrorResponse = {
  error?: { code?: string; message?: string };
};
