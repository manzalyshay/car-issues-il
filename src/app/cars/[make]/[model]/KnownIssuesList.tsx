'use client';
import { useLocale } from '@/lib/localeContext';
import { useState } from 'react';
import { appliesToYear, type YearSpan } from '@/lib/issueYears';

export interface KnownIssueItem {
  id: string;
  label: string;
  reportCount: number | null;
  sourceUrl: string | null;
  sourceLabel: string;
  years: YearSpan[] | null;
}

/** The fault list, with model-year buttons that narrow it. Every fault is in the server HTML. */
export default function KnownIssuesList({ items, years, fixedYear, isEn }: {
  items: KnownIssueItem[];
  /** Years to offer as buttons. */
  years: number[];
  /** On a model-year page: always this year, no buttons. */
  fixedYear?: number;
  isEn: boolean;
}) {
  const { tr } = useLocale();
  const [picked, setPicked] = useState<number | null>(null);
  const year = fixedYear ?? picked;
  const fmt = (n: number) => n.toLocaleString(isEn ? tr('en-US') : 'he-IL');
  const dated = year == null ? items : items.filter((i) => appliesToYear(i.years, year));
  const undated = year == null ? [] : items.filter((i) => !i.years);
  const showButtons = fixedYear == null && years.length > 1 && items.some((i) => i.years);

  const list = (rows: KnownIssueItem[]) => (
    <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
      {rows.map((i) => (
        <li key={i.id} style={{ lineHeight: 1.55 }}>
          <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{i.label}</div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {i.reportCount != null && i.reportCount > 0 && (
              <>{isEn ? tr`${fmt(i.reportCount)} complaints · ` : `${fmt(i.reportCount)} תלונות · `}</>
            )}
            {isEn ? tr('Source: ') : 'מקור: '}
            {i.sourceUrl ? (
              <a href={i.sourceUrl} target="_blank" rel="noopener nofollow" style={{ color: 'var(--accent)' }}>
                <bdi>{i.sourceLabel}</bdi>
              </a>
            ) : <bdi>{i.sourceLabel}</bdi>}
          </div>
        </li>
      ))}
    </ol>
  );

  return (
    <>
      {showButtons && (
        <div role="group" aria-label={isEn ? tr('Filter faults by model year') : 'סינון תקלות לפי שנת דגם'}
          style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
          {[null, ...years].map((y) => (
            <button key={y ?? 'all'} type="button" aria-pressed={picked === y} onClick={() => setPicked(y)}
              style={{
                minHeight: 36, padding: '0 13px', borderRadius: 999, cursor: 'pointer', fontSize: '0.86rem', fontWeight: 700,
                background: picked === y ? 'var(--accent)' : 'var(--surface)', color: picked === y ? '#fff' : 'var(--text)',
                border: `1px solid ${picked === y ? 'var(--accent)' : 'var(--border-strong)'}`,
              }}>
              {y ?? (isEn ? tr('All years') : 'כל השנים')}
            </button>
          ))}
        </div>
      )}
      <div aria-live="polite">
        {dated.length > 0 ? list(dated) : (
          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            {isEn ? tr`We have no documented faults for model year ${year}.` : `אין אצלנו תקלות מתועדות לשנת ${year}.`}
          </p>
        )}
        {undated.length > 0 && (
          <>
            <h3 style={{ margin: '16px 0 8px', fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-muted)' }}>
              {isEn ? tr('The source does not say which years') : 'המקור לא מציין לאילו שנים'}
            </h3>
            {list(undated)}
          </>
        )}
      </div>
    </>
  );
}
