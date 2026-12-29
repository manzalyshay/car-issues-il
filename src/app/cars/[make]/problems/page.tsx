import { getTr } from '@/lib/tr';
import type { Metadata } from 'next';
import Link from '@/components/LocaleLink';
import { notFound } from 'next/navigation';
import { getMakeBySlug } from '@/lib/carsDb';
import { dbAll } from '@/lib/db';
import { getRecallsForPage } from '@/lib/recallsForPage';
import { getRuMap } from '@/lib/textTranslations';
import MakeLogo from '@/components/MakeLogo';
import { getHostLocale, getBaseUrl } from '@/lib/hostLocale';
import { makeShareImages } from '@/lib/ogShare';
import { uiStrings } from '@/lib/translationsAll';
import MakeServiceBox from '@/components/MakeServiceBox';

export const revalidate = 86400;

interface Props { params: Promise<{ make: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tr = await getTr();
  const { make: makeSlug } = await params;
  const [locale, make] = await Promise.all([getHostLocale(), getMakeBySlug(makeSlug)]);
  if (!make) return {};
  const base = getBaseUrl(locale);
  const isEn = locale !== 'he';
  const url = `${base}/cars/${make.slug}/problems`;
  return {
    title: isEn
      ? tr`${make.nameEn} Common Problems & Recalls | CarIssues`
      : `בעיות נפוצות וריקולים ב${make.nameHe} | CarIssues`,
    description: isEn
      ? tr`All known ${make.nameEn} problems, recalls, and reported issues across every model - based on official recall data and real owner reviews.`
      : `כל הבעיות הנפוצות, הריקולים והתקלות המדווחות בדגמי ${make.nameHe} - מבוסס על נתוני ריקולים רשמיים וביקורות בעלים.`,
    alternates: {
      canonical: url,
      languages: {
        he: `https://carissues.co.il/cars/${make.slug}/problems`, 'ru-IL': `https://carissues.co.il/ru/cars/${make.slug}/problems`,
        en: `https://en.carissues.co.il/cars/${make.slug}/problems`,
        'x-default': `https://en.carissues.co.il/cars/${make.slug}/problems`,
      },
    },
    openGraph: { title: isEn ? tr`${make.nameEn} Problems & Recalls` : `בעיות ב${make.nameHe}`, url, images: await makeShareImages(make, locale) },
  };
}

export default async function MakeProblemsPage({ params }: Props) {
  const tr = await getTr();
  const { make: makeSlug } = await params;
  const [locale, make] = await Promise.all([getHostLocale(), getMakeBySlug(makeSlug)]);
  if (!make) notFound();

  const cp = uiStrings(locale).carsPage;
  const isEn = locale !== 'he';
  const makeName = isEn ? make.nameEn : make.nameHe;
  const base = getBaseUrl(locale);

  // Fetch expert reviews (cons/pros) and recall counts for all models of this make.
  // Recall counts are Israeli + US for the model years the site covers, the same number
  // each model page shows.
  const [expertRows, recallCounts] = await Promise.all([
    dbAll<{ model_slug: string; cons: string | null; cons_en: string | null }>(
      'SELECT model_slug, cons, cons_en FROM expert_reviews WHERE make_slug = ? AND year IS NULL',
      makeSlug,
    ).catch(() => []),
    Promise.all(make.models.map((m) =>
      getRecallsForPage(make.nameEn, m.nameEn, m.years, locale).then((rs) => rs.length).catch(() => 0))),
  ]);

  // Build cons map. Russian: a list is shown once every item has its Russian.
  const parseList = (v: unknown): string[] => { try { const a = Array.isArray(v) ? v : JSON.parse(String(v ?? '[]')); return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []; } catch { return []; } };
  const ruSource = (r: { cons: string | null; cons_en: string | null }) => (parseList(r.cons).length ? parseList(r.cons) : parseList(r.cons_en));
  const ru = await getRuMap(() => expertRows.flatMap(ruSource), locale);
  const consMap: Record<string, string[]> = {};
  for (const r of expertRows) {
    const src = ruSource(r);
    consMap[r.model_slug] = ru ? (src.every((c) => ru.has(c)) ? src.map((c) => ru.get(c)!) : []) : parseList(isEn ? r.cons_en : r.cons);
  }

  // Recall count per model slug
  const recallMap: Record<string, number> = {};
  make.models.forEach((m, i) => { recallMap[m.slug] = recallCounts[i]; });
  const totalRecalls = recallCounts.reduce((a, b) => a + b, 0);

  // Build per-model issue summary, sorted by issue count descending
  const modelIssues = make.models
    .map((model) => ({
      slug: model.slug,
      nameHe: model.nameHe,
      nameEn: model.nameEn,
      years: model.years,
      cons: consMap[model.slug] ?? [],
      recallCount: recallMap[model.slug] ?? 0,
    }))
    .sort((a, b) => (b.cons.length + b.recallCount * 2) - (a.cons.length + a.recallCount * 2));

  const modelsWithIssues = modelIssues.filter((m) => m.cons.length > 0 || m.recallCount > 0);
  const modelsNoData = modelIssues.filter((m) => m.cons.length === 0 && m.recallCount === 0);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: isEn ? tr('Home') : 'בית', item: base },
          { '@type': 'ListItem', position: 2, name: isEn ? tr('Makes') : 'יצרנים', item: `${base}/cars` },
          { '@type': 'ListItem', position: 3, name: makeName, item: `${base}/cars/${make.slug}` },
          { '@type': 'ListItem', position: 4, name: isEn ? tr('Problems') : 'בעיות', item: `${base}/cars/${make.slug}/problems` },
        ],
      },
      modelsWithIssues.length > 0 && {
        '@type': 'FAQPage',
        mainEntity: modelsWithIssues.slice(0, 5).flatMap((m) => {
          const name = isEn ? `${make.nameEn} ${m.nameEn}` : `${make.nameHe} ${m.nameHe}`;
          const items = [];
          if (m.cons.length > 0) {
            items.push({
              '@type': 'Question',
              name: isEn ? tr`What are common problems with the ${name}?` : `מה הבעיות הנפוצות של ${name}?`,
              acceptedAnswer: { '@type': 'Answer', text: m.cons.join('. ') },
            });
          }
          if (m.recallCount > 0) {
            items.push({
              '@type': 'Question',
              name: isEn ? tr`Were there recalls for the ${name}?` : `האם היו ריקולים ל${name}?`,
              acceptedAnswer: { '@type': 'Answer', text: isEn ? tr`Yes, ${m.recallCount} recall${m.recallCount !== 1 ? tr('s were') : tr(' was')} recorded for the ${name}.` : `כן, תועד ${m.recallCount === 1 ? 'ריקול אחד' : `${m.recallCount} ריקולים`} ל${name}.` },
            });
          }
          return items;
        }),
      },
    ].filter(Boolean),
  };

  return (
    <div className="page-section">
      <div className="container" style={{ maxWidth: 860 }}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

        {/* Breadcrumb */}
        <nav style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 20, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <Link href="/cars" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{cp.makes}</Link>
          <span>›</span>
          <Link href={`/cars/${make.slug}`} style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{makeName}</Link>
          <span>›</span>
          <span>{isEn ? tr('Problems & Recalls') : 'בעיות ריקולים'}</span>
        </nav>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 28 }}>
          <MakeLogo logoUrl={make.logoUrl} nameEn={make.nameEn} size={44} />
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0, lineHeight: 1.2 }}>
              {isEn ? tr`${make.nameEn} - Common Problems & Recalls` : `${make.nameHe} - בעיות נפוצות וריקולים`}
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
              {isEn
                ? tr`${make.models.length} models · ${totalRecalls} total recall${totalRecalls !== 1 ? 's' : ''} · Based on official recall data (Israel and US) & owner reviews`
                : `${make.models.length} דגמים · ${totalRecalls === 1 ? 'ריקול אחד' : `${totalRecalls} ריקולים`} סה"כ · מבוסס על נתוני ריקולים רשמיים (ישראל וארה"ב) וביקורות בעלים`}
            </p>
          </div>
        </div>

        {/* Summary stats */}
        {totalRecalls > 0 && (
          <div style={{ display: 'flex', gap: 12, marginBottom: 32, flexWrap: 'wrap' }}>
            <div style={{ background: 'rgba(230,57,70,0.06)', border: '1px solid rgba(230,57,70,0.2)', borderRadius: 10, padding: '12px 20px', minWidth: 140, textAlign: 'center' }}>
              <div style={{ fontSize: '1.75rem', fontWeight: 900, color: '#e63946' }}>{totalRecalls}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>{isEn ? tr('Total Recalls') : 'סה"כ ריקולים'}</div>
            </div>
            <div style={{ background: 'rgba(234,179,8,0.06)', border: '1px solid rgba(234,179,8,0.25)', borderRadius: 10, padding: '12px 20px', minWidth: 140, textAlign: 'center' }}>
              <div style={{ fontSize: '1.75rem', fontWeight: 900, color: '#ca8a04' }}>{modelsWithIssues.length}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>{isEn ? tr('Models with Issues') : 'דגמים עם בעיות'}</div>
            </div>
          </div>
        )}

        {/* Models with issues */}
        {modelsWithIssues.length > 0 ? (
          <section style={{ marginBottom: 40 }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: 16 }}>
              {isEn ? tr('Issues by Model') : 'בעיות לפי דגם'}
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {modelsWithIssues.map((m) => {
                const name = isEn ? `${make.nameEn} ${m.nameEn}` : `${make.nameHe} ${m.nameHe}`;
                const yearRange = m.years.length > 0 ? `${m.years[m.years.length - 1]}–${m.years[0]}` : '';
                return (
                  <div key={m.slug} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '16px 18px' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: m.cons.length > 0 ? 12 : 0 }}>
                      <div>
                        <Link href={`/cars/${make.slug}/${m.slug}`} style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text)', textDecoration: 'none' }}>
                          {name}
                        </Link>
                        {yearRange && (
                          <span dir="ltr" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0 8px' }}>{yearRange}</span>
                        )}
                        <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                          {m.recallCount > 0 && (
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '2px 10px', borderRadius: 99, background: 'rgba(230,57,70,0.08)', border: '1px solid rgba(230,57,70,0.25)', color: '#e63946' }}>
                              {isEn ? tr`${m.recallCount} recall${m.recallCount === 1 ? '' : 's'}` : `${m.recallCount} ${m.recallCount === 1 ? 'ריקול' : 'ריקולים'}`}
                            </span>
                          )}
                          {m.cons.length > 0 && (
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '2px 10px', borderRadius: 99, background: 'rgba(234,179,8,0.08)', border: '1px solid rgba(234,179,8,0.25)', color: '#ca8a04' }}>
                              {isEn ? tr`${m.cons.length} known issues` : `${m.cons.length} בעיות מוכרות`}
                            </span>
                          )}
                        </div>
                      </div>
                      <Link href={`/cars/${make.slug}/${m.slug}/issues`} style={{
                        padding: '6px 14px', borderRadius: 8, fontSize: '0.8rem', fontWeight: 700,
                        background: 'var(--accent)', color: '#fff', textDecoration: 'none',
                        flexShrink: 0, whiteSpace: 'nowrap',
                      }}>
                        {isEn ? tr('View Issues') : 'לבעיות'}
                      </Link>
                    </div>
                    {m.cons.length > 0 && (
                      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {m.cons.slice(0, 3).map((con, i) => (
                          <li key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                            <span style={{ color: '#e63946', fontWeight: 700, flexShrink: 0, marginTop: 1 }}>✗</span>
                            <span>{con}</span>
                          </li>
                        ))}
                        {m.cons.length > 3 && (
                          <li style={{ fontSize: '0.78rem', color: 'var(--text-muted)', paddingInlineStart: 20 }}>
                            +{m.cons.length - 3} {isEn ? tr('more') : 'נוספות'}
                          </li>
                        )}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          <p style={{ color: 'var(--text-muted)', marginBottom: 32 }}>
            {isEn ? tr('No recorded issues found for this brand yet.') : 'לא נמצאו בעיות מתועדות עדיין עבור מותג זה.'}
          </p>
        )}

        {/* Models with no data (collapsed list) */}
        {modelsNoData.length > 0 && (
          <section style={{ marginBottom: 40 }}>
            <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: 10 }}>
              {isEn ? tr`${modelsNoData.length} models with no recorded issues` : `${modelsNoData.length} דגמים ללא בעיות מתועדות`}
            </h3>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {modelsNoData.map((m) => (
                <Link key={m.slug} href={`/cars/${make.slug}/${m.slug}/issues`} style={{
                  padding: '4px 12px', borderRadius: 99, fontSize: '0.78rem', fontWeight: 600,
                  background: 'var(--surface)', border: '1px solid var(--border)',
                  color: 'var(--text-muted)', textDecoration: 'none',
                }}>
                  {isEn ? m.nameEn : m.nameHe}
                </Link>
              ))}
            </div>
          </section>
        )}

        <MakeServiceBox makeSlug={make.slug} locale={locale} />

        {/* CTAs */}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', paddingTop: 8, borderTop: '1px solid var(--border)' }}>
          <Link href={`/cars/${make.slug}`} className="btn btn-outline" style={{ fontSize: '0.875rem' }}>
            {isEn ? tr`← All ${make.nameEn} Models` : `← כל דגמי ${make.nameHe}`}
          </Link>
          <Link href="/repairs" className="btn btn-outline" style={{ fontSize: '0.875rem' }}>
            {isEn ? tr('Repair Costs') : 'עלויות תיקון'}
          </Link>
        </div>
      </div>
    </div>
  );
}
