import type { Watch } from '@/types';

/**
 * A watch's estimated value: the catalog market price, then the retail price
 * (MSRP). Null when neither is known. The owner's own purchase price is
 * deliberately not used, so every shelf is valued the same way.
 */
export function watchMarketValue(watch: Watch): number | null {
  const market = watch.price.marketPriceUsd;
  if (market != null && market > 0) return market;
  const msrp = watch.price.msrp;
  if (msrp != null && msrp > 0) return msrp;
  return null;
}
