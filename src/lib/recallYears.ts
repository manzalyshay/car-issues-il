import type { Recall } from '@/app/api/recalls/route';

/** A production window wider than this many years is too vague to place on a model-year chart. */
export const IL_MAX_SPAN = 6;

/**
 * Model years an Israeli recall notice applies to. Israeli notices carry a production
 * window, not a model year, so a notice counts once for every year in `covered` that
 * falls inside the window. Returns [] when the window is unknown or too wide.
 */
export function ilRecallYears(r: Pick<Recall, 'buildBegin' | 'buildEnd'>, covered: number[]): number[] {
  const b = parseInt((r.buildBegin || '').slice(0, 4));
  const e = parseInt((r.buildEnd || '').slice(0, 4));
  if (isNaN(b) || isNaN(e) || e < b || e - b + 1 > IL_MAX_SPAN) return [];
  return covered.filter(y => y >= b && y <= e);
}

/**
 * Model years a US recall applies to. One NHTSA campaign often covers several model years
 * (e.g. 2013-2016); `years` lists them, `year` is only the first one. Falls back to `year`.
 */
export function usRecallYears(r: Pick<Recall, 'year' | 'years'>): number[] {
  return r.years?.length ? r.years : r.year ? [r.year] : [];
}

/** "2016" or "2013-2016" (a campaign's model years are consecutive in practice). */
export function usYearLabel(r: Pick<Recall, 'year' | 'years'>): string {
  const ys = usRecallYears(r);
  if (!ys.length) return '';
  const lo = Math.min(...ys), hi = Math.max(...ys);
  return lo === hi ? String(lo) : `${lo}-${hi}`;
}

/** "2013,2014,2016" (recalls_cache_models.model_years) -> sorted numbers, optionally limited to a range. */
export function parseModelYears(s: string | null | undefined, range?: number[]): number[] {
  const ys = (s ?? '').split(',').map(x => parseInt(x)).filter(y => !isNaN(y));
  const lo = range?.length ? Math.min(...range) : -Infinity, hi = range?.length ? Math.max(...range) : Infinity;
  return [...new Set(ys)].filter(y => y >= lo && y <= hi).sort((a, b) => a - b);
}
