import { headers } from 'next/headers';
import { cookies } from 'next/headers';
import type { Locale } from './translations';

/** Page language: Russian under /ru (the middleware sets x-locale), otherwise by host. */
export async function getHostLocale(): Promise<Locale> {
  const h = await headers();
  const host = h.get('host') ?? '';
  // Known production domains override everything
  if (host === 'carissues.net' || host === 'www.carissues.net' || host.startsWith('en.')) return 'en';
  if (h.get('x-locale') === 'ru') return 'ru';
  if (host === 'carissues.co.il' || host === 'www.carissues.co.il') return 'he';
  // Unknown host (localhost/dev) - respect the clang preference cookie
  const pref = (await cookies()).get('clang')?.value;
  if (pref === 'en') return 'en';
  if (pref === 'he') return 'he';
  return 'he'; // default
}

/** Prefix of page URLs in this language, so `${getBaseUrl(l)}/cars` is the page itself. */
export function getBaseUrl(locale: Locale) {
  return locale === 'en' ? 'https://en.carissues.co.il'
    : locale === 'ru' ? 'https://carissues.co.il/ru'
    : 'https://carissues.co.il';
}
