/**
 * The home page for all three languages: carissues.co.il (he), carissues.net (en) and
 * carissues.co.il/ru (ru). src/app/page.tsx and src/app/ru/page.tsx both render this.
 * The Russian page gets the same sections: the "En" fields carry Russian text there, and news
 * and Hebrew recall notices appear once translated (see lib/textTranslations.ts).
 */
import { newsPath } from '@/lib/newsSlug';
import { getAllMakes } from '@/lib/carsDb';
import { getAllMotoMakes, isMotoKey, motoKey, vehiclePath } from '@/lib/motoDb';
import { dbAll, dbFirst } from '@/lib/db';
import { getAllAiScores, blendWithOwnerRating } from '@/lib/aiScore';
import { getAllHeadlineTestAverages } from '@/lib/proReviewScores';
import { blendWithTestScore } from '@/lib/proReviewScoreLabels';
import { getLatestNews } from '@/lib/carNews';
import HomeClient from '@/components/HomeClient';
import EnglishVersionBanner from '@/components/EnglishVersionBanner';
import { resolvePairs } from '@/lib/comparePairs';
import { TOP_COMPARE_PAIRS } from '@/data/top-compare-pairs';
import { getValidatedRepairReports, groupRepairReports } from '@/lib/repairReports';
import { getHomeIssues } from '@/lib/homeIssues';
import { getImagesForCar } from '@/lib/carImages';
import { sizedImageUrl } from '@/lib/imageSizing';
import type { Locale } from '@/lib/i18n';
import { getUsdRate } from '@/lib/usdRate';
import { trFor } from '@/lib/tr';
import { getTranslations, writtenIn } from '@/lib/textTranslations';

const HERO_MIN_IMAGES = 3;
const HERO_REAR_TITLE = /\b(?:rear|back|heck)\b/i;

async function getTopRanked(limit = 3) {
  const makes = await getAllMakes();
  const lookup = new Map<string, { makeHe: string; modelHe: string; makeEn: string; modelEn: string; logoUrl: string; leadingImageUrl: string | null }>();
  for (const make of makes)
    for (const model of make.models)
      lookup.set(`${make.slug}/${model.slug}`, { makeHe: make.nameHe, modelHe: model.nameHe, makeEn: make.nameEn, modelEn: model.nameEn, logoUrl: make.logoUrl, leadingImageUrl: model.leadingImageUrl ?? null });

  const [aiScores, reviewData, modelData, testScoreAvgs] = await Promise.all([
    getAllAiScores(),
    dbAll<{ make_slug: string; model_slug: string; rating: number }>(
      'SELECT make_slug, model_slug, rating FROM reviews',
    ),
    dbAll<{ make_slug: string; model_slug: string; sketchfab_uid: string; year_from: number | null; year_to: number | null }>(
      'SELECT make_slug, model_slug, sketchfab_uid, year_from, year_to FROM car_3d_models WHERE hidden IS NOT 1',
    ).catch(() => []),
    getAllHeadlineTestAverages().catch(() => new Map<string, number>()),
  ]);

  const reviewMap = new Map<string, number[]>();
  for (const row of reviewData) {
    const key = `${row.make_slug}/${row.model_slug}`;
    if (!reviewMap.has(key)) reviewMap.set(key, []);
    reviewMap.get(key)!.push(row.rating);
  }
  // Verified external test scores (icar, Autocar, carwow, etc.) - averaged per
  // model and blended into the displayed score below as one more real input.
  // Keep only the most recent 3D model per car (open-ended yearTo wins, else highest yearFrom)
  const fabBest = new Map<string, { uid: string; yearFrom: number | null; yearTo: number | null }>();
  for (const row of modelData) {
    const key = `${row.make_slug}/${row.model_slug}`;
    const existing = fabBest.get(key);
    const isBetter = !existing
      || (row.year_to == null && existing.yearTo != null)
      || ((row.year_to == null) === (existing.yearTo == null) && (row.year_from ?? -Infinity) > (existing.yearFrom ?? -Infinity));
    if (isBetter) fabBest.set(key, { uid: row.sketchfab_uid, yearFrom: row.year_from, yearTo: row.year_to });
  }
  const fabMap = new Map<string, string>();
  for (const [key, v] of fabBest) fabMap.set(key, v.uid);

  const ranked: { makeSlug: string; modelSlug: string; makeHe: string; modelHe: string; makeEn: string; modelEn: string; logoUrl: string; aiScore: number; aiConfidence: 'high' | 'medium' | 'low'; avgRating: number | null; reviewCount: number; imageUrl: string | null; sketchfabUid: string | null }[] = [];
  for (const [key, info] of lookup.entries()) {
    const ai = aiScores[key] ?? null;
    if (!ai) continue;
    const ratings = reviewMap.get(key) ?? [];
    const avgRating = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;
    let displayScore = blendWithOwnerRating(ai.score, avgRating, ratings.length);
    const testAvg = testScoreAvgs.get(key) ?? null;
    if (testAvg != null) displayScore = blendWithTestScore(displayScore, testAvg);
    const [makeSlug, modelSlug] = key.split('/');
    ranked.push({ makeSlug, modelSlug, ...info, aiScore: displayScore, aiConfidence: ai.confidence, avgRating, reviewCount: ratings.length, imageUrl: info.leadingImageUrl, sketchfabUid: fabMap.get(key) ?? null });
  }
  // Shuffle the ranked pool and pick randomly so the homepage shows different cars each visit
  for (let i = ranked.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ranked[i], ranked[j]] = [ranked[j], ranked[i]];
  }
  // Small photo for the hero ranking: the model page's own main photo. Only
  // cars with a real gallery qualify - at least HERO_MIN_IMAGES photos and a
  // main photo that isn't a rear view - so a car with one poor photo never
  // headlines the homepage. Candidates are checked in batches in shuffled
  // order until `limit` qualify.
  const top: typeof ranked = [];
  for (let i = 0; i < ranked.length && top.length < limit; i += limit * 2) {
    const batch = ranked.slice(i, i + limit * 2);
    const checked = await Promise.all(batch.map(async (c) => {
      const imgs = await getImagesForCar(c.makeSlug, c.modelSlug).catch(() => []);
      const main = imgs[0];
      if (!main || imgs.length < HERO_MIN_IMAGES || HERO_REAR_TITLE.test(main.title ?? '')) return null;
      c.imageUrl = sizedImageUrl(main.thumbnail_url ?? main.url, 120) ?? main.url;
      return c;
    }));
    for (const c of checked) if (c && top.length < limit) top.push(c);
  }
  return top;
}

async function getRecentReviews(limit = 3, locale?: string) {
  const [makes, motoMakes] = await Promise.all([getAllMakes(), getAllMotoMakes().catch(() => [])]);
  const lookup = new Map<string, { makeHe: string; modelHe: string; makeEn: string; modelEn: string; logoUrl: string }>();
  for (const make of makes)
    for (const model of make.models)
      lookup.set(`${make.slug}/${model.slug}`, { makeHe: make.nameHe, modelHe: model.nameHe, makeEn: make.nameEn, modelEn: model.nameEn, logoUrl: make.logoUrl });
  // Motorcycle reviews are stored under 'moto-<make>'
  for (const make of motoMakes)
    for (const model of make.models)
      lookup.set(`${motoKey(make.slug)}/${model.slug}`, { makeHe: make.nameHe, modelHe: model.nameHe, makeEn: make.nameEn, modelEn: model.nameEn, logoUrl: make.logoUrl });

  const where = locale === 'en' ? 'WHERE body_en IS NOT NULL' : '';
  const rows = await dbAll<{
    id: string; make_slug: string; model_slug: string; year: number | null; rating: number;
    title: string; body: string; title_en: string | null; body_en: string | null;
    author: string; created_at: string; translated?: boolean;
  }>(
    `SELECT * FROM reviews ${where} ORDER BY created_at DESC LIMIT ?`, limit,
  );

  if (locale === 'ru') {
    // Russian page: title_en/body_en carry the Russian text; an untranslated review is left out.
    const ru = await getTranslations('ru', rows.flatMap((r) => [r.title, r.body]));
    for (const r of rows) {
      const own = writtenIn(`${r.title} ${r.body}`) === 'ru';
      const body = own ? r.body : ru.get(r.body);
      r.body_en = body ?? null; r.title_en = own ? r.title : (ru.get(r.title) ?? '');
      r.translated = !own;
    }
  } else if (locale === 'en') {
    for (const r of rows) r.translated = r.body_en !== r.body;
  } else {
    // Hebrew page: a review in another language is shown in Hebrew once it is translated.
    const foreign = rows.filter((r) => writtenIn(`${r.title} ${r.body}`) !== 'he');
    const he = await getTranslations('he', foreign.flatMap((r) => [r.title, r.body]));
    for (const r of foreign) {
      const body = he.get(r.body);
      if (!body) continue;
      r.title = he.get(r.title) ?? ''; r.body = body; r.translated = true;
    }
  }

  return rows.filter((r) => locale !== 'ru' || r.body_en).map((r) => ({
    ...r,
    href: vehiclePath(r.make_slug, r.model_slug),
    ...(lookup.get(`${r.make_slug}/${r.model_slug}`) ?? { makeHe: r.make_slug, modelHe: r.model_slug, makeEn: r.make_slug, modelEn: r.model_slug, logoUrl: '' }),
  }));
}

export interface TickerItem { code: string; codeEn: string; isRecall: boolean; textHe: string; textEn: string; color: string; }

const REPAIR_KEY_EN: Record<string, string> = {
  battery: 'Battery replacement',
  oil_change: 'Engine oil change',
  brake_pads_front: 'Front brake pads & discs',
  brake_pads_rear: 'Rear brake pads & discs',
  timing_belt: 'Timing belt replacement',
  air_filter: 'Air filter replacement',
  spark_plugs: 'Spark plug replacement',
  gearbox_auto: 'Automatic gearbox repair',
  catalytic_converter: 'Catalytic converter replacement',
  fuel_injectors: 'Fuel injector replacement',
  oil_leak_repair: 'Oil leak repair',
  steering_rack: 'Steering rack repair',
  wheel_alignment: 'Wheel alignment',
  pre_purchase_inspection: 'Pre-purchase inspection',
  service_10k: '10,000 km service',
  service_15k: '15,000 km service',
};

async function getTickerItems(locale: Locale): Promise<TickerItem[]> {
  const tr = trFor(locale);
  const usdRate = await getUsdRate();
  const makes = await getAllMakes().catch(() => []);
  const lookup = new Map<string, { makeHe: string; modelHe: string; makeEn: string; modelEn: string }>();
  for (const make of makes)
    for (const model of make.models)
      lookup.set(`${make.slug}/${model.slug}`, { makeHe: make.nameHe, modelHe: model.nameHe, makeEn: make.nameEn, modelEn: model.nameEn });

  const [reviews, repairs, recalls] = await Promise.all([
    dbAll<{ make_slug: string; model_slug: string; year: number | null; rating: number }>(
      'SELECT make_slug, model_slug, year, rating FROM reviews ORDER BY created_at DESC LIMIT 6',
    ).catch(() => []),
    getValidatedRepairReports(200).then((r) => groupRepairReports(r, 6)).catch(() => []),
    dbAll<{ make: string; model: string; component_he: string; component_en: string | null }>(
      "SELECT make, model, component_he, component_en FROM recalls_cache WHERE component_he IS NOT NULL AND component_he NOT LIKE '%:%' AND make NOT LIKE 'moto-%' ORDER BY ROWID DESC LIMIT 4",
    ).catch(() => []),
  ]);

  const ruComponents = locale === 'ru' ? await getTranslations('ru', recalls.map((r) => r.component_en)) : null;

  const items: TickerItem[] = [];

  for (const r of reviews) {
    const info = lookup.get(`${r.make_slug}/${r.model_slug}`);
    if (!info) continue;
    const suffix = `${r.year ? ` ${r.year}` : ''} · ${r.rating}/5 ★`;
    items.push({
      code: 'ביקורת', codeEn: 'REVIEW', isRecall: false,
      textHe: `${info.makeHe} ${info.modelHe}${suffix}`,
      textEn: `${info.makeEn} ${info.modelEn}${suffix}`,
      color: '#9dc4e8',
    });
  }

  for (const r of repairs) {
    const info = lookup.get(`${r.make_slug}/${r.model_slug}`);
    if (!info) continue;
    // One item per model + repair: price range and report count
    const ils = (n: number) => `₪${n.toLocaleString()}`;
    const usd = (n: number) => `$${Math.round(n / usdRate).toLocaleString()}`;
    const range = (f: (n: number) => string) => (r.min_ils === r.max_ils ? f(r.min_ils) : `${f(r.min_ils)}-${f(r.max_ils)}`);
    const costHe = range(ils);
    const costEn = locale === 'ru' ? costHe : range(usd);
    const countHe = r.count > 1 ? ` · ${r.count} דיווחים` : '';
    const countEn = r.count > 1 ? ` · ${tr`${r.count} reports`}` : '';
    items.push({
      code: 'תיקון', codeEn: 'REPAIR', isRecall: false,
      textHe: `${info.makeHe} ${info.modelHe} · ${r.repair_name_he} ${costHe}${countHe}`,
      textEn: `${info.makeEn} ${info.modelEn} · ${tr(REPAIR_KEY_EN[r.repair_key] ?? 'Repair')} ${costEn}${countEn}`,
      color: '#6fd9a0',
    });
  }

  for (const r of recalls) {
    const info = lookup.get(`${r.make}/${r.model}`);
    const makeHe = info?.makeHe ?? r.make;
    const modelHe = info?.modelHe ?? r.model;
    const makeEn = info?.makeEn ?? r.make;
    const modelEn = info?.modelEn ?? r.model;
    const component = r.component_he.replace(/[\u0591-\u05C7]/g, '').trim();
    items.push({
      code: 'ריקול', codeEn: 'RECALL', isRecall: true,
      textHe: `ריקול · ${makeHe} ${modelHe} · ${component}`,
      textEn: ruComponents
        ? [`${tr('Recall')} · ${makeEn} ${modelEn}`, ruComponents.get(r.component_en ?? '')].filter(Boolean).join(' · ')
        : `Recall · ${makeEn} ${modelEn} · ${component}`,
      color: '#ff9b8d',
    });
  }

  // Shuffle for variety
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }

  const unique = [...new Map(items.map(item => [`${item.code}/${item.textHe.replace(/\s+/g, ' ').trim()}`, item])).values()];
  return unique.slice(0, 10);
}

export default async function HomePage({ locale }: { locale: Locale }) {
  const he = locale === 'he';
  const [allMakes, topRanked, recentReviews, tickerItems, news, reviewTotal, recallTotal, homeIssues] = await Promise.all([
    getAllMakes().catch(() => []),
    getTopRanked(3).catch(() => []),
    getRecentReviews(3, locale).catch(() => []),
    getTickerItems(locale).catch(() => []),
    getLatestNews(4, 0, locale).catch(() => []),
    dbFirst<{ count: number }>('SELECT COUNT(*) AS count FROM reviews').then(r => r?.count ?? 0).catch(() => 0),
    countRecalls(),
    getHomeIssues(locale).catch(() => []),
  ]);

  // Client component props get serialized into the page HTML - strip the other
  // locale's title/body so it never leaks into the page source. On the English
  // site also drop outlet-identifying fields (source, original_url) - DB-only.
  // Articles with no usable photo are not shown at all (getLatestNews leaves them out).
  const newsWithImages = news.slice(0, 4);
  // href is computed before stripping: newsPath() slugs from title_en, which the
  // Hebrew payload drops - without it links fall back to /news/car-news-<id> and 308.
  const newsForClient = newsWithImages.map((n) => (locale === 'he'
    ? { ...n, href: newsPath(n), title_en: null, body_en: null }
    : { ...n, href: newsPath(n), title_he: null, body_he: null, source: '', original_url: '' }
  ));

  // allMakes/models carry Hebrew names + other Hebrew-only fields (country, trims)
  // that HomeClient never renders on the English site but that still get
  // serialized into the page HTML as client component props - strip them for EN.
  const makesForClient = !he
    ? allMakes.map((m) => ({ ...m, nameHe: '', country: '', models: m.models.map((mm) => ({ ...mm, nameHe: '', trims: undefined, activeVehiclesIl: undefined, activeVehiclesIlAsOf: undefined })) }))
    : allMakes;

  const topPairs = resolvePairs(allMakes, TOP_COMPARE_PAIRS).slice(0, 6).map((p) => ({
    href: p.path,
    aHe: !he ? '' : `${p.a.make.nameHe} ${p.a.model.nameHe}`, aEn: `${p.a.make.nameEn} ${p.a.model.nameEn}`,
    bHe: !he ? '' : `${p.b.make.nameHe} ${p.b.model.nameHe}`, bEn: `${p.b.make.nameEn} ${p.b.model.nameEn}`,
  }));

  // Same RSC-payload-leak concern as news/makes above - these all carry raw
  // Hebrew fields (makeHe/modelHe/textHe/title/body) regardless of locale.
  const topRankedForClient = !he
    ? topRanked.map((c) => ({ ...c, makeHe: '', modelHe: '' }))
    : topRanked;
  const recentReviewsForClient = !he
    // The English site has no motorcycle pages
    ? recentReviews.filter((r) => locale === 'ru' || !isMotoKey(r.make_slug)).map((r) => ({ ...r, makeHe: '', modelHe: '', title: r.title_en ?? '', body: r.body_en ?? '', author: 'Anonymous', sub_model: undefined }))
    : recentReviews;
  const tickerItemsForClient = !he
    ? tickerItems.map((t) => ({ ...t, code: trFor(locale)(t.codeEn), textHe: '' }))
    : tickerItems;

  return (
    <>
      {locale === 'he' && <EnglishVersionBanner />}
      <HomeClient
        allMakes={makesForClient}
        topRanked={topRankedForClient}
        recentReviews={recentReviewsForClient}
        tickerItems={tickerItemsForClient}
        initialNews={newsForClient}
        topPairs={topPairs}
        reviewTotal={reviewTotal}
        recallTotal={recallTotal}
        homeIssues={homeIssues}
        // eslint-disable-next-line react-hooks/purity -- server render time, sent so relative times hydrate without a mismatch
        renderedAt={Date.now()}
      />
    </>
  );
}

// Recalls on record: US (NHTSA, recalls_cache) + Israeli notices (Ministry of Transport, recalls_il).
const countRecalls = () => dbFirst<{ count: number }>(
  'SELECT (SELECT COUNT(*) FROM recalls_cache) + (SELECT COUNT(*) FROM recalls_il) AS count',
).then(r => r?.count ?? 0).catch(() => 0);
