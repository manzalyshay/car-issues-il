import type { ModelTimeline, TimelineEngine, TimelineYear } from '@/lib/modelTimeline';

const TYPE_HE: Record<string, string> = { petrol: 'בנזין', diesel: 'דיזל', hybrid: 'היברידי', phev: 'פלאג-אין', electric: 'חשמלי' };
const TYPE_EN: Record<string, string> = { petrol: 'Petrol', diesel: 'Diesel', hybrid: 'Hybrid', phev: 'Plug-in hybrid', electric: 'Electric' };

export const GENERATION_COLOR = '#7a4fd6';
export const ENGINE_COLOR = '#1b9e77';

export function engineLabel(e: TimelineEngine, isEn: boolean): string {
  const type = (isEn ? TYPE_EN : TYPE_HE)[e.type] ?? e.type;
  const liters = e.liters != null ? ` ${e.liters.toFixed(1)}${isEn ? 'L' : ' ל׳'}` : '';
  const hp = e.hpMax == null ? '' : e.hpMin != null && e.hpMin !== e.hpMax ? `${e.hpMin}–${e.hpMax}` : `${e.hpMax}`;
  return `${type}${liters}${hp ? ` · ${hp} ${isEn ? 'hp' : 'כ״ס'}` : ''}`;
}

/** One line for the strip: what happened that year. */
export function yearSummary(y: TimelineYear, isEn: boolean): string {
  const parts: string[] = [];
  if (y.generation) parts.push(isEn ? `New generation: ${y.generation}` : `דור חדש: ${y.generation}`);
  if (y.added.length) parts.push(`${isEn ? 'New engine' : 'מנוע חדש'}: ${y.added.map(e => engineLabel(e, isEn)).join(', ')}`);
  if (y.dropped.length) parts.push(`${isEn ? 'Dropped' : 'יצא מהמבחר'}: ${y.dropped.map(e => engineLabel(e, isEn)).join(', ')}`);
  if (!parts.length && y.isFirst) parts.push(`${isEn ? 'On sale' : 'בשוק'}: ${y.engines.map(e => engineLabel(e, isEn)).join(', ')}`);
  return parts.join(' · ');
}

function Tag({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: 6, marginInlineStart: 8, color, background: `${color}1f`, whiteSpace: 'nowrap' }}>
      {children}
    </span>
  );
}

function EngineList({ label, engines, isEn, muted }: { label: string; engines: TimelineEngine[]; isEn: boolean; muted?: boolean }) {
  if (!engines.length) return null;
  return (
    <div style={{ fontSize: '0.86rem', marginTop: 6, color: muted ? 'var(--text-muted)' : 'var(--text)', lineHeight: 1.6 }}>
      <span style={{ fontWeight: 700 }}>{label}: </span>
      {engines.map(e => engineLabel(e, isEn)).join(' · ')}
    </div>
  );
}

export default function ModelTimelineTab({ timeline, isEn, carName }: { timeline: ModelTimeline; isEn: boolean; carName: string }) {
  const years = [...timeline.years].reverse();
  return (
    <div>
      <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: 24 }}>
        {isEn
          ? `Generations and engine changes for ${carName}, ${timeline.firstYear}–${timeline.lastYear}, from the site's trim data for Israel.`
          : `דורות ושינויי מנוע של ${carName} בשנים ${timeline.firstYear}–${timeline.lastYear}, לפי נתוני הגרסאות בישראל באתר.`}
      </p>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {years.map((y, i) => {
          const color = y.generation ? GENERATION_COLOR : ENGINE_COLOR;
          const last = i === years.length - 1;
          return (
            <li key={y.year} style={{ display: 'flex', gap: 14, position: 'relative', paddingBottom: last ? 0 : 18 }}>
              {!last && <div aria-hidden style={{ position: 'absolute', insetInlineStart: 13, top: 28, bottom: 0, width: 2, background: 'var(--border)' }} />}
              <div aria-hidden style={{ width: 28, height: 28, borderRadius: '50%', flex: 'none', zIndex: 1, background: 'var(--surface)', border: `2px solid ${color}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: color }} />
              </div>
              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', minWidth: 40, paddingTop: 5 }}>{y.year}</div>
              <div className="card" style={{ flex: 1, minWidth: 0, padding: '12px 16px' }}>
                <div style={{ fontSize: '0.95rem', fontWeight: 700, display: 'flex', flexWrap: 'wrap', alignItems: 'center', rowGap: 4 }}>
                  {y.generation ?? (y.added.length ? (isEn ? 'Engine lineup change' : 'שינוי במבחר המנועים')
                    : y.dropped.length ? (isEn ? 'Engine dropped' : 'מנוע יצא מהמבחר')
                    : (isEn ? 'Earliest year on the site' : 'השנה המוקדמת באתר'))}
                  {y.generation && <Tag color={GENERATION_COLOR}>{isEn ? 'New generation' : 'דור חדש'}</Tag>}
                  {(y.added.length > 0 || y.dropped.length > 0) && <Tag color={ENGINE_COLOR}>{isEn ? 'Engine' : 'מנוע'}</Tag>}
                </div>
                <EngineList label={isEn ? 'On sale' : 'בשוק'} engines={y.engines} isEn={isEn} />
                <EngineList label={isEn ? 'New' : 'חדש'} engines={y.added} isEn={isEn} />
                <EngineList label={isEn ? 'No longer offered' : 'יצא מהמבחר'} engines={y.dropped} isEn={isEn} muted />
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
