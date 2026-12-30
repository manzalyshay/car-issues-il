'use client';
import { useLocale } from '@/lib/localeContext';
import { useState } from 'react';
import { appliesToYear, type YearSpan } from '@/lib/issueYears';
import { compareIssues, ISSUE_GROUPS, type IssueGroupId } from '@/lib/issueDisplay';
import css from './KnownIssues.module.css';

export interface KnownIssueItem {
  id: string;
  group: IssueGroupId;
  text: string;
  /** The years as the source states them. */
  note: string | null;
  singleOwner: boolean;
  reportCount: number | null;
  sourceUrl: string | null;
  sourceLabel: string;
  years: YearSpan[] | null;
}

/** The model years the listed faults cover around `year`: earliest start, latest end (null = still open). */
function coverage(items: KnownIssueItem[], year: number): YearSpan | null {
  const spans = items.flatMap((i) => (i.years ?? []).filter((s) => appliesToYear([s], year)));
  const froms = spans.map((s) => s.from).filter((f): f is number => f != null);
  if (!froms.length) return null;
  const from = Math.min(...froms);
  const to = spans.some((s) => s.to == null) ? null : Math.max(...spans.map((s) => s.to!));
  return from === year && to === year ? null : { from, to };
}

/** Below this many faults the list is short enough to read without group headings. */
const GROUP_FROM = 4;

/** The fault list by car system, with model-year buttons that narrow it. Every fault is in the server HTML. */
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
  const sorted = [...items].sort(compareIssues);
  const dated = year == null ? sorted : sorted.filter((i) => appliesToYear(i.years, year));
  const undated = year == null ? [] : sorted.filter((i) => !i.years);
  const showButtons = fixedYear == null && years.length > 1 && items.some((i) => i.years);
  const n = dated.length;
  // The faults cover the model years their sources name (usually a whole generation), not one year:
  // on a year page, say which years, e.g. "2019 onwards", with the selected year in brackets.
  const span = fixedYear == null ? null : coverage(dated, fixedYear);
  const spanText = !span ? '' : span.to == null
    ? (isEn ? tr`${span.from} onwards` : `${span.from} ואילך`)
    : span.from === span.to ? String(span.from) : `${span.from}-${span.to}`;
  const count = span
    ? (isEn
      ? (n === 1 ? tr`${n} fault reported for ${spanText} models (includes ${year})` : tr`${n} faults reported for ${spanText} models (includes ${year})`)
      : `${n === 1 ? 'תקלה אחת' : `${n} תקלות`} שדווחו לדגמי ${spanText} (כולל ${year})`)
    : isEn
    ? (year ? (n === 1 ? tr`${n} fault for ${year}` : tr`${n} faults for ${year}`) : (n === 1 ? tr`${n} fault` : tr`${n} faults`))
    : `${n === 1 ? 'תקלה אחת' : `${n} תקלות`}${year ? ` לשנת ${year}` : ''}`;

  const list = (rows: KnownIssueItem[]) => (
    <ul className={css.list}>
      {rows.map((i) => (
        <li key={i.id} className={css.item}>
          <div className={css.text}>
            {i.text}
            {i.singleOwner && <>{' '}<span className={css.owner}>{isEn ? tr('One owner’s report') : 'דיווח של בעל רכב אחד'}</span></>}
          </div>
          <div className={css.note}>
            {i.note ?? (i.years ? '' : isEn ? tr('Years not stated') : 'השנים לא צוינו')}
          </div>
          <div className={css.from}>
            {i.reportCount != null && i.reportCount > 0 && (
              <>{isEn ? tr`${fmt(i.reportCount)} complaints · ` : `${fmt(i.reportCount)} תלונות · `}</>
            )}
            {i.sourceUrl ? (
              <a className={css.source} href={i.sourceUrl} target="_blank" rel="noopener nofollow"
                aria-label={isEn ? tr`Source: ${i.sourceLabel}` : `מקור: ${i.sourceLabel}`}>
                <bdi>{i.sourceLabel}</bdi>
              </a>
            ) : <bdi>{i.sourceLabel}</bdi>}
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      {showButtons && (
        <div role="group" aria-label={isEn ? tr('Filter faults by model year') : 'סינון תקלות לפי שנת דגם'} className={css.years}>
          {[null, ...years].map((y) => (
            <button key={y ?? 'all'} type="button" className={css.year} aria-pressed={picked === y} onClick={() => setPicked(y)}>
              {y ?? (isEn ? tr('All years') : 'כל השנים')}
            </button>
          ))}
        </div>
      )}
      <div aria-live="polite">
        {n > 0 ? (
          <>
            <p className={css.count}>{count}</p>
            {n < GROUP_FROM ? <div className={css.group} style={{ marginTop: 10 }}>{list(dated)}</div> : ISSUE_GROUPS.map((g) => {
              const rows = dated.filter((i) => i.group === g.id);
              return rows.length > 0 && (
                <div key={g.id} className={css.group}>
                  <h3 className={css.groupTitle}>
                    {isEn ? tr(g.en) : g.he} <span className={css.groupCount}>{rows.length}</span>
                  </h3>
                  {list(rows)}
                </div>
              );
            })}
          </>
        ) : (
          <p className={css.count}>
            {isEn ? tr`We have no documented faults for model year ${year}.` : `אין אצלנו תקלות מתועדות לשנת ${year}.`}
          </p>
        )}
        {undated.length > 0 && (
          <div className={css.group}>
            <h3 className={css.groupTitle}>
              {isEn ? tr('The source does not say which years') : 'המקור לא מציין לאילו שנים'}{' '}
              <span className={css.groupCount}>{undated.length}</span>
            </h3>
            {list(undated)}
          </div>
        )}
      </div>
    </>
  );
}
