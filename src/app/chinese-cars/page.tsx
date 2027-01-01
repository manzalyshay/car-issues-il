/**
 * Chinese cars sold in Israel: every model of a Chinese brand with a current Israeli list price,
 * with its powertrains and how many are on the road. All figures come from the catalogue and the
 * price lists in D1, so the page updates itself.
 */
import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import Link from '@/components/LocaleLink';
import { getTr } from '@/lib/tr';
import { getAllMakes } from '@/lib/carsDb';
import { getHostLocale, getBaseUrl } from '@/lib/hostLocale';
import { bannerImages } from '@/lib/ogShare';
import { getIsraelListPrices } from '@/lib/israelPricesDb';
import { fmtIlsEn } from '@/lib/israelPrice';

export const revalidate = 86400;

const PATH = '/chinese-cars';
/** car_makes.country of Chinese brands ("סין", and "סין / בריטניה" for MG). */
const CHINA = 'סין';

const ENGINE: Record<string, { he: string; en: string }> = {
  electric: { he: 'חשמלי', en: 'Electric' },
  phev: { he: 'פלאג-אין', en: 'Plug-in hybrid' },
  hybrid: { he: 'היברידי', en: 'Hybrid' },
  petrol: { he: 'בנזין', en: 'Petrol' },
  diesel: { he: 'דיזל', en: 'Diesel' },
};
const ENGINE_ORDER = Object.keys(ENGINE);

interface Row {
  makeSlug: string; modelSlug: string; nameHe: string; nameEn: string;
  price: number; engines: string[]; onRoad: number;
}

async function getRows() {
  const [makes, prices] = await Promise.all([getAllMakes(), getIsraelListPrices()]);
  const chinese = makes.filter((m) => m.country.includes(CHINA));
  const rows: Row[] = chinese.flatMap((make) => make.models.flatMap((model) => {
    const p = prices.get(`${make.slug}/${model.slug}`);
    if (!p) return [];
    const own = model.nameEn.toLowerCase().startsWith(make.nameEn.toLowerCase());
    return [{
      makeSlug: make.slug, modelSlug: model.slug,
      nameHe: `${make.nameHe} ${model.nameHe}`, nameEn: own ? model.nameEn : `${make.nameEn} ${model.nameEn}`,
      price: p.price, onRoad: model.activeVehiclesIl ?? 0,
      engines: [...p.engines].sort((a, b) => ENGINE_ORDER.indexOf(a) - ENGINE_ORDER.indexOf(b)),
    }];
  })).sort((a, b) => a.price - b.price);
  const brands = chinese
    .map((m) => ({ slug: m.slug, nameHe: m.nameHe, nameEn: m.nameEn, models: rows.filter((r) => r.makeSlug === m.slug).length }))
    .filter((b) => b.models > 0);
  return { rows, brands };
}

export async function generateMetadata(): Promise<Metadata> {
  const [tr, locale] = await Promise.all([getTr(), getHostLocale()]);
  const { rows } = await getRows().catch(() => ({ rows: [] as Row[] }));
  const isEn = locale !== 'he';
  const url = `${getBaseUrl(locale)}${PATH}`;
  const title = isEn ? tr('Chinese Cars in Israel: Models & Prices') : 'רכבים סיניים בישראל: כל הדגמים והמחירים';
  const description = rows.length
    ? (isEn
      ? tr`${rows.length} Chinese models on sale in Israel, from ${fmtIlsEn(rows[0].price)}: list prices, electric, plug-in and petrol versions, and how many are on the road.`
      : `${rows.length} דגמים סיניים שנמכרים בישראל, החל מ-${fmtIlsEn(rows[0].price)}: מחירי מחירון, גרסאות חשמל, פלאג-אין ובנזין, וכמה מכל דגם על הכביש.`)
    : undefined;
  return {
    title, description,
    alternates: {
      canonical: url,
      languages: { he: `https://carissues.co.il${PATH}`, 'ru-IL': `https://carissues.co.il/ru${PATH}`, en: `https://en.carissues.co.il${PATH}`, 'x-default': `https://en.carissues.co.il${PATH}` },
    },
    openGraph: { title, description, url, images: bannerImages('default', locale) },
  };
}

const th: CSSProperties = { textAlign: 'start', padding: '8px 10px', color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 600, whiteSpace: 'nowrap' };
const td: CSSProperties = { padding: '10px', verticalAlign: 'top' };
const h2: CSSProperties = { fontSize: '1.2rem', fontWeight: 800, margin: '0 0 10px' };

export default async function ChineseCarsPage() {
  const [tr, locale] = await Promise.all([getTr(), getHostLocale()]);
  const isEn = locale !== 'he';
  const base = getBaseUrl(locale);
  // Not caught: an empty table must not be cached for a day when D1 is down
  const { rows, brands } = await getRows();
  const fmt = (n: number) => n.toLocaleString('en-US');
  const name = (r: Row) => (isEn ? r.nameEn : r.nameHe);
  const engine = (e: string) => (ENGINE[e] ? (isEn ? tr(ENGINE[e].en) : ENGINE[e].he) : e);

  const cheapest = rows[0];
  const cheapestEv = rows.find((r) => r.engines.length === 1 && r.engines[0] === 'electric');
  const popular = [...rows].sort((a, b) => b.onRoad - a.onRoad)[0];
  const faqs = rows.length ? [
    {
      q: isEn ? tr('What is the cheapest Chinese car in Israel?') : 'מה הרכב הסיני הזול ביותר בישראל?',
      a: isEn
        ? tr`By list price, the ${name(cheapest)}, from ${fmtIlsEn(cheapest.price)}.`
        : `לפי מחירון, ${name(cheapest)}, החל מ-${fmtIlsEn(cheapest.price)}.`,
    },
    ...(cheapestEv ? [{
      q: isEn ? tr('What is the cheapest Chinese electric car in Israel?') : 'מה הרכב החשמלי הסיני הזול ביותר בישראל?',
      a: isEn
        ? tr`Among the models sold only as electric, the ${name(cheapestEv)}, from ${fmtIlsEn(cheapestEv.price)}.`
        : `מבין הדגמים שנמכרים רק כחשמליים, ${name(cheapestEv)}, החל מ-${fmtIlsEn(cheapestEv.price)}.`,
    }] : []),
    ...(popular.onRoad > 0 ? [{
      q: isEn ? tr('Which Chinese car is the most common in Israel?') : 'מה הרכב הסיני הנפוץ ביותר בישראל?',
      a: isEn
        ? tr`Of the models in this table, the ${name(popular)}: ${fmt(popular.onRoad)} are on the road, according to the Ministry of Transport registry.`
        : `מבין הדגמים בטבלה, ${name(popular)}: ${fmt(popular.onRoad)} כלי רכב על הכביש, לפי מאגר משרד התחבורה.`,
    }] : []),
  ] : [];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: isEn ? tr('Home') : 'בית', item: base },
          { '@type': 'ListItem', position: 2, name: isEn ? tr('Chinese cars in Israel') : 'רכבים סיניים בישראל', item: `${base}${PATH}` },
        ],
      },
      {
        '@type': 'ItemList',
        numberOfItems: rows.length,
        itemListElement: rows.map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: name(r), url: `${base}/cars/${r.makeSlug}/${r.modelSlug}` })),
      },
      ...(faqs.length ? [{
        '@type': 'FAQPage',
        mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      }] : []),
    ],
  };

  return (
    <div className="page-section">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <div className="container" style={{ maxWidth: 900 }}>
        <nav aria-label={isEn ? tr('Breadcrumb') : 'פירורי לחם'} style={{ display: 'flex', gap: 8, color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: 12 }}>
          <Link href="/" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{isEn ? tr('Home') : 'בית'}</Link>
          <span aria-hidden="true">{isEn ? '›' : '‹'}</span>
          <span>{isEn ? tr('Chinese cars in Israel') : 'רכבים סיניים בישראל'}</span>
        </nav>
        <h1 style={{ fontSize: 'clamp(1.6rem, 4vw, 2.3rem)', fontWeight: 900, margin: '0 0 10px' }}>
          {isEn ? tr('Chinese cars in Israel: models and prices') : 'רכבים סיניים בישראל: דגמים ומחירים'}
        </h1>
        {rows.length > 0 && (
          <p style={{ color: 'var(--text-muted)', lineHeight: 1.7, margin: '0 0 24px' }}>
            {isEn
              ? tr`${rows.length} models from ${brands.length} Chinese brands have a current list price in Israel, from ${fmtIlsEn(cheapest.price)}. Open a model for its trims, common problems and recalls.`
              : `${rows.length} דגמים של ${brands.length} מותגים סיניים נמכרים בישראל עם מחירון עדכני, החל מ-${fmtIlsEn(cheapest.price)}. בעמוד של כל דגם: גרסאות, בעיות נפוצות וריקולים.`}
          </p>
        )}

        <section className="card" style={{ padding: '16px 18px', marginBottom: 24 }}>
          <h2 style={h2}>{isEn ? tr('All models, by price') : 'כל הדגמים, לפי מחיר'}</h2>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.92rem' }}>
              <thead>
                <tr>
                  <th scope="col" style={th}>{isEn ? tr('Model') : 'דגם'}</th>
                  <th scope="col" style={th}>{isEn ? tr('List price from') : 'מחירון החל מ-'}</th>
                  <th scope="col" style={th}>{isEn ? tr('Engine') : 'הנעה'}</th>
                  <th scope="col" style={th}>{isEn ? tr('On the road in Israel') : 'בכביש בישראל'}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.makeSlug}/${r.modelSlug}`} style={{ borderTop: '1px solid var(--border)' }}>
                    <td style={td}><Link href={`/cars/${r.makeSlug}/${r.modelSlug}`} style={{ color: 'var(--accent)', fontWeight: 700, textDecoration: 'none' }}>{name(r)}</Link></td>
                    <td style={{ ...td, fontWeight: 700, whiteSpace: 'nowrap' }}><bdi dir="ltr">{fmtIlsEn(r.price)}</bdi></td>
                    <td style={td}>{r.engines.map(engine).join(', ') || '-'}</td>
                    <td style={td}>{r.onRoad > 0 ? fmt(r.onRoad) : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.6, margin: '12px 0 0' }}>
            {isEn
              ? tr('Lowest list price of each model, from importer price lists. The actual price can change. Vehicles on the road: Ministry of Transport registry.')
              : 'מחיר המחירון הנמוך ביותר לכל דגם, לפי מחירוני היבואנים. המחיר בפועל יכול להשתנות. כלי רכב על הכביש: מאגר משרד התחבורה.'}
          </p>
        </section>

        <section style={{ marginBottom: 24 }}>
          <h2 style={h2}>{isEn ? tr('By brand') : 'לפי מותג'}</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {brands.map((b) => (
              <Link key={b.slug} href={`/cars/${b.slug}`} style={{ padding: '8px 14px', border: '1px solid var(--border)', borderRadius: 99, background: 'var(--surface)', color: 'var(--text)', fontSize: '0.9rem', fontWeight: 600, textDecoration: 'none' }}>
                {isEn ? b.nameEn : b.nameHe} ({b.models})
              </Link>
            ))}
          </div>
        </section>

        {faqs.length > 0 && (
          <section>
            <h2 style={h2}>{isEn ? tr('Frequently Asked Questions') : 'שאלות נפוצות'}</h2>
            {faqs.map((f) => (
              <div key={f.q} style={{ marginBottom: 14 }}>
                <h3 style={{ fontSize: '0.98rem', fontWeight: 700, margin: '0 0 4px' }}>{f.q}</h3>
                <p style={{ margin: 0, color: 'var(--text-muted)', lineHeight: 1.7 }}>{f.a}</p>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
