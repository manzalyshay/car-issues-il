'use client';

import { useState } from 'react';
import type { ModelTimeline } from '@/lib/modelTimeline';
import { ENGINE_COLOR, GENERATION_COLOR, yearSummary } from './ModelTimelineTab';

/** Compact one-line timeline for the model page's main column; the full view is the history tab. */
export default function ModelTimelineStrip({ timeline, isEn }: { timeline: ModelTimeline; isEn: boolean }) {
  const { firstYear, lastYear, generations, years } = timeline;
  const changes = years.filter(y => !y.isFirst || y.generation);
  const [selected, setSelected] = useState(changes[changes.length - 1]?.year ?? years[0].year);
  const span = Math.max(1, lastYear - firstYear);
  const pos = (year: number) => ((year - firstYear) / span) * 100;
  const current = years.find(y => y.year === selected) ?? years[0];

  const openHistory = () => window.dispatchEvent(new CustomEvent('car-open-tab', { detail: 'history' }));

  return (
    <section className="card" style={{ marginTop: 28, padding: '14px 18px' }} aria-label={isEn ? 'Model history' : 'היסטוריית הדגם'}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 14 }}>
        <h2 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>{isEn ? 'Changes over the years' : 'שינויים לאורך השנים'}</h2>
        <button
          type="button"
          onClick={openHistory}
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--accent)', fontWeight: 700, fontSize: '0.8rem', whiteSpace: 'nowrap' }}
        >
          {isEn ? 'Full history →' : 'להיסטוריה המלאה ←'}
        </button>
      </div>

      {/* Axis: generation bands, then a dot for each year with a change */}
      <div style={{ position: 'relative', height: 22, margin: '0 9px' }}>
        <div style={{ position: 'absolute', top: 8, insetInlineStart: 0, insetInlineEnd: 0, height: 6, borderRadius: 3, background: 'var(--bg-muted)' }} />
        {generations.map((g, i) => {
          const from = Math.max(g.from, firstYear);
          const to = Math.min(g.to ?? lastYear, lastYear);
          if (to < from) return null;
          return (
            <div
              key={g.from}
              title={g.name}
              style={{
                position: 'absolute', top: 8, height: 6, borderRadius: 3,
                insetInlineStart: `${pos(from)}%`, width: `${Math.max(pos(to) - pos(from), 1.5)}%`,
                background: GENERATION_COLOR, opacity: i % 2 ? 0.35 : 0.6,
              }}
            />
          );
        })}
        {years.map(y => {
          const color = y.generation ? GENERATION_COLOR : ENGINE_COLOR;
          const active = y.year === selected;
          return (
            <button
              key={y.year}
              type="button"
              onClick={() => setSelected(y.year)}
              aria-pressed={active}
              aria-label={`${y.year}: ${yearSummary(y, isEn)}`}
              style={{
                position: 'absolute', top: 2, insetInlineStart: `calc(${pos(y.year)}% - 9px)`,
                width: 18, height: 18, borderRadius: '50%', padding: 0, cursor: 'pointer',
                border: `2px solid ${color}`, background: active ? color : 'var(--surface)',
              }}
            />
          );
        })}
      </div>

      <div style={{ position: 'relative', height: 18, margin: '4px 9px 0', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
        {years.map(y => (
          <span
            key={y.year}
            style={{
              position: 'absolute', insetInlineStart: `calc(${pos(y.year)}% - 14px)`, width: 28, textAlign: 'center',
              fontWeight: y.year === selected ? 700 : 400, color: y.year === selected ? 'var(--text)' : undefined,
            }}
          >
            {/* Short years keep neighbouring labels from overlapping on phones */}
            {`'${String(y.year).slice(2)}`}
          </span>
        ))}
      </div>

      <p style={{ margin: '10px 0 0', fontSize: '0.86rem', lineHeight: 1.6 }}>
        <span style={{ fontWeight: 700 }}>{current.year}: </span>
        {yearSummary(current, isEn)}
      </p>
    </section>
  );
}
