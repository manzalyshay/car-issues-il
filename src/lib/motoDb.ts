/**
 * Motorcycles (/motorcycles) backed by the D1 tables moto_makes / moto_models
 * (migrations/0020_motorcycles.sql, filled from scripts/moto/models.json).
 *
 * Owner reviews and follows for a bike are stored under the make key `moto-<make>`
 * (see motoKeys.ts).
 */
import { dbAll } from './db';
import { getRuMap } from './textTranslations';
import { trFor } from './tr';
import { IL_FAULT_TYPE_EN, IL_FIX_METHOD_EN } from './issuesSummary';
import type { Recall } from '@/app/api/recalls/route';
import { buildWindowOverlaps } from './israeliRecallsDb';
import { getRecallsFromCache } from './recallsDb';

export type MotoCategory = 'scooter' | 'adventure' | 'naked' | 'sport' | 'offroad' | 'cruiser' | 'electric';

export interface MotoModel {
  slug: string;
  nameHe: string;
  nameEn: string;
  category: MotoCategory;
  /** Newest first, like CarModel.years. */
  years: number[];
  trims: string[];
  ccMin: number | null;
  ccMax: number | null;
  recallPatterns: string[];
  activeVehiclesIl: number | null;
  activeVehiclesIlAsOf: string | null;
  /** Main photo (car_images row marked is_main under the moto- key), for list cards. */
  leadingImageUrl: string | null;
}

export interface MotoMake {
  slug: string;
  nameHe: string;
  nameEn: string;
  country: string;
  logoUrl: string;
  recallMakes: string[];
  models: MotoModel[];
}

import { MOTO_KEY_PREFIX } from './motoKeys';
export { MOTO_KEY_PREFIX, motoKey, isMotoKey, vehiclePath } from './motoKeys';

const CATEGORY: Record<MotoCategory, { he: string; en: string; ru: string }> = {
  scooter: { he: 'קטנוע', en: 'Scooter', ru: 'Скутер' },
  adventure: { he: 'אדוונצ׳ר', en: 'Adventure', ru: 'Турэндуро' },
  naked: { he: 'נייקד', en: 'Naked', ru: 'Нейкед' },
  sport: { he: 'ספורט', en: 'Sport', ru: 'Спортбайк' },
  offroad: { he: 'שטח', en: 'Off-road', ru: 'Эндуро' },
  cruiser: { he: 'קרוזר', en: 'Cruiser', ru: 'Круизер' },
  electric: { he: 'חשמלי', en: 'Electric', ru: 'Электрический' },
};
export const MOTO_CATEGORIES = Object.keys(CATEGORY) as MotoCategory[];
export const motoCategoryLabel = (c: MotoCategory, locale: string = 'he') =>
  CATEGORY[c]?.[locale === 'ru' ? 'ru' : locale === 'he' ? 'he' : 'en'] ?? c;

const COUNTRY_RU: Record<string, string> = {
  'יפן': 'Япония', 'איטליה': 'Италия', 'גרמניה': 'Германия', 'אוסטריה': 'Австрия', 'בריטניה': 'Великобритания',
  'ארה״ב': 'США', 'ארה"ב': 'США', 'ארצות הברית': 'США', 'סין': 'Китай', 'טאיוואן': 'Тайвань', 'קוריאה': 'Южная Корея',
  'דרום קוריאה': 'Южная Корея', 'הודו': 'Индия', 'צרפת': 'Франция', 'ספרד': 'Испания', 'שוודיה': 'Швеция', 'ישראל': 'Израиль',
};

/** On Russian pages names are in Latin letters: the "He" name fields carry the English name. */
export function localizeMoto(make: MotoMake, locale: string): MotoMake {
  if (locale !== 'ru') return make;
  return {
    ...make, nameHe: make.nameEn, country: COUNTRY_RU[make.country] ?? '',
    models: make.models.map((m) => ({ ...m, nameHe: m.nameEn })),
  };
}

const parse = <T,>(s: string | null, fallback: T): T => {
  try { return s ? (JSON.parse(s) as T) : fallback; } catch { return fallback; }
};

const CACHE_TTL_MS = 60 * 60 * 1000;
const g = globalThis as typeof globalThis & { _motoCache?: { data: MotoMake[]; ts: number } };

export async function getAllMotoMakes(): Promise<MotoMake[]> {
  const now = Date.now();
  if (g._motoCache && now - g._motoCache.ts < CACHE_TTL_MS) return g._motoCache.data;
  const [makes, models] = await Promise.all([
    dbAll<{ slug: string; name_he: string; name_en: string; country: string; logo_url: string; recall_makes: string }>(
      'SELECT slug, name_he, name_en, country, logo_url, recall_makes FROM moto_makes ORDER BY sort_order',
    ),
    dbAll<{
      make_slug: string; slug: string; name_he: string; name_en: string; category: string; years: string; trims: string;
      cc_min: number | null; cc_max: number | null; recall_patterns: string;
      active_vehicles_il: number | null; active_vehicles_il_as_of: string | null; leading_image_url: string | null;
    }>('SELECT * FROM moto_models ORDER BY sort_order'),
  ]);
  const data: MotoMake[] = makes.map((m) => ({
    slug: m.slug,
    nameHe: m.name_he,
    nameEn: m.name_en,
    country: m.country,
    logoUrl: m.logo_url,
    recallMakes: parse<string[]>(m.recall_makes, []),
    models: models.filter((mo) => mo.make_slug === m.slug).map((mo) => ({
      slug: mo.slug,
      nameHe: mo.name_he,
      nameEn: mo.name_en,
      category: mo.category as MotoCategory,
      years: parse<number[]>(mo.years, []).sort((a, b) => b - a),
      trims: parse<string[]>(mo.trims, []),
      ccMin: mo.cc_min,
      ccMax: mo.cc_max,
      recallPatterns: parse<string[]>(mo.recall_patterns, []),
      activeVehiclesIl: mo.active_vehicles_il,
      activeVehiclesIlAsOf: mo.active_vehicles_il_as_of,
      leadingImageUrl: mo.leading_image_url,
    })),
  }));
  g._motoCache = { data, ts: now };
  return data;
}

export async function getMotoMake(slug: string): Promise<MotoMake | undefined> {
  return (await getAllMotoMakes().catch(() => [] as MotoMake[])).find((m) => m.slug === slug);
}

export async function getMotoModel(makeSlug: string, modelSlug: string, locale = 'he') {
  const found = await getMotoMake(makeSlug);
  const make = found && localizeMoto(found, locale);
  const model = make?.models.find((mo) => mo.slug === modelSlug);
  return make && model ? { make, model } : undefined;
}

/** Engine size as shown on pages: "125 סמ״ק", "250-450 סמ״ק", or null for electric bikes. */
export function ccLabel(mo: Pick<MotoModel, 'ccMin' | 'ccMax'>, locale: string = 'he'): string | null {
  if (!mo.ccMin || !mo.ccMax) return null;
  const n = mo.ccMin === mo.ccMax ? `${mo.ccMin}` : `${mo.ccMin}-${mo.ccMax}`;
  return locale !== 'he' ? `${n} ${locale === 'ru' ? 'см³' : 'cc'}` : `${n} סמ״ק`;
}

const norm = (s: string) => s.toUpperCase().replace(/[\s-]+/g, '');

/**
 * Recalls for a bike: Israeli notices (Ministry of Transport) first, then US (NHTSA) recalls
 * of the same bike sold in the US. Both are limited to the model years the site covers.
 */
export async function getMotoRecalls(make: MotoMake, model: MotoModel, locale = 'he'): Promise<Recall[]> {
  const [il, us] = await Promise.all([getMotoIsraeliRecalls(make, model), getMotoUsRecalls(make, model, locale)]);
  if (locale !== 'ru') return [...il, ...us];
  const tr = trFor('ru');
  const ru = await getRuMap(() => [...il.map((r) => r.summary), ...us.flatMap((r) => [r.component, r.summary, r.consequence, r.remedy])], locale);
  const text = (s: string) => ru?.get(s) ?? s;
  return [
    // Notices whose description has no Russian yet are left out rather than shown in Hebrew.
    ...il.filter((r) => ru?.has(r.summary)).map((r) => ({
      ...r,
      component: tr(IL_FAULT_TYPE_EN[r.component] ?? ''), summary: text(r.summary), remedy: tr(IL_FIX_METHOD_EN[r.remedy] ?? ''),
      importer: /[\u0590-\u05FF]/.test(r.importer ?? '') ? null : r.importer,
    })),
    ...us.map((r) => ({ ...r, component: text(r.component), summary: text(r.summary), consequence: text(r.consequence), remedy: text(r.remedy) })),
  ];
}

const lastSegment = (raw: string | null | undefined) => (raw ?? '').split(':').pop()!.trim();

/**
 * US recalls, loaded into recalls_cache by scripts/moto/load_nhtsa.py and linked to the bike
 * in recalls_cache_models under the 'moto-<make>' key. Hebrew text, English for ru.
 */
async function getMotoUsRecalls(make: MotoMake, model: MotoModel, locale: string): Promise<Recall[]> {
  const he = locale === 'he';
  const rows = await getRecallsFromCache(MOTO_KEY_PREFIX + make.slug, model.slug);
  const [newest, oldest] = [model.years[0], model.years[model.years.length - 1]];
  return rows
    .filter((c) => !newest || c.recall_year == null || (c.recall_year >= oldest && c.recall_year <= newest))
    .map((c) => ({
      id: c.id,
      year: c.recall_year ?? null,
      date: c.date ?? '',
      component: (he && lastSegment(c.component_he)) || lastSegment(c.component_en),
      componentEn: lastSegment(c.component_en),
      summary: (he && c.summary_he) || c.summary_en || '',
      consequence: (he && c.consequence_he) || c.consequence_en || '',
      remedy: (he && c.remedy_he) || c.remedy_en || '',
      manufacturer: c.manufacturer ?? '',
      source: 'us' as const,
    }));
}

/** Israeli recall notices (Ministry of Transport) for a bike, matched by the model's recall patterns. */
async function getMotoIsraeliRecalls(make: MotoMake, model: MotoModel): Promise<Recall[]> {
  if (!make.recallMakes.length || !model.recallPatterns.length) return [];
  const patterns = model.recallPatterns.map((p) => new RegExp(p));
  const rows = await dbAll<{
    id: string; recall_id: number | null; make_raw: string | null; degem: string | null; recall_year: number | null;
    build_begin: string | null; build_end: string | null; recall_type: string | null; fault_type: string | null;
    fault_description: string | null; fix_method: string | null; importer: string | null; website: string | null;
  }>(
    `SELECT * FROM recalls_il WHERE make IN (${make.recallMakes.map(() => '?').join(',')}) ORDER BY recall_year DESC, recall_id DESC`,
    ...make.recallMakes,
  ).catch(() => []);
  const [newest, oldest] = [model.years[0], model.years[model.years.length - 1]];
  return rows
    .filter((r) => r.degem && patterns.some((p) => p.test(norm(r.degem!))))
    .filter((r) => !newest || buildWindowOverlaps({ buildBegin: r.build_begin, buildEnd: r.build_end }, oldest, newest))
    .map((r) => ({
      id: r.id,
      year: null,
      date: '',
      component: r.fault_type ?? '',
      componentEn: '',
      summary: r.fault_description ?? '',
      consequence: '',
      remedy: r.fix_method ?? '',
      manufacturer: r.make_raw ?? '',
      source: 'il',
      importer: r.importer,
      website: r.website,
      ilRecallYear: r.recall_year,
      buildBegin: r.build_begin,
      buildEnd: r.build_end,
      recallType: r.recall_type,
    } as Recall));
}

/** Owner review count and average per bike, keyed "make/model" (site make slug, not the moto- key). */
export async function getMotoReviewStats(): Promise<Map<string, { n: number; avg: number }>> {
  const rows = await dbAll<{ make_slug: string; model_slug: string; n: number; avg: number }>(
    `SELECT make_slug, model_slug, COUNT(*) AS n, AVG(rating) AS avg FROM reviews
     WHERE make_slug LIKE '${MOTO_KEY_PREFIX}%' GROUP BY make_slug, model_slug`,
  ).catch(() => []);
  return new Map(rows.map((r) => [`${r.make_slug.slice(MOTO_KEY_PREFIX.length)}/${r.model_slug}`, { n: r.n, avg: r.avg }]));
}
