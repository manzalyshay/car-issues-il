import type { CSSProperties } from 'react';
import Link from 'next/link';
import type { EvModelStats } from '@/lib/evHub';

/**
 * Data-driven content for the electric-cars hub. Search Console (90 days to 2026-12-13)
 * sends the head EV queries here - "רכב חשמלי", "רכבים חשמליים מומלצים", "רכב חשמלי זול",
 * "כמה עולה רכב חשמלי" - but the page ranked 55-95 with nothing on it beyond a list of names.
 * Every figure below comes from the Israeli price list rows in car_trims.
 */

export interface EvHubModel {
  stats: EvModelStats;
  nameHe: string;
  nameEn: string;
  fleet: number | null;
}

interface Props {
  models: EvHubModel[];
  /** Latest model year in the data, used as "this year". */
  year: number;
  fleetAsOf: string | null;
  isEn: boolean;
}

const ils = (v: number) => `₪${Math.round(v).toLocaleString('en-US')}`;
const fmtRange = (s: EvModelStats, isEn: boolean) => {
  if (s.rangeMaxKm == null) return '—';
  const km = isEn ? 'km' : 'ק"מ';
  return s.rangeMinKm != null && s.rangeMinKm !== s.rangeMaxKm
    ? `${s.rangeMinKm}-${s.rangeMaxKm} ${km}` : `${s.rangeMaxKm} ${km}`;
};

export function evHubFaqs({ models, year, isEn }: Props): { q: string; a: string }[] {
  const name = (m: EvHubModel) => (isEn ? m.nameEn : m.nameHe);
  const priced = models.filter((m) => m.stats.priceFrom != null).sort((a, b) => a.stats.priceFrom! - b.stats.priceFrom!);
  const ranged = models.filter((m) => m.stats.rangeMaxKm != null).sort((a, b) => b.stats.rangeMaxKm! - a.stats.rangeMaxKm!);
  const common = models.filter((m) => m.stats.evOnly && m.fleet).sort((a, b) => b.fleet! - a.fleet!);
  const faqs: { q: string; a: string }[] = [];
  if (priced.length) {
    const c = priced[0];
    const next = priced.slice(1, 4).map((m) => `${name(m)} (${ils(m.stats.priceFrom!)})`).join(isEn ? ', ' : ', ');
    faqs.push(isEn
      ? { q: `What is the cheapest electric car in Israel in ${year}?`, a: `The cheapest new electric car on the Israeli price list is the ${name(c)}, from ${ils(c.stats.priceFrom!)}.${next ? ` Next are the ${next}.` : ''}` }
      : { q: `מה הרכב החשמלי הזול ביותר בישראל ב-${year}?`, a: `הרכב החשמלי החדש הזול ביותר במחירון בישראל הוא ${name(c)}, החל מ-${ils(c.stats.priceFrom!)}.${next ? ` אחריו: ${next}.` : ''}` });
    const prices = priced.map((m) => m.stats.priceFrom!);
    const median = prices[Math.floor(prices.length / 2)];
    faqs.push(isEn
      ? { q: 'How much does an electric car cost in Israel?', a: `Of ${priced.length} electric models on sale, starting prices run from ${ils(prices[0])} to ${ils(prices[prices.length - 1])}; the typical (median) starting price is about ${ils(median)}.` }
      : { q: 'כמה עולה רכב חשמלי בישראל?', a: `ב-${priced.length} הדגמים החשמליים המשווקים כיום, מחירי הפתיחה נעים בין ${ils(prices[0])} ל-${ils(prices[prices.length - 1])}. מחיר הפתיחה הטיפוסי (חציון) הוא כ-${ils(median)}.` });
  }
  if (ranged.length) {
    const top = ranged.slice(0, 3).map((m) => `${name(m)} (${m.stats.rangeMaxKm} ${isEn ? 'km' : 'ק"מ'})`).join(', ');
    faqs.push(isEn
      ? { q: 'Which electric car sold in Israel has the longest range?', a: `By the official WLTP figure, the longest-range electric models on sale in Israel are the ${top}. Real-world range is usually lower at highway speeds and in summer with the air conditioning on.` }
      : { q: 'לאיזה רכב חשמלי בישראל יש את טווח הנסיעה הארוך ביותר?', a: `לפי נתון WLTP הרשמי, הדגמים החשמליים עם הטווח הארוך ביותר בישראל הם ${top}. הטווח בפועל נמוך בדרך כלל בנסיעה בינעירונית מהירה ובקיץ עם מיזוג.` });
  }
  if (common.length) {
    const top = common.slice(0, 5).map((m) => `${name(m)} (${m.fleet!.toLocaleString('en-US')})`).join(', ');
    faqs.push(isEn
      ? { q: 'What are the most common electric cars on Israeli roads?', a: `By active vehicles in the Ministry of Transport registry, the most common all-electric models are the ${top}.` }
      : { q: 'מה הרכבים החשמליים הנפוצים בכבישי ישראל?', a: `לפי מספר הרכבים הפעילים במאגר משרד התחבורה, הדגמים החשמליים הנפוצים ביותר הם ${top}.` });
  }
  return faqs;
}

function TopTable({ title, rows, isEn, col }: { title: string; rows: EvHubModel[]; isEn: boolean; col: 'price' | 'range' | 'fleet' }) {
  if (!rows.length) return null;
  const th: CSSProperties = { textAlign: 'start', padding: '8px 10px', fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 };
  const td: CSSProperties = { padding: '8px 10px', borderTop: '1px solid var(--border)', fontSize: '0.875rem' };
  return (
    <section style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '14px 16px', flex: '1 1 300px', minWidth: 0 }}>
      <h2 style={{ fontSize: '1rem', fontWeight: 800, margin: '0 0 8px' }}>{title}</h2>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={th}>{isEn ? 'Model' : 'דגם'}</th>
            <th style={th}>{col === 'fleet' ? (isEn ? 'On the road' : 'על הכביש') : (isEn ? 'From' : 'מחיר מ-')}</th>
            <th style={th}>{isEn ? 'WLTP range' : 'טווח WLTP'}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr key={`${m.stats.makeSlug}/${m.stats.modelSlug}`}>
              <td style={td}>
                <Link href={`/cars/${m.stats.makeSlug}/${m.stats.modelSlug}`} style={{ color: 'var(--text)', fontWeight: 700, textDecoration: 'none' }}>
                  {isEn ? m.nameEn : m.nameHe}
                </Link>
              </td>
              <td style={td}>
                {col === 'fleet' ? m.fleet!.toLocaleString('en-US') : m.stats.priceFrom != null ? ils(m.stats.priceFrom) : '—'}
              </td>
              <td style={td}>{fmtRange(m.stats, isEn)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function EvHubSections(props: Props) {
  const { models, year, fleetAsOf, isEn } = props;
  const cheapest = models.filter((m) => m.stats.priceFrom != null).sort((a, b) => a.stats.priceFrom! - b.stats.priceFrom!).slice(0, 5);
  const longest = models.filter((m) => m.stats.rangeMaxKm != null).sort((a, b) => b.stats.rangeMaxKm! - a.stats.rangeMaxKm!).slice(0, 5);
  const common = models.filter((m) => m.stats.evOnly && m.fleet).sort((a, b) => b.fleet! - a.fleet!).slice(0, 5);
  const faqs = evHubFaqs(props);
  const priced = models.filter((m) => m.stats.priceFrom != null);
  const minPrice = priced.length ? Math.min(...priced.map((m) => m.stats.priceFrom!)) : null;

  return (
    <>
      <p style={{ color: 'var(--text)', lineHeight: 1.75, marginBottom: 24, fontSize: '0.9375rem' }}>
        {isEn
          ? `${models.length} electric models are on sale in Israel in ${year}${minPrice ? `, from ${ils(minPrice)}` : ''}. For each one you'll find the Israeli list price, the official WLTP range and battery size, common problems reported by owners and experts, recalls, and head-to-head comparisons.`
          : `${models.length} דגמים חשמליים משווקים בישראל ב-${year}${minPrice ? `, החל מ-${ils(minPrice)}` : ''}. לכל דגם תמצאו את מחיר המחירון בישראל, טווח הנסיעה הרשמי (WLTP) וקיבולת הסוללה, בעיות נפוצות מבעלי רכב וממבחנים, ריקולים והשוואות מול המתחרים.`}
      </p>

      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 32 }}>
        <TopTable col="price" rows={cheapest} isEn={isEn} title={isEn ? `Cheapest electric cars in Israel ${year}` : `הרכבים החשמליים הזולים בישראל ${year}`} />
        <TopTable col="price" rows={longest} isEn={isEn} title={isEn ? 'Longest-range electric cars' : 'הרכבים החשמליים עם הטווח הארוך ביותר'} />
        <TopTable col="fleet" rows={common} isEn={isEn} title={isEn ? 'Most common EVs on Israeli roads' : 'הרכבים החשמליים הנפוצים בכביש'} />
      </div>
      {fleetAsOf && common.length > 0 && (
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: -24, marginBottom: 28 }}>
          {isEn ? `Prices: Israeli list prices. On the road: active vehicles, Ministry of Transport registry, ${fleetAsOf}.` : `מחירים: מחירון היבואן בישראל. על הכביש: רכבים פעילים במאגר משרד התחבורה, נכון ל-${fleetAsOf}.`}
        </p>
      )}

      {faqs.length > 0 && (
        <EvHubFaqList faqs={faqs} isEn={isEn} />
      )}
    </>
  );
}

function EvHubFaqList({ faqs, isEn }: { faqs: { q: string; a: string }[]; isEn: boolean }) {
  return (
    <section style={{ marginBottom: 36 }}>
      <h2 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: 12 }}>{isEn ? 'Electric cars in Israel: FAQ' : 'שאלות נפוצות על רכבים חשמליים בישראל'}</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {faqs.map((f) => (
          <details key={f.q} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 14px' }}>
            <summary style={{ fontWeight: 700, cursor: 'pointer' }}>{f.q}</summary>
            <p style={{ margin: '8px 0 0', color: 'var(--text-muted)', lineHeight: 1.7 }}>{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
