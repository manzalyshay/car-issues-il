import type { KnownIssue } from '@/lib/knownIssuesDb';
import { knownIssueSourceLabel } from '@/lib/knownIssuesDb';
import { staticHebrewTitle } from '@/lib/translateCache';

/**
 * "Reported faults" on the problems page: faults owners report abroad (NHTSA complaints,
 * Which? and What Car? owner surveys), each with its source. Hebrew pages show only
 * issues that have a hand-written Hebrew title, so no English text slips in.
 */
export default function KnownIssuesSection({ issues, makeName, modelName, isEn }: {
  issues: KnownIssue[];
  makeName: string;
  modelName: string;
  isEn: boolean;
}) {
  const items = issues
    .map((i) => ({ ...i, label: isEn ? i.title : staticHebrewTitle(i.title) }))
    .filter((i): i is typeof i & { label: string } => !!i.label)
    // Some models hold the same complaint title more than once (e.g. three "Excessive Oil Consumption").
    .filter((i, idx, all) => all.findIndex((o) => o.label === i.label) === idx);
  if (!items.length) return null;

  const fmt = (n: number) => n.toLocaleString(isEn ? 'en-US' : 'he-IL');
  const prefix = /^[A-Za-z0-9]/.test(makeName) ? 'ל-' : 'ל';
  // Name only the kinds of source this model actually has.
  const hasUs = items.some((i) => i.source === 'nhtsa');
  const hasUk = items.some((i) => i.source === 'which' || i.source === 'whatcar');
  const hasCc = items.some((i) => i.source === 'carcomplaints');
  const sources = isEn
    ? [hasUs && 'US safety complaints (NHTSA)', hasCc && 'US owner complaints (CarComplaints.com)', hasUk && 'UK owner surveys'].filter(Boolean).join(' and ')
    : [hasUs && 'תלונות לרשות הבטיחות בדרכים בארה״ב (NHTSA)', hasCc && 'תלונות בעלים באתר CarComplaints בארה״ב', hasUk && 'סקרי בעלים בבריטניה'].filter(Boolean).join(' ו');
  const intro = isEn
    ? `The faults owners report most${sources ? `, from ${sources}` : ''}. These are owner reports, not a manufacturer finding, and the cars sold in Israel may differ.`
    : `התקלות שבעלי רכב מדווחים עליהן הכי הרבה${sources ? `, לפי ${sources}` : ''}. אלה דיווחים של בעלים ולא ממצא של היצרן, והדגמים שנמכרים בישראל עשויים להיות שונים.`;

  return (
    <section className="card" aria-labelledby="known-issues-title" style={{ padding: '18px 20px', marginBottom: 20 }}>
      <h2 id="known-issues-title" style={{ margin: '0 0 6px', fontSize: '1.15rem', fontWeight: 800 }}>
        {isEn ? `Reported faults: ${makeName} ${modelName}` : `תקלות מדווחות ${prefix}${makeName} ${modelName}`}
      </h2>
      <p style={{ margin: '0 0 14px', fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.6 }}>
        {intro}
      </p>
      <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {items.map((i) => (
          <li key={i.id} style={{ lineHeight: 1.55 }}>
            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{i.label}</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {i.reportCount != null && i.reportCount > 0 && (
                <>{isEn ? `${fmt(i.reportCount)} complaints · ` : `${fmt(i.reportCount)} תלונות · `}</>
              )}
              {isEn ? 'Source: ' : 'מקור: '}
              {i.sourceUrl ? (
                <a href={i.sourceUrl} target="_blank" rel="noopener nofollow" style={{ color: 'var(--accent)' }}>
                  <bdi>{knownIssueSourceLabel(i.source)}</bdi>
                </a>
              ) : <bdi>{knownIssueSourceLabel(i.source)}</bdi>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
