import type { KnownIssue } from '@/lib/knownIssuesDb';
import { knownIssueSourceLabel } from '@/lib/knownIssuesDb';
import { staticHebrewTitle } from '@/lib/translateCache';

/**
 * "Reported faults" on the problems page: faults reported abroad (NHTSA complaints, Which? and
 * What Car? owner surveys, ADAC breakdown statistics, car-press articles), each with its source. Hebrew pages show only
 * issues that have a hand-written Hebrew title, so no English text slips in.
 */
export default function KnownIssuesSection({ issues, makeName, modelName, isEn }: {
  issues: KnownIssue[];
  makeName: string;
  modelName: string;
  isEn: boolean;
}) {
  const items = issues
    // CarComplaints rows are single complaint titles with no counts or model years; hidden here
    // until they are replaced with counted data (plate lookup and the brand summary still use them).
    .filter((i) => i.source !== 'carcomplaints')
    .map((i) => ({ ...i, label: isEn ? i.title : staticHebrewTitle(i.title) }))
    .filter((i): i is typeof i & { label: string } => !!i.label)
    // Some models hold the same complaint title more than once (e.g. three "Excessive Oil Consumption").
    .filter((i, idx, all) => all.findIndex((o) => o.label === i.label) === idx);
  if (!items.length) return null;

  const fmt = (n: number) => n.toLocaleString(isEn ? 'en-US' : 'he-IL');
  const prefix = /^[A-Za-z0-9]/.test(makeName) ? 'ל-' : 'ל';
  // Name only the kinds of source this model actually has.
  const isRecall = (i: KnownIssue) => i.id.startsWith('recall-');
  const hasUs = items.some((i) => i.source === 'nhtsa');
  const hasUk = items.some((i) => i.source === 'which' || i.source === 'whatcar');
  const hasDe = items.some((i) => i.source === 'adac');
  const hasRecall = items.some(isRecall);
  // Car-press findings abroad (tests, used-car guides, "what breaks" articles), not recalls and not owner surveys.
  const hasTest = items.some((i) => !isRecall(i) && ['carexpert', 'carsguide', 'carnewschina', 'autoru', 'zr', 'autoexpress', 'cararac'].includes(i.source));
  const ownerOnly = !hasRecall && !hasTest && !hasDe;
  const sources = (isEn
    ? [hasUs && 'US safety complaints (NHTSA)', hasUk && 'UK owner surveys', hasDe && 'ADAC breakdown statistics (Germany)', hasTest && 'car-press articles and tests abroad', hasRecall && 'recalls issued abroad']
    : [hasUs && 'תלונות לרשות הבטיחות בדרכים בארה״ב (NHTSA)', hasUk && 'סקרי בעלים בבריטניה', hasDe && 'סטטיסטיקת קריאות השירות של ADAC בגרמניה', hasTest && 'כתבות ומבחנים של אתרי רכב בחו״ל', hasRecall && 'ריקולים שפורסמו בחו״ל']
  ).filter(Boolean).join(isEn ? ', ' : ', ');
  const intro = isEn
    ? `${ownerOnly ? 'The faults owners report most' : 'Faults reported for this model'}${sources ? `, from ${sources}` : ''}.${ownerOnly ? ' These are owner reports, not a manufacturer finding.' : ''}${hasRecall ? ' A recall issued in another country does not necessarily cover cars sold in Israel: check with the importer by VIN.' : ''} The cars sold in Israel may differ.`
    : `${ownerOnly ? 'התקלות שבעלי רכב מדווחים עליהן הכי הרבה' : 'תקלות שדווחו בדגם הזה'}${sources ? `, לפי ${sources}` : ''}.${ownerOnly ? ' אלה דיווחים של בעלים ולא ממצא של היצרן.' : ''}${hasRecall ? ' ריקול שפורסם במדינה אחרת לא בהכרח חל על הרכבים שנמכרו בישראל, וכדאי לבדוק מול היבואן לפי מספר השלדה.' : ''} הדגמים שנמכרים בישראל עשויים להיות שונים.`;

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
