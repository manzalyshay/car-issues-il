// English lives on en.carissues.co.il. carissues.net used to be the English host, but
// Google kept ranking the en.carissues.co.il URLs (positions 5-8 for queries like
// "kia sportage review", ~5,000 impressions in the 28 days to 2026-11-26) while
// carissues.net itself got 497 impressions and 5 clicks. The .co.il domain carries the
// ranking, so English moved back onto it (2026-11-29) and carissues.net 301s there.

export const EN_HOST = 'en.carissues.co.il';
const LEGACY_EN_HOSTS = new Set(['carissues.net', 'www.carissues.net', 'www.en.carissues.co.il']);

/**
 * Where a request on a legacy host should go, or null if the host is not legacy.
 * /ru lives only on carissues.co.il, so it goes there directly (no double redirect).
 */
export function legacyHostRedirect(host: string, pathname: string, search: string): string | null {
  const h = host.toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  if (!LEGACY_EN_HOSTS.has(h)) return null;
  const target = pathname === '/ru' || pathname.startsWith('/ru/') ? 'carissues.co.il' : EN_HOST;
  return `https://${target}${pathname}${search}`;
}
