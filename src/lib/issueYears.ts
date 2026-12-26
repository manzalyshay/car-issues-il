/**
 * Model years a reported fault applies to, read from its English title - every title states
 * them at the source, e.g. "(2013-2019)", "(2017 On)", "(Recall In The UK, Built To July 2023)",
 * "(2015-2017, 2022 Builds)". null = the source gives no years.
 */
export interface YearSpan { from: number | null; to: number | null }

const YEAR = '(20[0-3]\\d)';
const SEASON = '(?:[A-Z][a-z]+ )?';

export function issueYears(title: string): YearSpan[] | null {
  // Remarks inside a dated title that do not change its years.
  let rest = title
    .replace(new RegExp(`Mostly Before ${YEAR}`, 'g'), '')
    .replace(new RegExp(`Improved After The ${YEAR} Facelift`, 'g'), '');
  const spans: YearSpan[] = [];
  const take = (re: string, span: (a: number, b: number) => YearSpan) => {
    rest = rest.replace(new RegExp(re, 'g'), (_, a, b) => { spans.push(span(Number(a), Number(b))); return ' '; });
  };
  take(`\\b${YEAR}\\s?-\\s?${SEASON}${YEAR}\\b`, (a, b) => ({ from: a, to: b }));
  take(`\\b${YEAR} (?:Onwards|On)\\b`, (a) => ({ from: a, to: null }));
  take(`\\b(?:To|Up To|Fixed|Revised|Redesigned) ${SEASON}${YEAR}\\b`, (a) => ({ from: null, to: a }));
  take(`\\b${YEAR}\\b`, (a) => ({ from: a, to: a }));
  return spans.length ? spans : null;
}

export function appliesToYear(spans: YearSpan[] | null, year: number): boolean {
  return !!spans?.some((s) => (s.from == null || year >= s.from) && (s.to == null || year <= s.to));
}
