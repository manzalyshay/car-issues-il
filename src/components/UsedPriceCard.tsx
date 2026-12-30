import { getHostLocale } from '@/lib/hostLocale';
import { getTr } from '@/lib/tr';
import type { UsedPriceStat } from '@/lib/usedPrices';

const ils = (n: number) => `₪${n.toLocaleString('en-US')}`;

/** Median asking price per model year, from listings. Renders nothing when there are none. */
export default async function UsedPriceCard({ prices, name }: { prices: UsedPriceStat[]; name?: string }) {
  if (prices.length === 0) return null;
  const isEn = (await getHostLocale()) !== 'he';
  const tr = await getTr();
  const collected = prices.map((p) => p.collected_at).sort().at(-1)!.split('-').reverse().join('.');

  return (
    <section style={{ borderRadius: 16, border: '1px solid #e4e9f2', background: '#fff', overflow: 'hidden' }}>
      <div style={{ padding: '16px 18px', borderBottom: '1px solid #eef2f9' }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0d1b2f' }}>
          {isEn ? tr('Used car asking prices') : 'מחיר מבוקש ביד שנייה'}{name ? `: ${name}` : ''}
        </h2>
      </div>
      <ul style={{ listStyle: 'none', margin: 0, padding: '4px 18px' }}>
        {prices.map((p) => (
          <li key={p.year} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 0', borderBottom: '1px solid #eef2f9' }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#0d1b2f' }}>{p.year}</div>
              <div style={{ fontSize: 12, color: '#5b6a86', whiteSpace: 'nowrap' }}>
                {isEn ? tr`${p.ads} listings` : `${p.ads} מודעות`}
              </div>
            </div>
            <div style={{ textAlign: 'end' }}>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#1b4f8a' }}><bdi dir="ltr">{ils(p.median_ils)}</bdi></div>
              <div style={{ fontSize: 12, color: '#5b6a86' }}>
                {isEn ? tr('Middle half of listings:') : 'מחצית המודעות באמצע:'}{' '}
                <bdi dir="ltr">{ils(p.p25_ils)}–{ils(p.p75_ils)}</bdi>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <p style={{ margin: 0, padding: '12px 18px 16px', fontSize: 12, lineHeight: 1.6, color: '#5b6a86' }}>
        {isEn
          ? tr`Median asking price in Facebook listings, mostly from central Israel, collected on ${collected}. Cars usually sell for less than the asking price. All engine versions and mileages are counted together.`
          : `מחיר מבוקש חציוני במודעות פייסבוק, בעיקר מאזור המרכז, נכון ל־${collected}. מחיר הסגירה בדרך כלל נמוך יותר. כל גרסאות המנוע והקילומטראז׳ נספרו יחד.`}
      </p>
    </section>
  );
}
