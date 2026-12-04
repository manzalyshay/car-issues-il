/**
 * Shekels per US dollar for the English site's prices.
 *
 * getUsdRate() returns the Bank of Israel representative rate (refreshed every 6 hours,
 * kept in the edge cache and in memory). If the Bank of Israel can't be reached it keeps
 * using the last rate it saved (memory, then cron_state in D1), and only falls back to
 * FALLBACK_USD_RATE when it never had one.
 * Client components read the same rate with useUsdRate() (src/lib/usdRateContext.tsx),
 * which the root layout provides.
 */

/** Used only when the Bank of Israel rate is unavailable. */
export const FALLBACK_USD_RATE = 3.3;

import { getState, setState } from './cronRuns';

const STATE_KEY = 'usd-ils-rate';
const BOI_URL = 'https://boi.org.il/PublicApi/GetExchangeRate?key=USD';
const CACHE_KEY = 'https://fx-cache.carissues.internal/usd-ils-v1';
const TTL_S = 6 * 60 * 60;

let memo: { rate: number; at: number } | null = null;

const valid = (r: number) => Number.isFinite(r) && r > 2 && r < 6;

function edgeCache(): Cache | undefined {
  try {
    return typeof caches !== 'undefined' ? (caches as unknown as { default?: Cache }).default : undefined;
  } catch {
    return undefined;
  }
}

export async function getUsdRate(): Promise<number> {
  if (memo && Date.now() - memo.at < TTL_S * 1000) return memo.rate;
  const cache = edgeCache();

  try {
    const hit = await cache?.match(CACHE_KEY);
    if (hit) {
      const r = Number(await hit.text());
      if (valid(r)) { memo = { rate: r, at: Date.now() }; return r; }
    }
  } catch { /* fall through to the Bank of Israel */ }

  try {
    const res = await fetch(BOI_URL, { signal: AbortSignal.timeout(4000) });
    const body = await res.json() as { currentExchangeRate?: number | string };
    const r = Number(body.currentExchangeRate);
    if (res.ok && valid(r)) {
      memo = { rate: r, at: Date.now() };
      await cache?.put(CACHE_KEY, new Response(String(r), { headers: { 'Cache-Control': `max-age=${TTL_S}` } })).catch(() => {});
      await setState(STATE_KEY, String(r)).catch(() => {});
      return r;
    }
  } catch { /* keep the last known rate */ }

  if (memo) return memo.rate;
  // Bank of Israel unreachable on a fresh instance: the last rate we saved
  const saved = Number(await getState(STATE_KEY).catch(() => null));
  return valid(saved) ? saved : FALLBACK_USD_RATE;
}

/** "$260K"-style short price from shekels. */
export function usdK(ils: number, rate: number): string {
  return `$${Math.round(ils / rate / 1000)}K`;
}

/** Whole dollars from shekels. */
export function toUsd(ils: number, rate: number): number {
  return Math.round(ils / rate);
}
