/**
 * Sitemap builders.
 *
 *  - carissues.co.il → one flat <urlset> at /sitemap.xml: the catalogue pages that serve
 *    `index` (year and compare pages filtered by lib/seoIndexing, like the pages themselves).
 *  - carissues.net   → /sitemap.xml is a <sitemapindex> pointing at four child sitemaps
 *    (/sitemaps/static.xml, makes.xml, models.xml, compare.xml) that list only pages with
 *    real content: models with an expert review or ≥ EN_MIN_OWNER_REVIEWS owner reviews,
 *    and compare pairs that are curated or got organic UK/AU visits.
 *
 * lastmod values come from the data (expert review scraped_at, owner review created_at,
 * known-issue scraped_at, news published_at) - never "now". Where no date exists the
 * field is omitted.
 */
import { getAllMotoMakes } from './motoDb';
import type { MetadataRoute } from 'next';
import { getAllMakes } from './carsDb';
import { dbAll } from './db';
import { getLatestNews } from './carNews';
import { newsPath } from './newsSlug';
import { curatedPairs, resolvePairs } from './comparePairs';
import { NET_ORGANIC_COMPARE_PAIRS } from '@/data/net-organic-compare-pairs';
import { RU_COMPARE_PAIRS } from '@/data/ru-compare-pairs';
import { getComparePolicy, getModelYearIndexability } from './seoIndexing';
import type { CarMake } from '@/data/cars';

export const HE_BASE = 'https://carissues.co.il';
export const EN_BASE = 'https://en.carissues.co.il';

/** A model without an expert review gets into the English sitemap with this many owner reviews. */
export const EN_MIN_OWNER_REVIEWS = 1;

export const EN_CHILD_SITEMAPS = ['static', 'makes', 'models', 'compare'] as const;
export type EnChildSitemap = (typeof EN_CHILD_SITEMAPS)[number];

/** carissues.net / www.carissues.net: 301s every page to en.carissues.co.il since the move. */
export function isLegacyNetHost(h: string) {
  return h === 'carissues.net' || h === 'www.carissues.net';
}

/** When carissues.net started 301ing to en.carissues.co.il. */
const NET_MOVED = '2026-11-29';

/**
 * The carissues.net sitemaps list the old carissues.net URLs (lastmod = the move date)
 * so Google recrawls them, follows the 301s and passes their signals to en.carissues.co.il.
 */
export function toLegacyNet<T extends { url: string; lastModified?: unknown }>(entries: T[]): T[] {
  return entries.map((e) => ({ ...e, url: e.url.replace(EN_BASE, 'https://carissues.net'), lastModified: NET_MOVED }));
}

export function isEnHost(h: string) {
  return h === 'carissues.net' || h === 'www.carissues.net' || h.startsWith('en.');
}

function toTrimSlug(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const STATIC_PAGES: { path: string; changeFrequency: 'daily' | 'weekly' | 'monthly'; priority: number }[] = [
  { path: '', changeFrequency: 'daily', priority: 1.0 },
  { path: '/news', changeFrequency: 'daily', priority: 0.7 },
  { path: '/cars', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/cars/compare', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/rankings', changeFrequency: 'daily', priority: 0.7 },
  { path: '/repairs', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/checklist', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/tco', changeFrequency: 'monthly', priority: 0.75 },
  { path: '/vehicle-lookup', changeFrequency: 'monthly', priority: 0.8 },
  { path: '/recall-check', changeFrequency: 'monthly', priority: 0.8 },
  { path: '/motorcycle-check', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/disabled-tag-check', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/israel-car-stats', changeFrequency: 'monthly', priority: 0.8 },
  { path: '/chinese-cars', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/about', changeFrequency: 'monthly', priority: 0.4 },
  { path: '/contact', changeFrequency: 'monthly', priority: 0.3 },
  { path: '/terms', changeFrequency: 'monthly', priority: 0.2 },
  { path: '/privacy', changeFrequency: 'monthly', priority: 0.2 },
];

/** Not on the English site. */
const NOT_EN_PATHS = ['/about'];

// ── XML ──────────────────────────────────────────────────────────────────────────────

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function fmtDate(d: string | Date | undefined) {
  if (!d) return undefined;
  return typeof d === 'string' ? d : d.toISOString();
}

export function urlsetXml(entries: MetadataRoute.Sitemap): string {
  const body = entries.map((e) => {
    const lastmod = fmtDate(e.lastModified as string | Date | undefined);
    return '<url>\n'
      + `<loc>${esc(e.url)}</loc>\n`
      + (lastmod ? `<lastmod>${lastmod}</lastmod>\n` : '')
      + (e.changeFrequency ? `<changefreq>${e.changeFrequency}</changefreq>\n` : '')
      + (e.priority != null ? `<priority>${e.priority}</priority>\n` : '')
      + '</url>\n';
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}</urlset>\n`;
}

export function sitemapIndexXml(children: { url: string; lastModified?: string }[]): string {
  const body = children.map((c) =>
    `<sitemap>\n<loc>${esc(c.url)}</loc>\n${c.lastModified ? `<lastmod>${c.lastModified}</lastmod>\n` : ''}</sitemap>\n`,
  ).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}</sitemapindex>\n`;
}

export function xmlResponse(xml: string, status = 200) {
  return new Response(xml, {
    status,
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' },
  });
}

// ── Hebrew (carissues.co.il): full catalogue ────────────────────────────────────────

export async function heSitemapEntries(): Promise<MetadataRoute.Sitemap> {
  const BASE = HE_BASE;
  const [makes, news, motoMakes] = await Promise.all([
    getAllMakes().catch(() => []),
    getLatestNews(200, 0, 'he').catch(() => []),
    getAllMotoMakes().catch(() => []),
  ]);

  const makeUrls = makes.map((make) => ({ url: `${BASE}/cars/${make.slug}`, changeFrequency: 'weekly' as const, priority: 0.8 }));
  const modelUrls = makes.flatMap((make) => make.models.map((model) => ({
    url: `${BASE}/cars/${make.slug}/${model.slug}`, changeFrequency: 'daily' as const, priority: 0.9,
  })));
  const issuesUrls = makes.flatMap((make) => make.models.map((model) => ({
    url: `${BASE}/cars/${make.slug}/${model.slug}/issues`, changeFrequency: 'weekly' as const, priority: 0.8,
  })));
  // Only pages that serve `index` (lib/seoIndexing, the rule the pages themselves use): the
  // sitemap used to list every year and every same-category pair, and 42 of 100 sampled
  // sitemap URLs were noindex (Search Console, 2026-12-15). If the rules can't be loaded,
  // fall back to the full lists - the pages fail open to `index` in that case too.
  const [yearIndexable, comparePolicy] = await Promise.all([
    getModelYearIndexability().catch((err) => { console.error('[sitemap] year rule', err); return null; }),
    getComparePolicy().catch((err) => { console.error('[sitemap] compare rule', err); return null; }),
  ]);

  // Every indexable year in car_models.years - new model years (e.g. 2027) appear automatically.
  const yearUrls = makes.flatMap((make) => make.models.flatMap((model) => (model.years ?? [])
    .filter((year) => !yearIndexable || yearIndexable(make.slug, model.slug, year, model.years ?? []))
    .map((year) => ({
      url: `${BASE}/cars/${make.slug}/${model.slug}/${year}`, changeFrequency: 'weekly' as const, priority: 0.7,
    }))));

  const trims = await dbAll<{ make_slug: string; model_slug: string; name: string }>(
    'SELECT make_slug, model_slug, name FROM car_trims',
  ).catch(() => []);
  // The same trim name repeats across many model years, so many rows slugify to the
  // same URL - dedupe. Also drop names that slugify to an empty string (e.g. a name
  // with no a-z0-9 characters), which would otherwise produce a bare "/trim/" URL.
  const seenTrimUrls = new Set<string>();
  const trimUrls: MetadataRoute.Sitemap = [];
  for (const t of trims) {
    const slug = toTrimSlug(t.name);
    if (!slug) continue;
    const url = `${BASE}/cars/${t.make_slug}/${t.model_slug}/trim/${slug}`;
    if (seenTrimUrls.has(url)) continue;
    seenTrimUrls.add(url);
    trimUrls.push({ url, changeFrequency: 'weekly', priority: 0.75 });
  }

  // Curated pairs (top-clicked + searched) first, then every other pair the compare policy
  // indexes. Without the policy: all same-category pairs, as before.
  const compareUrls: MetadataRoute.Sitemap = [];
  const have = new Set<string>();
  for (const p of curatedPairs(makes)) {
    const url = `${BASE}${p.path}`;
    if (have.has(url)) continue;
    have.add(url);
    compareUrls.push({ url, changeFrequency: 'weekly' as const, priority: 0.7 });
  }
  const pairKeys: [string, string][] = comparePolicy ? comparePolicy.pairs() : [];
  if (!comparePolicy) {
    const flat = makes.flatMap((m) => m.models.map((mo) => ({ key: `${m.slug}/${mo.slug}`, category: mo.category })));
    for (let i = 0; i < flat.length; i++) {
      for (let j = i + 1; j < flat.length; j++) {
        if (flat[i].category === flat[j].category) pairKeys.push([flat[i].key, flat[j].key]);
      }
    }
  }
  for (const [a, b] of pairKeys) {
    const [c1, c2] = [a, b].sort();
    const url = `${BASE}/cars/compare/${c1}/${c2}`;
    if (have.has(url)) continue;
    have.add(url);
    compareUrls.push({ url, changeFrequency: 'weekly' as const, priority: 0.65 });
  }

  const newsUrls: MetadataRoute.Sitemap = news.map((n) => ({
    url: `${BASE}${newsPath(n)}`,
    lastModified: n.published_at ? new Date(n.published_at) : undefined,
    changeFrequency: 'monthly' as const,
    priority: 0.6,
  }));

  // Motorcycles (Hebrew site only)
  const motoUrls: MetadataRoute.Sitemap = motoMakes.length ? [
    { url: `${BASE}/motorcycles`, changeFrequency: 'weekly' as const, priority: 0.8 },
    ...motoMakes.map((m) => ({ url: `${BASE}/motorcycles/${m.slug}`, changeFrequency: 'weekly' as const, priority: 0.7 })),
    ...motoMakes.flatMap((m) => m.models.map((mo) => ({
      url: `${BASE}/motorcycles/${m.slug}/${mo.slug}`, changeFrequency: 'weekly' as const, priority: 0.8,
    }))),
  ] : [];

  return [
    ...STATIC_PAGES.map((s) => ({ url: `${BASE}${s.path}`, changeFrequency: s.changeFrequency, priority: s.priority })),
    ...makeUrls, ...modelUrls, ...issuesUrls, ...yearUrls, ...trimUrls, ...compareUrls, ...newsUrls, ...motoUrls,
  ];
}

// ── English (carissues.net): content-backed pages only ──────────────────────────────

const maxDate = (...ds: (string | undefined)[]) => ds.filter(Boolean).sort().pop();

interface EnData {
  makes: CarMake[];
  /** "make/model" → YYYY-MM-DD of the latest content change, for models that qualify. */
  models: Map<string, string | undefined>;
  newsLatest?: string;
}

async function loadEnData(): Promise<EnData> {
  const [makes, rows, news] = await Promise.all([
    getAllMakes().catch(() => [] as CarMake[]),
    dbAll<{ k: string; expert: number; owners: number; lastmod: string | null }>(
      `SELECT k, MAX(expert) AS expert, SUM(owners) AS owners, MAX(d) AS lastmod FROM (
         SELECT make_slug || '/' || model_slug AS k, 1 AS expert, 0 AS owners, substr(scraped_at, 1, 10) AS d FROM expert_reviews WHERE year IS NULL
         UNION ALL SELECT make_slug || '/' || model_slug, 0, 1, substr(created_at, 1, 10) FROM reviews
         UNION ALL SELECT make_slug || '/' || model_slug, 0, 0, substr(scraped_at, 1, 10) FROM known_issues
       ) GROUP BY k`,
    ).catch(() => []),
    getLatestNews(1, 0, 'en').catch(() => []),
  ]);
  const models = new Map<string, string | undefined>();
  for (const r of rows) {
    if (r.expert || r.owners >= EN_MIN_OWNER_REVIEWS) models.set(r.k, r.lastmod ?? undefined);
  }
  const p = news[0]?.published_at;
  return { makes, models, newsLatest: p ? new Date(p).toISOString().slice(0, 10) : undefined };
}

function enEntries(d: EnData): Record<EnChildSitemap, MetadataRoute.Sitemap> {
  const BASE = EN_BASE;
  const catalogueLatest = maxDate(...d.models.values());

  const models: MetadataRoute.Sitemap = [];
  const makes: MetadataRoute.Sitemap = [];
  for (const make of d.makes) {
    const own = make.models
      .map((mo) => ({ mo, key: `${make.slug}/${mo.slug}` }))
      .filter(({ key }) => d.models.has(key));
    for (const { mo, key } of own) {
      models.push({ url: `${BASE}/cars/${make.slug}/${mo.slug}`, lastModified: d.models.get(key), changeFrequency: 'weekly', priority: 0.9 });
    }
    makes.push({
      url: `${BASE}/cars/${make.slug}`,
      lastModified: maxDate(...own.map(({ key }) => d.models.get(key))),
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  const compare: MetadataRoute.Sitemap = resolvePairs(d.makes, [
    ...curatedPairs(d.makes).map((p) => [p.a.key, p.b.key] as const),
    ...NET_ORGANIC_COMPARE_PAIRS,
  ]).map((p) => ({
    url: `${BASE}${p.path}`,
    lastModified: maxDate(d.models.get(p.a.key), d.models.get(p.b.key)),
    changeFrequency: 'weekly',
    priority: 0.7,
  }));

  const datedStatic: Record<string, string | undefined> = {
    '': catalogueLatest, '/cars': catalogueLatest, '/cars/compare': catalogueLatest, '/rankings': catalogueLatest, '/news': d.newsLatest,
  };
  const statics: MetadataRoute.Sitemap = [...STATIC_PAGES.filter((s) => !NOT_EN_PATHS.includes(s.path)), { path: '/embed', changeFrequency: 'monthly' as const, priority: 0.6 }].map((s) => ({
    url: `${BASE}${s.path}`, lastModified: datedStatic[s.path], changeFrequency: s.changeFrequency, priority: s.priority,
  }));

  // Every en. page changed on the move date: its rel=canonical stopped pointing at carissues.net
  // and started pointing at itself. Google crawled most of them before that (Nov 7-10, canonical
  // = .net) and still files them as "Alternate page with proper canonical tag" / "Google chose
  // carissues.net". A lastmod older than the move gives it no reason to come back, so none may be.
  const sinceMove = (entries: MetadataRoute.Sitemap) =>
    entries.map((e) => ({ ...e, lastModified: maxDate(e.lastModified as string | undefined, NET_MOVED) }));
  return { static: sinceMove(statics), makes: sinceMove(makes), models: sinceMove(models), compare: sinceMove(compare) };
}

export async function enSitemapIndex(): Promise<{ url: string; lastModified?: string }[]> {
  const all = enEntries(await loadEnData());
  return EN_CHILD_SITEMAPS.map((name) => ({
    url: `${EN_BASE}/sitemaps/${name}.xml`,
    lastModified: maxDate(...all[name].map((e) => e.lastModified as string | undefined)),
  }));
}

export async function enChildSitemap(name: EnChildSitemap): Promise<MetadataRoute.Sitemap> {
  return enEntries(await loadEnData())[name];
}

// ── Russian (carissues.co.il/ru) ────────────────────────────────────────────────────

/**
 * When the /ru pages' content last changed (2026-12-28: the whole site has Russian pages). Update this date whenever the Russian pages
 * change, so search engines recrawl them; leave it alone otherwise, because Google
 * ignores lastmod on sites where it changes without the content changing.
 */
const RU_PAGES_UPDATED = new Date('2026-12-28T12:00:00Z');

/**
 * /sitemaps/ru.xml on the Hebrew host: the pages whose content is in Russian. Model-year and
 * trim pages, and compare pages outside the curated pairs, are left out: their longer texts
 * are not translated yet.
 */
export async function ruSitemapEntries(): Promise<MetadataRoute.Sitemap> {
  const [makes, motoMakes, news] = await Promise.all([
    getAllMakes().catch(() => [] as CarMake[]),
    getAllMotoMakes().catch(() => []),
    getLatestNews(200, 0, 'ru').catch(() => []),
  ]);
  const page = (path: string, priority: number, changeFrequency: 'daily' | 'weekly' | 'monthly' = 'weekly') =>
    ({ url: `${HE_BASE}/ru${path}`, lastModified: RU_PAGES_UPDATED, changeFrequency, priority });
  return [
    ...STATIC_PAGES.map((s) => page(s.path, s.priority, s.changeFrequency)),
    ...makes.flatMap((m) => [
      page(`/cars/${m.slug}`, 0.7),
      ...m.models.flatMap((mo) => [page(`/cars/${m.slug}/${mo.slug}`, 0.8), page(`/cars/${m.slug}/${mo.slug}/issues`, 0.7)]),
    ]),
    ...(motoMakes.length ? [page('/motorcycles', 0.7)] : []),
    ...motoMakes.flatMap((m) => [
      page(`/motorcycles/${m.slug}`, 0.6),
      ...m.models.map((mo) => page(`/motorcycles/${m.slug}/${mo.slug}`, 0.7)),
    ]),
    ...news.map((n) => ({ ...page(newsPath(n), 0.5, 'monthly'), ...(n.published_at ? { lastModified: new Date(n.published_at) } : {}) })),
    // The one Arabic page (pilot)
    { url: `${HE_BASE}/ar/vehicle-lookup`, lastModified: new Date('2026-12-21T12:00:00Z'), changeFrequency: 'weekly', priority: 0.9 },
    ...resolvePairs(makes, RU_COMPARE_PAIRS).map((p) => ({
      url: `${HE_BASE}/ru${p.path}`, lastModified: RU_PAGES_UPDATED, changeFrequency: 'weekly' as const, priority: 0.7,
    })),
  ];
}
