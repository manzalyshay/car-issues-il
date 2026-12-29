/**
 * Known car issues from the known_issues table (scraped from CarComplaints, NHTSA, etc.)
 */
import { dbAll } from './db';
import { getRuMap } from './textTranslations';

export interface KnownIssue {
  id: string;
  makeSlug: string;
  modelSlug: string;
  title: string;
  /** Russian title, set on Russian pages, which list only translated issues. */
  titleRu?: string;
  /** Car system, e.g. "engine"; groups the list on the issues page. */
  category: string | null;
  modelYear: number | null;
  source: string;
  sourceUrl: string | null;
  rank: number | null;
  /** Complaints matching this issue at the source (e.g. NHTSA), when counted. */
  reportCount: number | null;
}

/**
 * `year`, when given, restricts to issues whose own `model_year` is within one
 * generation (8 years) of the inspected car - rows with no model_year are kept
 * (the table rarely has it, so excluding them would empty most results).
 */
export async function getKnownIssues(makeSlug: string, modelSlug: string, limit = 10, year?: number, locale?: string): Promise<KnownIssue[]> {
  try {
    const rows = await dbAll<Record<string, unknown>>(
      `SELECT id, make_slug, model_slug, title, category, model_year, source, source_url, rank, report_count
       FROM known_issues
       WHERE make_slug = ? AND model_slug = ?
       ORDER BY rank IS NULL, rank
       LIMIT ?`,
      makeSlug, modelSlug, limit * 3,
    );
    const issues = rows.map((r) => ({
      id: r.id as string,
      makeSlug: r.make_slug as string,
      modelSlug: r.model_slug as string,
      title: r.title as string,
      category: (r.category as string | null) ?? null,
      modelYear: r.model_year as number | null,
      source: r.source as string,
      sourceUrl: r.source_url as string | null,
      rank: r.rank as number | null,
      reportCount: (r.report_count as number | null) ?? null,
    }));
    const filtered = year == null
      ? issues
      : issues.filter((i) => i.modelYear == null || Math.abs(i.modelYear - year) <= 8);
    // Russian pages list only the issues that have a Russian title.
    const ru = await getRuMap(() => filtered.map((i) => i.title), locale);
    if (ru) return filtered.filter((i) => ru.has(i.title)).slice(0, limit).map((i) => ({ ...i, titleRu: ru.get(i.title) }));
    return filtered.slice(0, limit);
  } catch {
    return [];
  }
}

/** Israeli sources whose name is shown in Hebrew, spelled for English and Russian pages. */
const HEBREW_SOURCES_EN: Record<string, string> = {
  overdrive: 'Overdrive',
  carsforum: 'CarsForum.co.il',
  ice: 'Ice.co.il',
  walla: 'Walla Cars',
  calcalist: 'Calcalist',
};

/** Human-readable label for a known issue source identifier. isEn = any page that is not Hebrew. */
export function knownIssueSourceLabel(source: string, isEn = false): string {
  if (isEn && HEBREW_SOURCES_EN[source]) return HEBREW_SOURCES_EN[source];
  const labels: Record<string, string> = {
    carcomplaints: 'CarComplaints.com',
    nhtsa: 'NHTSA',
    edmunds: 'Edmunds',
    carscom: 'Cars.com',
    reddit: 'Reddit',
    which: 'Which?',
    whatcar: 'What Car?',
    carexpert: 'CarExpert',
    carsguide: 'CarsGuide',
    carnewschina: 'CarNewsChina',
    adac: 'ADAC',
    autoru: 'Auto.ru',
    zr: 'Za Rulem',
    autoexpress: 'Auto Express',
    cararac: 'Cararac',
    autocar: 'Autocar',
    canberratimes: 'The Canberra Times',
    autokatalog: 'AutoKatalog.pl',
    carbuyer: 'Carbuyer',
    carsales: 'carsales.com.au',
    rac: 'RAC',
    largus: "L'argus",
    carrecalls: 'Car-Recalls.eu',
    thecar: 'TheCar',
    overdrive: 'אוברדרייב',
    carsforum: 'קארספורום',
    ice: 'אייס',
    ynet: 'ynet',
    walla: 'וואלה רכב',
    icar: 'iCar',
    autocoil: 'auto.co.il',
    calcalist: 'כלכליסט',
    unsealed4x4: 'Unsealed 4X4',
    '4x4australia': '4X4 Australia',
    australiancar: 'AustralianCar.Reviews',
    parkers: 'Parkers',
    autotraderca: 'AutoTrader.ca',
    auto123: 'Auto123',
    safetygate: 'EU Safety Gate',
    fichesauto: 'Fiches-auto.fr',
    carvago: 'Carvago',
    lenta: 'Lenta.ru',
    autocentrum: 'AutoCentrum.pl',
    xpengguru: 'XPENG GURU',
    drom: 'Drom.ru',
    autoblogit: 'Autoblog.it',
    minbilkoll: 'Minbilkoll',
    interia: 'Interia',
    mobilsiden: 'Mobilsiden',
    oeamtc: 'ÖAMTC',
    thenational: 'The National',
    hurriyet: 'Hürriyet Daily News',
    carmudi: 'Carmudi',
    autocarindia: 'Autocar India',
    mlit: 'MLIT (Japan)',
  };
  const key = source?.toLowerCase();
  return labels[key] ?? source ?? 'Unknown';
}
