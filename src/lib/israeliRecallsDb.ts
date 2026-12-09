import { dbAll } from '@/lib/db';
import { MAKE_ALIASES, degemMatches, degemPowertrains, normalizeForMatch } from './israeliRecallMatch';

export { IL_FAULT_TYPE_EN, IL_FIX_METHOD_EN } from './issuesSummary';
export { normalizeForMatch, degemSegmentMatches, degemMatches, buildWindowOverlaps } from './israeliRecallMatch';

export interface IsraeliRecall {
  id: string;
  recallId: number | null;
  year: number | null;
  buildBegin: string | null;
  buildEnd: string | null;
  recallType: string | null;
  faultType: string | null;
  faultDescription: string | null;
  /** English translation of faultDescription (filled by /api/cron/translate-il-content); null until translated. */
  faultDescriptionEn: string | null;
  fixMethod: string | null;
  importer: string | null;
  phone: string | null;
  website: string | null;
  manufacturer: string;
  /** Powertrains the notice names for this model (car_trims.engine_type values); null when it names none. */
  powertrains: string[] | null;
  /**
   * This model's cars still open on the notice (scripts/sync-recall-powertrains.mjs), by
   * powertrain and build year; null when none are open or the notice was not profiled.
   */
  vehicles: { n: number; powertrains: Record<string, number>; years: Record<string, number> } | null;
}

interface RecallIlRow {
  id: string;
  recall_id: number | null;
  make_raw: string;
  degem: string;
  recall_year: number | null;
  build_begin: string | null;
  build_end: string | null;
  recall_type: string | null;
  fault_type: string | null;
  fault_description: string | null;
  fault_description_en: string | null;
  fix_method: string | null;
  importer: string | null;
  phone: string | null;
  website: string | null;
}

/**
 * Fetch Israeli recalls for a make+model. Matches DEGEM segments by normalized
 * model name (plus powertrain/chassis suffixes, see degemSegmentMatches) under the
 * make and its known aliases (e.g. Cupra notices filed under SEAT).
 */
export async function getIsraeliRecalls(makeEn: string, modelEn: string): Promise<IsraeliRecall[]> {
  const makeKey = normalizeForMatch(makeEn);
  const modelKey = normalizeForMatch(modelEn);
  if (!makeKey || !modelKey) return [];

  const makeKeys = MAKE_ALIASES[makeKey] ?? [makeKey];
  const rows = await dbAll<RecallIlRow>(
    `SELECT * FROM recalls_il WHERE make IN (${makeKeys.map(() => '?').join(',')}) ORDER BY recall_year DESC, recall_id DESC`,
    ...makeKeys,
  ).catch(() => []);

  const matched = rows.filter((r) => degemMatches(r.degem, modelKey, makeKeys));
  const profiles = await getProfiles(matched.map((r) => r.id), modelKey);

  return matched.map((r) => ({
    id: r.id,
    recallId: r.recall_id,
    year: r.recall_year,
    buildBegin: r.build_begin,
    buildEnd: r.build_end,
    recallType: r.recall_type,
    faultType: r.fault_type,
    faultDescription: r.fault_description,
    faultDescriptionEn: r.fault_description_en ?? null,
    fixMethod: r.fix_method,
    importer: r.importer,
    phone: r.phone,
    website: r.website,
    manufacturer: r.make_raw,
    powertrains: degemPowertrains(r.degem, modelKey, makeKeys),
    vehicles: profiles.get(r.id) ?? null,
  }));
}

interface ProfileRow { id: string; vehicles: number; powertrains: string; years: string; model_en: string }

/** Open-vehicle profiles (recall_il_profile) of these notices for the model named modelKey. */
async function getProfiles(ids: string[], modelKey: string): Promise<Map<string, NonNullable<IsraeliRecall['vehicles']>>> {
  const out = new Map<string, NonNullable<IsraeliRecall['vehicles']>>();
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const rows = await dbAll<ProfileRow>(
      `SELECT p.id, p.vehicles, p.powertrains, p.years, m.name_en AS model_en FROM recall_il_profile p
       JOIN car_models m ON m.make_slug = p.make_slug AND m.slug = p.model_slug
       WHERE p.id IN (${chunk.map(() => '?').join(',')})`,
      ...chunk,
    ).catch(() => []);
    for (const r of rows) {
      if (normalizeForMatch(r.model_en) !== modelKey) continue;
      try { out.set(r.id, { n: r.vehicles, powertrains: JSON.parse(r.powertrains), years: JSON.parse(r.years) }); } catch { /* skip */ }
    }
  }
  return out;
}
