/**
 * Per-model EV figures for the electric-cars hub (/cars/category/electric): the cheapest
 * verified Israeli list price, WLTP range and battery size, taken from the model's latest
 * model year of Israeli electric trims. Range and battery live in the auto.co.il equipment
 * table stored in car_trims.features (see src/lib/autoCoilFeatures.ts).
 */
import { cache } from 'react';
import { dbAll } from './db';
import { EV_RANGE_KEY, BATTERY_KEY } from './autoCoilFeatures';

export interface EvModelStats {
  makeSlug: string;
  modelSlug: string;
  /** Latest model year with an Israeli electric trim. */
  latestYear: number | null;
  /** Lowest verified list price (ILS) among that year's electric trims. */
  priceFrom: number | null;
  rangeMinKm: number | null;
  rangeMaxKm: number | null;
  batteryMaxKwh: number | null;
  /** True when the model is sold in Israel only as an EV (no petrol/hybrid/diesel trims). */
  evOnly: boolean;
}

const SQL = `
WITH t AS (
  SELECT make_slug, model_slug, model_year,
         CASE WHEN price_source IS NOT NULL THEN price_ils END AS price,
         CAST((SELECT value FROM json_each(features) WHERE key = ?1) AS REAL) AS rng,
         CAST((SELECT value FROM json_each(features) WHERE key = ?2) AS REAL) AS bat
  FROM car_trims
  WHERE engine_type = 'electric' AND is_israel = 1
),
latest AS (SELECT make_slug, model_slug, MAX(model_year) AS y FROM t GROUP BY make_slug, model_slug),
other AS (
  SELECT make_slug, model_slug, COUNT(*) AS n FROM car_trims
  WHERE is_israel = 1 AND (engine_type IS NULL OR engine_type <> 'electric')
  GROUP BY make_slug, model_slug
)
SELECT t.make_slug, t.model_slug, l.y AS latest_year,
       MIN(t.price) AS price_from,
       MIN(CASE WHEN t.rng BETWEEN 20 AND 1200 THEN t.rng END) AS range_min,
       MAX(CASE WHEN t.rng BETWEEN 20 AND 1200 THEN t.rng END) AS range_max,
       MAX(CASE WHEN t.bat BETWEEN 5 AND 250 THEN t.bat END) AS battery_max,
       COALESCE(o.n, 0) AS other_trims
FROM t
JOIN latest l ON l.make_slug = t.make_slug AND l.model_slug = t.model_slug
LEFT JOIN other o ON o.make_slug = t.make_slug AND o.model_slug = t.model_slug
WHERE t.model_year IS l.y
GROUP BY t.make_slug, t.model_slug`;

type Row = {
  make_slug: string; model_slug: string; latest_year: number | null; price_from: number | null;
  range_min: number | null; range_max: number | null; battery_max: number | null; other_trims: number;
};

/** Deduped per request: generateMetadata and the page both use it. */
export const getEvModelStats = cache(async (): Promise<Map<string, EvModelStats>> => {
  const rows = await dbAll<Row>(SQL, EV_RANGE_KEY, BATTERY_KEY);
  const out = new Map<string, EvModelStats>();
  for (const r of rows) {
    out.set(`${r.make_slug}/${r.model_slug}`, {
      makeSlug: r.make_slug,
      modelSlug: r.model_slug,
      latestYear: r.latest_year,
      priceFrom: r.price_from,
      rangeMinKm: r.range_min,
      rangeMaxKm: r.range_max,
      batteryMaxKwh: r.battery_max,
      evOnly: r.other_trims === 0,
    });
  }
  return out;
});

/** On sale now: a recent model year and a verified price. */
export function isCurrentEv(s: EvModelStats, thisYear: number): boolean {
  return s.priceFrom != null && s.latestYear != null && s.latestYear >= thisYear - 1;
}
