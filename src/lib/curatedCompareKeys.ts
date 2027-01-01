import { COMPARE_PAIR_CLICKS } from '../data/top-compare-pairs.ts';
import { SEARCHED_COMPARE_PAIRS } from '../data/searched-compare-pairs.ts';
import { NET_ORGANIC_COMPARE_PAIRS } from '../data/net-organic-compare-pairs.ts';

/**
 * Compare pairs that are always indexable, whatever their category or price: every pair with
 * Search Console clicks, searched "X vs Y" pairs, and pairs with organic English visits.
 *
 * All clicked pairs count, not only the top 30: on 2027-01-01, 33 pairs that had earned clicks
 * (Sportage vs CX-5, Santa Fe vs Sorento) were served noindex because their price ratio or
 * category failed the general rule in seoIndexing.ts.
 * Keys are `make/model|make/model`, sorted.
 */
export const CURATED_COMPARE_KEYS: ReadonlySet<string> = new Set(
  [...COMPARE_PAIR_CLICKS, ...SEARCHED_COMPARE_PAIRS, ...NET_ORGANIC_COMPARE_PAIRS]
    .map(([a, b]) => [a, b].sort().join('|')),
);
