/** Server side of tr() (see src/lib/ru/makeTr.ts). Client components use useLocale().tr. */
import { getHostLocale } from './hostLocale';
import type { Locale } from './translations';
import { makeTr, type Tr } from './ru/makeTr';
import { RU_STRINGS } from './ru/strings';

export function trFor(locale: Locale): Tr {
  return makeTr(locale === 'ru' ? RU_STRINGS : null);
}

export async function getTr(): Promise<Tr> {
  return trFor(await getHostLocale());
}
