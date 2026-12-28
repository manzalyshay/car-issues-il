/**
 * Russian for text written inline in shared components.
 *
 * Shared pages keep `isEn ? tr('English text') : 'Hebrew text'`, where isEn means "not the
 * Hebrew page". On the English site tr() returns the English text; under /ru it returns the
 * Russian text from strings.ts. Values inside a template become {0}, {1}, ... in the key:
 *
 *   tr`${n} recalls in ${place}`  ->  key '{0} recalls in {1}'
 *
 * A Russian string can ask for a plural form of value i with {i|one|few|many}:
 *   '{0} {0|отзыв|отзыва|отзывов}'
 *
 * tests/ruStrings.test.mjs fails when a tr() string has no Russian translation.
 */
export type RuStrings = Record<string, string>;
export interface Tr {
  (text: string): string;
  (parts: TemplateStringsArray, ...values: unknown[]): string;
}

/** 0 = one (1, 21), 1 = few (2-4, 22-24), 2 = many (0, 5-20). */
export function pluralForm(n: number): 0 | 1 | 2 {
  const a = Math.abs(Math.trunc(n));
  if (a % 10 === 1 && a % 100 !== 11) return 0;
  if (a % 10 >= 2 && a % 10 <= 4 && (a % 100 < 12 || a % 100 > 14)) return 1;
  return 2;
}

export function fillTemplate(template: string, values: unknown[]): string {
  return template.replace(/\{(\d+)(?:\|([^{}|]*)\|([^{}|]*)\|([^{}|]*))?\}/g, (_, i, one, few, many) => {
    const v = values[Number(i)];
    if (one === undefined) return String(v ?? '');
    return [one, few, many][pluralForm(Number(String(v).replace(/[^\d.-]/g, '')))];
  });
}

/** `strings` is null on the English and Hebrew sites, where tr() returns its input. */
export function makeTr(strings: RuStrings | null): Tr {
  return ((text: string | TemplateStringsArray, ...values: unknown[]) => {
    if (typeof text === 'string') return strings?.[text] ?? text;
    const key = text.reduce((k, part, i) => (i === 0 ? part : `${k}{${i - 1}}${part}`), '');
    const ru = strings?.[key];
    return ru !== undefined ? fillTemplate(ru, values) : text.reduce((s, part, i) => (i === 0 ? part : `${s}${values[i - 1]}${part}`), '');
  }) as Tr;
}

/** True for the Russian tr(): its dictionary maps the number locale. */
export const isRuTr = (tr: Tr): boolean => tr('en-US') === 'ru-RU';

/** tr() for code that runs without a language context: the English text as written. */
export const enTr = makeTr(null);
