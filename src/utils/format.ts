export function formatUsd(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '$0';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatPrice(amount: number | null | undefined, currency = 'USD'): string {
  if (amount == null || !Number.isFinite(amount) || amount <= 0) return '$0';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Estimated values are always shown as a band, never one exact figure: the
 * catalog and AI prices are estimates and can be off, so the range carries
 * that uncertainty. ±15%, rounded outward to a step that suits the size of
 * the number ($25–35, $110–150, $8,300–11,300).
 */
const ESTIMATE_SPREAD = 0.15;

function rangeStep(n: number): number {
  if (n < 100) return 5;
  if (n < 1_000) return 10;
  if (n < 5_000) return 50;
  if (n < 20_000) return 100;
  if (n < 100_000) return 500;
  return 1_000;
}

export function estimateRange(value: number): { low: number; high: number } | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  const step = rangeStep(value);
  const low = Math.max(step, Math.floor((value * (1 - ESTIMATE_SPREAD)) / step) * step);
  const high = Math.max(low + step, Math.ceil((value * (1 + ESTIMATE_SPREAD)) / step) * step);
  return { low, high };
}

/** "$110–150": an estimated value as a range. "$0" when unknown. */
export function formatPriceRange(value: number | null | undefined, currency = 'USD'): string {
  const r = value == null ? null : estimateRange(value);
  if (!r) return '$0';
  const withSymbol = new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 });
  const plain = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  return `${withSymbol.format(r.low)}–${plain.format(r.high)}`;
}

/** "$1.1K–1.4K": the same range, short enough for a tight label. */
export function formatCompactPriceRange(value: number | null | undefined): string {
  const r = value == null ? null : estimateRange(value);
  if (!r) return '$0';
  const short = (n: number) =>
    n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}M` : n >= 1_000 ? `${+(n / 1_000).toFixed(1)}K` : `${Math.round(n)}`;
  return `$${short(r.low)}–${short(r.high)}`;
}

/** A rating out of 10: one decimal, but a whole number drops the ".0" (10, not 10.0). */
export function formatRating(n: number): string {
  return n.toFixed(1).replace(/\.0$/, '');
}
