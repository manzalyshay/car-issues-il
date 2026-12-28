'use client';
import type { Locale } from '@/lib/translations';
import { useLocale } from '@/lib/localeContext';
import { useState, useEffect, useRef } from 'react';
import type { Recall } from '@/app/api/recalls/route';
import { ilRecallYears, usRecallYears, usYearLabel } from '@/lib/recallYears';

const COLOR_A = '#22d3ee'; // cyan
const COLOR_B = '#a78bfa'; // purple

function RecallsYearChart({ recalls1, recalls2, years1, years2, name1, name2, isHe }: {
  recalls1: Recall[]; recalls2: Recall[]; years1: number[]; years2: number[]; name1: string; name2: string; isHe: boolean;
}) {
  const { tr } = useLocale();
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);
  const [compact, setCompact] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(e => setCompact((e[0]?.contentRect.width ?? 500) < 420));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const countByYear = (recalls: Recall[], covered: number[]) => {
    const m = new Map<number, number>();
    for (const r of recalls) {
      // Israeli notices have a production window instead of a model year
      const ys = r.source === 'il' ? ilRecallYears(r, covered) : usRecallYears(r);
      for (const y of ys) m.set(y, (m.get(y) ?? 0) + 1);
    }
    return m;
  };

  const map1 = countByYear(recalls1, years1);
  const map2 = countByYear(recalls2, years2);
  const allYears = Array.from(new Set([...map1.keys(), ...map2.keys()])).sort((a, b) => a - b);

  if (allYears.length === 0) return null;

  const maxCount = Math.max(...allYears.flatMap(y => [map1.get(y) ?? 0, map2.get(y) ?? 0]));

  const W = compact ? 300 : 520;
  const H = compact ? 140 : 160;
  const PAD = { top: 16, right: 12, bottom: 44, left: 28 };
  const cW = W - PAD.left - PAD.right;
  const cH = H - PAD.top - PAD.bottom;

  const groupW = cW / allYears.length;
  const barGap = 2;
  const barW = Math.max(4, groupW / 2 - barGap);

  const xOfA = (i: number) => i * groupW + groupW / 2 - barW - barGap / 2;
  const xOfB = (i: number) => i * groupW + groupW / 2 + barGap / 2;
  const yOf = (count: number) => cH - (count / (maxCount || 1)) * cH;


  const numYTicks = compact ? 3 : Math.min(maxCount + 1, 5);
  const yTicks = Array.from({ length: numYTicks }, (_, i) => {
    const val = Math.round((i / (numYTicks - 1)) * maxCount);
    return { y: cH - (val / maxCount) * cH, label: String(val) };
  });

  return (
    <div ref={containerRef} style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
        {isHe ? 'ריקולים לפי שנת דגם' : tr('Recalls by Model Year')}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block', overflow: 'visible', direction: 'ltr' }}>
        <g transform={`translate(${PAD.left},${PAD.top})`}>
          <rect x={0} y={0} width={cW} height={cH} fill="rgba(255,255,255,0.018)" rx={3} />

          {yTicks.map(({ y, label }, i) => (
            <g key={i}>
              <line x1={0} x2={cW} y1={y} y2={y} stroke="var(--border)"
                strokeWidth={i === 0 ? 1 : 0.5} strokeDasharray={i === 0 ? undefined : '4 3'} />
              <text x={-5} y={y + 4} textAnchor="end" fontSize={9} fill="var(--text-muted)" fontFamily="system-ui,sans-serif">{label}</text>
            </g>
          ))}

          {allYears.map((year, i) => {
            const c1 = map1.get(year) ?? 0;
            const c2 = map2.get(year) ?? 0;
            const isHov = hoveredYear === year;
            return (
              <g key={year} opacity={hoveredYear !== null && !isHov ? 0.35 : 1} style={{ transition: 'opacity 0.1s' }}>
                {c1 > 0 && <rect x={xOfA(i)} y={yOf(c1)} width={barW} height={cH - yOf(c1)} fill={COLOR_A} rx={2} />}
                {c2 > 0 && <rect x={xOfB(i)} y={yOf(c2)} width={barW} height={cH - yOf(c2)} fill={COLOR_B} rx={2} />}
                {isHov && c1 > 0 && (
                  <text x={xOfA(i) + barW / 2} y={yOf(c1) - 3} textAnchor="middle" fontSize={9} fill={COLOR_A} fontWeight={700} fontFamily="system-ui,sans-serif">{c1}</text>
                )}
                {isHov && c2 > 0 && (
                  <text x={xOfB(i) + barW / 2} y={yOf(c2) - 3} textAnchor="middle" fontSize={9} fill={COLOR_B} fontWeight={700} fontFamily="system-ui,sans-serif">{c2}</text>
                )}
              </g>
            );
          })}

          {allYears.map((year, i) => (
            <text key={year}
              x={i * groupW + groupW / 2} y={cH + 8}
              textAnchor="end" fontSize={9}
              fill="var(--text-muted)" fontFamily="system-ui,sans-serif"
              transform={`rotate(-45, ${i * groupW + groupW / 2}, ${cH + 8})`}
            >{year}</text>
          ))}

          {/* Transparent hover zones */}
          {allYears.map((year, i) => (
            <rect key={`hov-${year}`}
              x={i * groupW} y={0} width={groupW} height={cH}
              fill="transparent" style={{ cursor: 'crosshair' }}
              onMouseEnter={() => setHoveredYear(year)}
              onMouseLeave={() => setHoveredYear(null)}
            />
          ))}
        </g>
      </svg>

      {/* Legend */}
      <div style={{ display: 'flex', gap: 20, marginTop: 6, fontSize: '0.72rem', color: 'var(--text-muted)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <div style={{ width: 10, height: 10, background: COLOR_A, borderRadius: 2 }} />
          <span>{name1}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <div style={{ width: 10, height: 10, background: COLOR_B, borderRadius: 2 }} />
          <span>{name2}</span>
        </div>
      </div>
    </div>
  );
}

interface Props {
  make1: string; model1: string; name1: string;
  make2: string; model2: string; name2: string;
  /** Israeli + US recalls for the model years the site covers (lib/recallsForPage), loaded on
   *  the server so these counts match the model pages and the rest of this page. */
  recalls1: Recall[]; recalls2: Recall[];
  years1: number[]; years2: number[];
  locale: Locale;
}

export default function RecallsCompare({ make1, model1, name1, make2, model2, name2, recalls1, recalls2, years1, years2, locale }: Props) {
  const { tr } = useLocale();
  const count1 = recalls1.length;
  const count2 = recalls2.length;
  const ilCount = (rs: Recall[]) => rs.filter(r => r.source === 'il').length;
  const il1 = ilCount(recalls1);
  const il2 = ilCount(recalls2);
  // A model not sold in the US has no NHTSA records, so its total is not comparable with one
  // that has them: no "fewer recalls" badge unless both sides draw on the same sources.
  // Same rule as the "fewer recalls" row (lib/compareFacts): a clear gap only, at least 2
  // recalls and 1.5x, so 44 vs 45 is not called a win.
  const comparable = (count1 - il1 > 0) === (count2 - il2 > 0);
  const lo = Math.min(count1, count2), hi = Math.max(count1, count2);
  const clearGap = lo > 0 && hi >= 1.5 * lo && hi - lo >= 2;
  const fewerRecalls = !comparable || !clearGap ? 'tie' : count1 < count2 ? 'a' : 'b';
  const isHe = locale === 'he';

  return (
    <div style={{ overflow: 'hidden', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--surface)', marginBottom: 28 }}>
      {/* Header */}
      <div style={{ padding: '14px 20px', background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: '1.1rem' }}>⚠️</span>
        <h2 style={{ margin: 0, color: '#f1f5f9', fontWeight: 800, fontSize: '1rem' }}>
          {isHe ? 'השוואת ריקולים: ישראל וארה״ב' : tr('Recalls Comparison: Israel and US')}
        </h2>
      </div>

      <div style={{ padding: '20px 24px' }}>
        {/* Count row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 16, marginBottom: 20 }}>
          {/* Car A */}
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '2.5rem', fontWeight: 900, color: fewerRecalls === 'a' ? '#16a34a' : count1 > 4 ? '#dc2626' : 'var(--text)', lineHeight: 1 }}>
              {count1}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>{name1}</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>{isHe ? `${il1} בישראל · ${count1 - il1} בארה״ב` : tr`${il1} in Israel · ${count1 - il1} in the US`}</div>
            {fewerRecalls === 'a' && count1 !== count2 && (
              <div style={{ fontSize: '0.7rem', color: '#16a34a', marginTop: 4, fontWeight: 700 }}>
                🏆 {isHe ? 'פחות ריקולים' : tr('Fewer recalls')}
              </div>
            )}
          </div>

          <div style={{ fontWeight: 900, fontSize: '0.875rem', color: 'var(--text-muted)' }}>VS</div>

          {/* Car B */}
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '2.5rem', fontWeight: 900, color: fewerRecalls === 'b' ? '#16a34a' : count2 > 4 ? '#dc2626' : 'var(--text)', lineHeight: 1 }}>
              {count2}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>{name2}</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>{isHe ? `${il2} בישראל · ${count2 - il2} בארה״ב` : tr`${il2} in Israel · ${count2 - il2} in the US`}</div>
            {fewerRecalls === 'b' && count1 !== count2 && (
              <div style={{ fontSize: '0.7rem', color: '#16a34a', marginTop: 4, fontWeight: 700 }}>
                🏆 {isHe ? 'פחות ריקולים' : tr('Fewer recalls')}
              </div>
            )}
          </div>
        </div>

        {/* Recall list for whichever car has recalls */}
        {(count1 > 0 || count2 > 0) && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            {[
              { recalls: recalls1, name: name1, make: make1, model: model1 },
              { recalls: recalls2, name: name2, make: make2, model: model2 },
            ].map(({ recalls, name, make, model }) => (
              <div key={`${make}/${model}`}>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
                  {name}
                </div>
                {recalls.length === 0 ? (
                  <div style={{ fontSize: '0.8rem', color: '#16a34a', fontWeight: 600 }}>
                    ✓ {isHe ? 'אין ריקולים' : tr('No recalls found')}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {recalls.slice(0, 4).map(r => (
                      <div key={r.id} style={{
                        padding: '6px 10px', borderRadius: 6,
                        background: 'var(--bg-muted)', border: '1px solid var(--border)',
                        fontSize: '0.72rem', lineHeight: 1.4,
                      }}>
                        <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: 2 }}>
                          {r.source === 'il' ? (isHe ? 'ישראל · ' : tr('Israel · ')) : usYearLabel(r) ? `${usYearLabel(r)} · ` : ''}{r.source === 'il' && (!r.component || r.component === 'אחר') && r.summary
                            // "אחר" (other) says nothing - show the start of the fault text instead
                            ? (r.summary.length > 60 ? `${r.summary.slice(0, 60).replace(/\s+\S*$/, '')}…` : r.summary)
                            : r.component || (isHe ? 'קריאת שירות' : tr('Recall'))}
                        </div>
                        <div style={{ color: 'var(--text-muted)' }}>{r.source === 'il' ? (r.ilRecallYear ? (isHe ? `קריאת שירות משנת ${r.ilRecallYear}` : tr`Recall notice from ${r.ilRecallYear}`) : '') : r.date}</div>
                      </div>
                    ))}
                    {recalls.length > 4 && (
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'center', paddingTop: 2 }}>
                        +{recalls.length - 4} {isHe ? 'נוספים' : tr('more')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <RecallsYearChart
          recalls1={recalls1} recalls2={recalls2} years1={years1} years2={years2}
          name1={name1} name2={name2} isHe={isHe}
        />

        <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: 16, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
          {isHe
            ? 'ריקולים בישראל (משרד התחבורה) ובארה״ב (NHTSA) לשנות הדגם שבאתר. קריאה ישראלית נספרת בכל שנת דגם שבטווח הייצור שלה. ריקול בארה״ב לא תמיד חל על הדגם הישראלי.'
            : tr('Recalls in Israel (Ministry of Transport) and the US (NHTSA) for the model years on this site. A US recall does not always apply to the version sold in Israel.')}
        </div>
      </div>
    </div>
  );
}
