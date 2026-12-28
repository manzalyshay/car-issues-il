'use client';

import { RuStringsContext } from '@/lib/localeContext';
import { RU_STRINGS } from '@/lib/ru/strings';

/** Gives client components under /ru the Russian text for useLocale().tr. */
export default function RuStringsProvider({ children }: { children: React.ReactNode }) {
  return <RuStringsContext.Provider value={RU_STRINGS}>{children}</RuStringsContext.Provider>;
}
