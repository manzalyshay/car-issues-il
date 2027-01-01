/**
 * Current Israeli list prices of every model at once, for lists of models (make pages, the
 * Chinese-cars page). Sourced prices of the newest priced model year only, and only when that
 * year is this year's or last year's: an older one is no longer a current price.
 */
import { cache } from 'react';
import { dbAll } from './db';
import { VERIFIED_PRICE_SQL } from './trimSpecsDb';

export interface ListPrice {
  price: number;
  year: number;
  /** Engine types among the priced trims: petrol, hybrid, phev, electric, diesel. */
  engines: string[];
}

/** Keyed "make/model". Empty when D1 is unavailable: prices are an extra, never a reason to fail. */
export const getIsraelListPrices = cache(async (): Promise<Map<string, ListPrice>> => {
  const rows = await dbAll<{ k: string; y: number; price: number; engines: string | null }>(
    `WITH t AS (
       SELECT make_slug || '/' || model_slug AS k, model_year AS y, engine_type, ${VERIFIED_PRICE_SQL} AS price
       FROM car_trims WHERE is_israel = 1 AND model_year IS NOT NULL
     ), priced AS (SELECT * FROM t WHERE price >= 20000),
     latest AS (SELECT k, MAX(y) AS y FROM priced GROUP BY k)
     SELECT p.k, p.y, MIN(p.price) AS price, GROUP_CONCAT(DISTINCT p.engine_type) AS engines
     FROM priced p JOIN latest l ON l.k = p.k AND l.y = p.y
     WHERE p.y >= ? GROUP BY p.k, p.y`,
    new Date().getFullYear() - 1,
  ).catch(() => []);
  return new Map(rows.map((r) => [r.k, { price: r.price, year: r.y, engines: (r.engines ?? '').split(',').filter(Boolean) }]));
});
