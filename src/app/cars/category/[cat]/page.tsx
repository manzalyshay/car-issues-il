import { getTr } from '@/lib/tr';
import type { Metadata } from 'next';
import Link from '@/components/LocaleLink';
import { getAllMakes } from '@/lib/carsDb';
import { getHostLocale, getBaseUrl } from '@/lib/hostLocale';
import { uiStrings } from '@/lib/translationsAll';
import { dbAll } from '@/lib/db';
import { getAllAiScores, blendWithOwnerRating } from '@/lib/aiScore';
import { getAllHeadlineTestAverages } from '@/lib/proReviewScores';
import { blendWithTestScore } from '@/lib/proReviewScoreLabels';
import { notFound } from 'next/navigation';
import CategoryGrid, { type GridModel } from './CategoryGrid';
import EvHubSections, { evHubFaqs, type EvHubModel } from './EvHubSections';
import { getEvModelStats, isCurrentEv, type EvModelStats } from '@/lib/evHub';

/**
 * The electric hub lists every model with Israeli electric trims, not just
 * category='electric': pure EVs filed as SUVs/sedans (Geely EX5, Deepal S05, Lynk & Co 02,
 * Mercedes EQA...) and the EV versions of mixed models (Kona, Niro, 2008) were missing.
 */
async function loadEvHub(makes: Awaited<ReturnType<typeof getAllMakes>>) {
  const stats = await getEvModelStats().catch(() => new Map<string, EvModelStats>());
  const years = [...stats.values()].map((s) => s.latestYear ?? 0);
  const year = years.length ? Math.max(...years) : new Date().getFullYear();
  const hub: EvHubModel[] = [];
  let fleetAsOf: string | null = null;
  for (const make of makes) {
    for (const model of make.models) {
      const st = stats.get(`${make.slug}/${model.slug}`);
      if (!st || !isCurrentEv(st, year)) continue;
      const suffixHe = st.evOnly ? '' : ' (חשמלי)';
      const suffixEn = st.evOnly ? '' : ' Electric';
      hub.push({
        stats: st,
        nameHe: `${make.nameHe} ${model.nameHe}${suffixHe}`,
        nameEn: `${make.nameEn} ${model.nameEn}${suffixEn}`,
        fleet: st.evOnly ? model.activeVehiclesIl ?? null : null,
      });
      if (!fleetAsOf && model.activeVehiclesIlAsOf) fleetAsOf = model.activeVehiclesIlAsOf;
    }
  }
  return { stats, year, hub, fleetAsOf };
}

export const revalidate = 3600; // cache 1 hour

interface Props { params: Promise<{ cat: string }> }

// Maps URL slug → DB categories
const CAT_DB_CATEGORIES: Record<string, string[]> = {
  suv:      ['suv', 'crossover', 'pickup'],
  electric: ['electric'],
  sedan:    ['sedan'],
  hatchback:['hatchback'],
  sports:   ['coupe', 'sports'],
  minivan:  ['van', 'minivan', 'mpv'],
  pickup:   ['pickup'],
  hybrid:   ['sedan', 'hatchback', 'suv', 'crossover', 'electric'],
};

const VALID_CATS = Object.keys(CAT_DB_CATEGORIES);

const CAT_LABELS: Record<string, { he: string; en: string; icon: string; desc_he: string; desc_en: string }> = {
  suv:      { icon: '🚐', he: 'רכבי SUV וקרוסאובר', en: 'SUV & Crossover', desc_he: 'דירוג כל דגמי ה-SUV והקרוסאובר הנמכרים בישראל - ביקורות בעלי רכב, ציוני מומחים, מודל תלת-ממד ועלויות תחזוקה.', desc_en: 'Ranked SUV & crossover models sold in Israel - owner reviews, expert scores, 3D models and maintenance costs.' },
  electric: { icon: '⚡', he: 'רכבים חשמליים', en: 'Electric Vehicles', desc_he: 'דירוג רכבי החשמל הנמכרים בישראל - ביקורות בעלי רכב, ציוני מומחים, מודל תלת-ממד והשוואת מחירים.', desc_en: 'Ranked electric car models sold in Israel - owner reviews, expert scores, 3D models and price comparison.' },
  sedan:    { icon: '🚗', he: 'סדאן', en: 'Sedan', desc_he: 'דירוג דגמי הסדאן הנמכרים בישראל - ביקורות בעלי רכב, ציוני מומחים, מודל תלת-ממד ועלויות תחזוקה.', desc_en: 'Ranked sedan models sold in Israel - owner reviews, expert scores, 3D models and maintenance costs.' },
  hatchback:{ icon: '🚗', he: "האצ'בק", en: 'Hatchback', desc_he: "דירוג דגמי האצ'בק הנמכרים בישראל - ביקורות בעלי רכב, ציוני מומחים, מודל תלת-ממד ועלויות תחזוקה.", desc_en: 'Ranked hatchback models sold in Israel - owner reviews, expert scores, 3D models and maintenance costs.' },
  sports:   { icon: '🏎', he: 'רכבי ספורט', en: 'Sports Cars', desc_he: 'דירוג רכבי הספורט והקופה הנמכרים בישראל - ביצועים, ביקורות בעלי רכב, מודל תלת-ממד ועלויות תחזוקה.', desc_en: 'Ranked sports and coupe models sold in Israel - performance, owner reviews, 3D models and running costs.' },
  minivan:  { icon: '👨‍👩‍👧', he: 'רכבי משפחה', en: 'Family / MPV', desc_he: 'דירוג מיניוואנים ורכבי המשפחה הנמכרים בישראל - מקום, נוחות, ביקורות בעלי רכב ומודל תלת-ממד.', desc_en: 'Ranked minivan and family car models sold in Israel - space, comfort, owner reviews and 3D models.' },
  pickup:   { icon: '🚐', he: 'רכבי מסחרי ואוף-רוד', en: 'Commercial & Off-Road', desc_he: 'דירוג טנדרים ורכבי המסחרי הנמכרים בישראל - ביקורות, ביצועים ומודל תלת-ממד.', desc_en: 'Ranked pickup trucks and commercial vehicles sold in Israel - reviews, performance and 3D models.' },
  hybrid:   { icon: '🍃', he: 'היברידי', en: 'Hybrid', desc_he: 'דירוג הרכבים ההיברידיים הנמכרים בישראל - חיסכון בדלק, ביקורות בעלי רכב ומודל תלת-ממד.', desc_en: 'Ranked hybrid car models sold in Israel - fuel savings, owner reviews and 3D models.' },
};

// Nav chips shown on category pages
const NAV_CATS = ['suv', 'sedan', 'electric', 'hatchback', 'sports', 'minivan', 'hybrid'];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tr = await getTr();
  const { cat } = await params;
  if (!VALID_CATS.includes(cat)) return {};
  const locale = await getHostLocale();
  const base = getBaseUrl(locale);
  const label = CAT_LABELS[cat]!;
  // The root layout's title template appends " | CarIssues".
  let title = locale !== 'he' ? tr`${tr(label.en)} Cars` : `${label.he} בישראל`;
  let description = locale !== 'he' ? tr(label.desc_en) : label.desc_he;
  if (cat === 'electric') {
    const { year, hub } = await loadEvHub(await getAllMakes().catch(() => []));
    const prices = hub.map((m) => m.stats.priceFrom!).sort((a, b) => a - b);
    const ranges = hub.map((m) => m.stats.rangeMaxKm).filter((v): v is number => v != null);
    const from = prices.length ? `₪${prices[0].toLocaleString('en-US')}` : null;
    title = locale !== 'he'
      ? tr`Electric Cars in Israel ${year}: Prices, Range & Problems`
      : `רכבים חשמליים בישראל ${year} – מחירים, טווח נסיעה ובעיות`;
    description = locale !== 'he'
      ? tr`All ${hub.length} electric cars on sale in Israel${from ? tr` from ${from}` : ''}: list prices, WLTP range${ranges.length ? tr` up to ${Math.max(...ranges)} km` : ''}, battery size, common problems and owner reviews.`
      : `כל ${hub.length} הרכבים החשמליים בישראל${from ? ` מ-${from}` : ''}: מחירון, טווח נסיעה WLTP${ranges.length ? ` עד ${Math.max(...ranges)} ק"מ` : ''}, קיבולת סוללה, בעיות נפוצות וחוות דעת בעלים.`;
  }
  return {
    title,
    description,
    alternates: { canonical: `${base}/cars/category/${cat}`, languages: { he: `https://carissues.co.il/cars/category/${cat}`, 'ru-IL': `https://carissues.co.il/ru/cars/category/${cat}`, en: `https://en.carissues.co.il/cars/category/${cat}`, 'x-default': `https://en.carissues.co.il/cars/category/${cat}` } },
  };
}

export default async function CategoryPage({ params }: Props) {
  const tr = await getTr();
  const { cat } = await params;
  if (!VALID_CATS.includes(cat)) notFound();

  const [locale, makes] = await Promise.all([getHostLocale(), getAllMakes().catch(() => [])]);
  const isEn = locale !== 'he';
  const label = CAT_LABELS[cat]!;
  const dbCategories = CAT_DB_CATEGORIES[cat]!;
  const cp = uiStrings(locale).carsPage;
  const ev = cat === 'electric' ? await loadEvHub(makes) : null;

  // Fetch review counts, AI scores, verified test scores and 3D models in parallel
  const [reviewCounts, aiScores, testScoreAvgs, models3d] = await Promise.all([
    dbAll<{ make_slug: string; model_slug: string; cnt: number; avg_rating: number }>(
      'SELECT make_slug, model_slug, COUNT(*) as cnt, AVG(rating) as avg_rating FROM reviews GROUP BY make_slug, model_slug',
    ).catch(() => [] as { make_slug: string; model_slug: string; cnt: number; avg_rating: number }[]),
    getAllAiScores().catch(() => ({} as Record<string, { score: number; confidence: 'high' | 'medium' | 'low' }>)),
    getAllHeadlineTestAverages().catch(() => new Map<string, number>()),
    dbAll<{ make_slug: string; model_slug: string; sketchfab_uid: string; sketchfab_name: string; sketchfab_author: string; year_from: number | null; year_to: number | null }>(
      'SELECT make_slug, model_slug, sketchfab_uid, sketchfab_name, sketchfab_author, year_from, year_to FROM car_3d_models WHERE hidden IS NOT 1',
    ).catch(() => [] as { make_slug: string; model_slug: string; sketchfab_uid: string; sketchfab_name: string; sketchfab_author: string; year_from: number | null; year_to: number | null }[]),
  ]);
  // Verified external test scores blended in as one more input, same as model pages.

  const countMap: Record<string, number> = {};
  const ratingMap: Record<string, number> = {};
  for (const r of reviewCounts) {
    countMap[`${r.make_slug}/${r.model_slug}`] = r.cnt;
    ratingMap[`${r.make_slug}/${r.model_slug}`] = r.avg_rating;
  }
  // Keep only the most recent 3D model entry per car (open-ended yearTo wins, else highest yearFrom)
  const model3dBest: Record<string, { uid: string; name: string; author: string; yearFrom: number | null; yearTo: number | null }> = {};
  for (const r of models3d) {
    const key = `${r.make_slug}/${r.model_slug}`;
    const existing = model3dBest[key];
    const isBetter = !existing
      || (r.year_to == null && existing.yearTo != null)
      || ((r.year_to == null) === (existing.yearTo == null) && (r.year_from ?? -Infinity) > (existing.yearFrom ?? -Infinity));
    if (isBetter) {
      model3dBest[key] = { uid: r.sketchfab_uid, name: r.sketchfab_name, author: r.sketchfab_author, yearFrom: r.year_from, yearTo: r.year_to };
    }
  }
  const model3dMap: Record<string, { uid: string; name: string; author: string }> = {};
  for (const [key, v] of Object.entries(model3dBest)) model3dMap[key] = { uid: v.uid, name: v.name, author: v.author };

  // Build models list
  const models: GridModel[] = [];
  for (const make of makes) {
    for (const model of make.models) {
      const key = `${make.slug}/${model.slug}`;
      const evStats = ev?.stats.get(key) ?? null;
      if (!dbCategories.includes(model.category) && !evStats) continue;
      const ai = aiScores[key] ?? null;
      const avgRating = ratingMap[key] ?? null;
      const reviewCount = countMap[key] ?? 0;
      let expertScore = ai != null ? blendWithOwnerRating(ai.score, avgRating, reviewCount) : null;
      const testAvg = testScoreAvgs.get(key) ?? null;
      if (expertScore != null && testAvg != null) expertScore = blendWithTestScore(expertScore, testAvg);
      models.push({
        makeSlug: make.slug,
        modelSlug: model.slug,
        makeNameHe: make.nameHe,
        makeNameEn: make.nameEn,
        modelNameHe: model.nameHe,
        modelNameEn: model.nameEn,
        logoUrl: make.logoUrl,
        imageUrl: model.leadingImageUrl ?? null,
        sketchfab: model3dMap[key] ?? null,
        expertScore,
        expertScoreConfidence: ai?.confidence ?? null,
        avgRating,
        reviewCount,
        ...(ev && evStats && isCurrentEv(evStats, ev.year)
          ? { priceFrom: evStats.priceFrom, rangeMaxKm: evStats.rangeMaxKm }
          : {}),
      });
    }
  }

  // Sort by owner rating/review activity, not by test score - a single test
  // number isn't a ranking signal for a mixed list spanning many models.
  models.sort((a, b) => {
    const sa = a.expertScore ?? (a.reviewCount > 0 ? a.avgRating ?? 0 : -1);
    const sb = b.expertScore ?? (b.reviewCount > 0 ? b.avgRating ?? 0 : -1);
    return sb - sa || b.reviewCount - a.reviewCount || a.makeNameEn.localeCompare(b.makeNameEn);
  });

  const title = ev
    ? (isEn ? tr`Electric Cars in Israel ${ev.year}` : `רכבים חשמליים בישראל ${ev.year}`)
    : (isEn ? tr(label.en) : label.he);
  const base = isEn ? 'https://en.carissues.co.il' : 'https://carissues.co.il';
  const evJsonLd = ev
    ? [
        {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: title,
          itemListElement: models.slice(0, 50).map((m, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: `${base}/cars/${m.makeSlug}/${m.modelSlug}`,
            name: isEn ? `${m.makeNameEn} ${m.modelNameEn}` : `${m.makeNameHe} ${m.modelNameHe}`,
          })),
        },
        ...(() => {
          const faqs = evHubFaqs({ models: ev.hub, year: ev.year, fleetAsOf: ev.fleetAsOf, isEn }, tr);
          return faqs.length
            ? [{
                '@context': 'https://schema.org',
                '@type': 'FAQPage',
                mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
              }]
            : [];
        })(),
      ]
    : null;

  return (
    <div className="page-section">
      {evJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(evJsonLd).replace(/</g, '\\u003c') }} />
      )}
      <div className="container">
        {/* Breadcrumb */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: 20, flexWrap: 'wrap' }}>
          <Link href="/" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{cp.home ?? 'Home'}</Link>
          <span>›</span>
          <Link href="/cars" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{cp.makes}</Link>
          <span>›</span>
          <span style={{ color: 'var(--text)' }}>{title}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <span style={{ fontSize: '1.75rem' }}>{label.icon}</span>
          <h1 style={{ fontSize: 'clamp(1.5rem, 4vw, 2rem)', fontWeight: 900, margin: 0 }}>{title}</h1>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', background: 'var(--bg-muted)', padding: '2px 10px', borderRadius: 999, fontWeight: 600 }}>
            {models.length}
          </span>
        </div>
        {ev ? (
          <EvHubSections models={ev.hub} year={ev.year} fleetAsOf={ev.fleetAsOf} isEn={isEn} />
        ) : (
          <p style={{ color: 'var(--text-muted)', marginBottom: 28, fontSize: '0.9375rem' }}>
            {isEn ? tr(label.desc_en) : label.desc_he}
          </p>
        )}

        {/* Category nav chips */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 32 }}>
          {NAV_CATS.map(c => (
            <Link key={c} href={`/cars/category/${c}`} style={{
              padding: '6px 16px', borderRadius: 999, fontSize: '0.8125rem', fontWeight: 600,
              textDecoration: 'none',
              background: c === cat ? 'var(--accent)' : 'var(--surface)',
              color: c === cat ? '#fff' : 'var(--text-muted)',
              border: `1px solid ${c === cat ? 'var(--accent)' : 'var(--border)'}`,
            }}>
              {CAT_LABELS[c]?.icon} {isEn ? tr(CAT_LABELS[c]?.en ?? '') : CAT_LABELS[c]?.he}
            </Link>
          ))}
        </div>

        {models.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>{isEn ? tr('No models found.') : 'לא נמצאו דגמים.'}</p>
        ) : (
          <CategoryGrid models={isEn ? models.map((m) => ({ ...m, makeNameHe: '', modelNameHe: '' })) : models} isEn={isEn} />
        )}
      </div>
    </div>
  );
}
