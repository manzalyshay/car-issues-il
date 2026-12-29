/**
 * Recalls for a model, shaped like the /api/recalls response, loaded on the server so
 * the problems tab is part of the page HTML instead of being fetched after a click.
 * Israeli notices (Hebrew site only) come first, then the cached US recalls. Both are
 * limited to the model years the site covers.
 */
import type { Recall } from '@/app/api/recalls/route';
import { getIsraeliRecalls, buildWindowOverlaps, IL_FAULT_TYPE_EN, IL_FIX_METHOD_EN } from './israeliRecallsDb';
import type { Locale } from './translations';
import { trFor } from './tr';
import { getRuMap } from './textTranslations';
import { getRecallsFromCache, cachedRecallYears } from './recallsDb';

/** Stored components can be a full NHTSA path ("A:B:C") - keep the most specific part. */
const lastSegment = (raw: string | null | undefined): string => {
  const parts = (raw ?? '').split(':');
  return parts[parts.length - 1].trim();
};

export async function getRecallsForPage(
  makeEn: string, modelEn: string, years: number[], locale: Locale,
): Promise<Recall[]> {
  const isEn = locale !== 'he';
  const [il, us] = await Promise.all([
    getIsraeliRecalls(makeEn, modelEn).catch(() => []),
    getRecallsFromCache(makeEn, modelEn).catch(() => []),
  ]);
  const ruIl = await getRuMap(() => il.map((r) => r.faultDescription), locale);
  const tr = trFor(locale);
  // English shows an Israeli notice only once its description is translated, so no Hebrew
  // reaches the English page. Russian lists every notice (its type, years and link are in Russian)
  // and leaves out only the texts that have no Russian yet. recallType stays raw: it is only used for the safety count.
  const ilInRange = (years.length
    ? il.filter((r) => buildWindowOverlaps(r, Math.min(...years), Math.max(...years)))
    : il).filter((r) => !isEn || ruIl || r.faultDescriptionEn);
  const hasHebrew = (s: string | null) => !!s && /[\u0590-\u05FF]/.test(s);

  const ilRows: Recall[] = ilInRange.map((r) => ({
    id: r.id,
    year: null,
    date: '',
    component: isEn ? tr(IL_FAULT_TYPE_EN[r.faultType ?? ''] ?? '') : (r.faultType ?? ''),
    componentEn: IL_FAULT_TYPE_EN[r.faultType ?? ''] ?? '',
    summary: (ruIl ? ruIl.get(r.faultDescription ?? '') : isEn ? r.faultDescriptionEn : r.faultDescription) ?? '',
    consequence: '',
    remedy: isEn ? tr(IL_FIX_METHOD_EN[r.fixMethod ?? ''] ?? '') : (r.fixMethod ?? ''),
    manufacturer: r.manufacturer,
    source: 'il',
    // Importer names are registered in Hebrew; English leaves them out.
    importer: isEn && hasHebrew(r.importer) ? null : r.importer,
    website: r.website,
    ilRecallYear: r.year,
    buildBegin: r.buildBegin,
    buildEnd: r.buildEnd,
    recallType: r.recallType,
    powertrains: r.powertrains,
    vehicles: r.vehicles,
  }));

  // Only recalls covering a model year the site covers (any of the campaign's model years,
  // not just the first); a recall with no recorded year is kept.
  const usInRange = us
    .map((c) => ({ c, ys: cachedRecallYears(c, years) }))
    .filter(({ c, ys }) => ys.length > 0 || (c.recall_year == null && !c.model_years));

  const ruUs = await getRuMap(() => usInRange.flatMap(({ c }) => [lastSegment(c.component_en), c.summary_en, c.consequence_en, c.remedy_en]), locale);
  const enOrRu = (s: string | null | undefined) => (ruUs ? ruUs.get(s ?? '') : s);
  const usRows: Recall[] = usInRange.map(({ c, ys }) => {
    const compEn = lastSegment(c.component_en);
    return {
      id: c.id,
      year: ys[0] ?? c.recall_year ?? null,
      years: ys,
      date: c.date ?? '',
      component: isEn ? (enOrRu(compEn) ?? '') : (lastSegment(c.component_he) || compEn),
      componentEn: compEn,
      summary: (isEn ? enOrRu(c.summary_en) : (c.summary_he || c.summary_en)) ?? '',
      consequence: (isEn ? enOrRu(c.consequence_en) : (c.consequence_he || c.consequence_en)) ?? '',
      remedy: (isEn ? enOrRu(c.remedy_en) : (c.remedy_he || c.remedy_en)) ?? '',
      manufacturer: c.manufacturer ?? '',
      source: 'us',
    };
  });

  return [...ilRows, ...usRows];
}
