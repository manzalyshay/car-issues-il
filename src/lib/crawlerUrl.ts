/**
 * Query parameters that only change what a visitor sees first, never which page it is:
 *  - `clang=1` stores the language choice (any path),
 *  - `tab=recalls` opens a tab on a car page.
 * Google indexed these URLs next to the clean ones (Search Console, 20 Nov - 20 Dec 2026:
 * 5,659 impressions on ?clang=, 151 on ?tab=), so crawlers are sent to the clean URL.
 *
 * Returns the cleaned query string ('' or '?a=b'), or null when there is nothing to strip.
 */
export function crawlerCleanSearch(pathname: string, search: string): string | null {
  const params = new URLSearchParams(search);
  const drop = ['clang', ...(pathname.startsWith('/cars/') ? ['tab'] : [])].filter((p) => params.has(p));
  if (drop.length === 0) return null;
  drop.forEach((p) => params.delete(p));
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}
