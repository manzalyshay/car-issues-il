/**
 * Small helpers for components shared by all three site languages.
 *
 * - he: carissues.co.il (Hebrew, RTL, Hebrew data fields)
 * - en: carissues.net (English, LTR, English data fields)
 * - ru: carissues.co.il/ru (Russian, LTR, English data fields: Latin model names)
 *
 * Text goes through pick(locale, { he, en, ru }) so TypeScript requires all three, instead
 * of `isEn ? en : he` ternaries that silently show Hebrew on Russian pages. Data and layout
 * decisions use `locale === 'he'` (Hebrew data, RTL) explicitly.
 */
import type { Locale } from './translations';

export type { Locale };
export type Tri<T = string> = { he: T; en: T; ru: T };

export function pick<T>(locale: Locale, v: Tri<T>): T {
  return v[locale];
}

// Site paths with no Russian version: tools for the site's staff, and files.
const NO_RU = /^\/(admin|api|auth|embed|ar|og|_next)(\/|$)|\.[a-z0-9]{2,5}$/i;

/** Does this site path have a Russian page under /ru? Every public page does. */
export function hasRuPage(path: string): boolean {
  const p = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  return !NO_RU.test(p);
}

/**
 * The URL of a site page in the current language. The Russian site has its own /ru URLs;
 * he/en are host-based, so paths are unchanged there.
 */
export function localHref(locale: Locale, path: string): string {
  if (locale !== 'ru' || !path.startsWith('/') || path === '/ru' || /^\/ru[/?#]/.test(path)) return path;
  if (!hasRuPage(path)) return path;
  const rest = path.match(/[?#].*$/)?.[0] ?? '';
  const base = path.slice(0, path.length - rest.length).replace(/\/+$/, '');
  if (base === '') return `/ru${rest}`;
  const m = base.match(/^\/cars\/compare\/([^/]+\/[^/]+)\/([^/]+\/[^/]+)$/);
  if (m) {
    const [c1, c2] = [m[1], m[2]].sort();
    return `/ru/cars/compare/${c1}/${c2}${rest}`;
  }
  return `/ru${base}${rest}`;
}
