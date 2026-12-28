'use client';

import NextLink from 'next/link';
import type { ComponentProps } from 'react';
import { useLocale } from '@/lib/localeContext';
import { localHref } from '@/lib/i18n';

/**
 * next/link that stays in the current language: on the Russian site '/cars/toyota' links to
 * '/ru/cars/toyota'. On the Hebrew and English sites (host-based) the href is unchanged.
 * Use it instead of next/link in every page and component shared with /ru. A link that must
 * leave the Russian site (the language switch) uses next/link.
 */
export default function LocaleLink({ href, ...props }: ComponentProps<typeof NextLink>) {
  const { locale } = useLocale();
  return <NextLink {...props} href={typeof href === 'string' ? localHref(locale, href) : href} />;
}
