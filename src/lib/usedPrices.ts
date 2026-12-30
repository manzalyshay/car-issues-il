import { dbAll } from './db';

/** Fewer listings than this say too little about a model year to show a price. */
const MIN_ADS = 10;

export interface UsedPriceStat {
  year: number;
  ads: number;
  median_ils: number;
  p25_ils: number;
  p75_ils: number;
  collected_at: string;
}

/** Median asking prices from real listings (table used_price_stats), newest model year first. */
export async function getUsedPrices(makeSlug: string, modelSlug: string, year?: number): Promise<UsedPriceStat[]> {
  const rows = await dbAll<UsedPriceStat>(
    `SELECT year, ads, median_ils, p25_ils, p75_ils, collected_at FROM used_price_stats
     WHERE make_slug = ? AND model_slug = ? AND ads >= ? ORDER BY year DESC`,
    makeSlug, modelSlug, MIN_ADS,
  ).catch(() => [] as UsedPriceStat[]);
  return year === undefined ? rows : rows.filter((r) => r.year === year);
}
