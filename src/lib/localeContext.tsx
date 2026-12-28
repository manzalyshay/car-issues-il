'use client';

import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { translations } from './translations';
import { uiStrings } from './translationsAll';
import type { Locale, Translations } from './translations';
import { makeTr, type RuStrings, type Tr } from './ru/makeTr';

/**
 * The Russian strings for tr(). The root layout provides them on /ru pages only (RuStringsLoader), so visitors of the
 * Hebrew and English sites never download the dictionary.
 */
export const RuStringsContext = createContext<RuStrings | null>(null);

// Domains that force a specific locale - users switch by navigating to the other domain
const EN_DOMAINS = ['carissues.net', 'en.carissues.co.il'];
const HE_DOMAINS = ['carissues.co.il', 'www.carissues.co.il'];

export const EN_SITE = 'https://en.carissues.co.il';
export const HE_SITE = 'https://carissues.co.il';

function detectDomainLocale(): Locale | null {
  if (typeof window === 'undefined') return null;
  const host = window.location.hostname;
  if (EN_DOMAINS.some(d => host === d || host.endsWith('.' + d))) return 'en';
  if (HE_DOMAINS.some(d => host === d)) return 'he';
  return null;
}

interface LocaleContextType {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: Translations;
  dir: 'rtl' | 'ltr';
  isDomainLocked: boolean; // true when domain forces the locale
}

const LocaleContext = createContext<LocaleContextType>({
  locale: 'he',
  setLocale: () => {},
  t: translations.he as Translations,
  dir: 'rtl',
  isDomainLocked: false,
});

export function LocaleProvider({ children, initialLocale, arabic = false }: {
  children: React.ReactNode;
  initialLocale?: Locale;
  /** The Arabic pilot (/ar) has no Locale of its own: shared components fall back to English, right to left. */
  arabic?: boolean;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale ?? 'he');
  const [isDomainLocked, setIsDomainLocked] = useState(!!initialLocale);

  useEffect(() => {
    if (initialLocale) return; // server already determined locale - skip client detection
    const domainLocale = detectDomainLocale();
    if (domainLocale) {
      setLocaleState(domainLocale);
      setIsDomainLocked(true);
      return;
    }
    // Unknown host (localhost/dev) - read from localStorage and sync to cookie
    try {
      const stored = localStorage.getItem('locale') as Locale | null;
      if (stored === 'en' || stored === 'he') {
        document.cookie = `clang=${stored};path=/;max-age=31536000;samesite=lax`;
        setLocaleState(stored);
      }
    } catch {}
  }, []);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    try {
      localStorage.setItem('locale', l);
      document.cookie = `clang=${l};path=/;max-age=31536000;samesite=lax`;
    } catch {}
  }, []);

  const dir = locale === 'he' || arabic ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = arabic ? 'ar' : locale;
    document.documentElement.dir = dir;
    document.body.style.direction = dir;
  }, [locale, dir, arabic]);

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t: uiStrings(locale), dir, isDomainLocked }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextType & { tr: Tr } {
  const ctx = useContext(LocaleContext);
  const strings = useContext(RuStringsContext);
  return useMemo(() => ({ ...ctx, tr: makeTr(ctx.locale === 'ru' ? strings : null) }), [ctx, strings]);
}
