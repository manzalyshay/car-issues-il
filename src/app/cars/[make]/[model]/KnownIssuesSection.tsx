import { getTr } from '@/lib/tr';
import type { KnownIssue } from '@/lib/knownIssuesDb';
import { knownIssueSourceLabel } from '@/lib/knownIssuesDb';
import { visibleKnownIssues } from '@/lib/visibleKnownIssues';
import { appliesToYear, issueYears } from '@/lib/issueYears';
import { issueGroupId, splitIssueLabel } from '@/lib/issueDisplay';
import { engineOffered, issueEngine, type OfferedEngine } from '@/lib/issueEngines';
import KnownIssuesList from './KnownIssuesList';
import css from './KnownIssues.module.css';

/**
 * "Reported faults" on the problems page: faults reported abroad (NHTSA complaints, Which? and
 * What Car? owner surveys, ADAC breakdown statistics, car-press articles), each with its source. Hebrew pages show only
 * issues that have a hand-written Hebrew title, so no English text slips in.
 */
export default async function KnownIssuesSection({ issues, makeName, modelName, isEn, modelYears, year, offeredEngines }: {
  issues: KnownIssue[];
  makeName: string;
  modelName: string;
  isEn: boolean;
  /** The model's years, offered as filter buttons. */
  modelYears?: number[];
  /** On a model-year page: only this year's faults. */
  year?: number;
  /** On a model-year page: the engines sold in Israel that year. Faults naming another engine are left out. */
  offeredEngines?: OfferedEngine[];
}) {
  const tr = await getTr();
  const visible = visibleKnownIssues(issues, isEn).map((i) => ({ ...i, years: issueYears(i.title) }));
  const items = year == null ? visible : visible.filter((i) =>
    (!i.years || appliesToYear(i.years, year)) && engineOffered(issueEngine(i.title), offeredEngines ?? []));
  // A year page with nothing dated to that year has nothing specific to say.
  if (!items.length || (year != null && !items.some((i) => i.years))) return null;

  const prefix = /^[A-Za-z0-9]/.test(makeName) ? 'ל-' : 'ל';
  // Name only the kinds of source this model actually has.
  const isRecall = (i: KnownIssue) => i.id.startsWith('recall-');
  const hasUs = items.some((i) => i.source === 'nhtsa');
  const hasUk = items.some((i) => i.source === 'which' || i.source === 'whatcar');
  const hasDe = items.some((i) => i.source === 'adac');
  const hasRecall = items.some(isRecall);
  // Car-press findings abroad (tests, used-car guides, "what breaks" articles), not recalls and not owner surveys.
  const hasTest = items.some((i) => !isRecall(i) && ['carexpert', 'carsguide', 'carnewschina', 'autoru', 'zr', 'autoexpress', 'cararac', 'autocar', 'canberratimes', 'autokatalog', 'carbuyer', 'carsales', 'rac', 'largus', 'unsealed4x4', '4x4australia', 'australiancar', 'parkers', 'autotraderca', 'auto123', 'fichesauto', 'carvago', 'lenta', 'autocentrum', 'xpengguru', 'drom', 'autoblogit', 'minbilkoll', 'interia', 'mobilsiden', 'oeamtc', 'thenational', 'hurriyet', 'carmudi', 'autocarindia'].includes(i.source));
  // Israeli press: faults, class actions and recalls published in Israel.
  const hasIl = items.some((i) => ['thecar', 'ynet', 'walla', 'icar', 'autocoil', 'calcalist', 'overdrive', 'ice'].includes(i.source));
  // Israeli forum threads: what single owners wrote, not a finding.
  const hasForum = items.some((i) => i.source === 'carsforum');
  const ownerOnly = !hasRecall && !hasTest && !hasDe && !hasIl && !hasForum;
  const sources = (isEn
    ? [hasIl && tr('Israeli press reports'), hasForum && tr('owner posts on an Israeli car forum'), hasUs && tr('US safety complaints (NHTSA)'), hasUk && tr('UK owner surveys'), hasDe && tr('ADAC breakdown statistics (Germany)'), hasTest && tr('car-press articles and tests abroad'), hasRecall && tr('recalls issued abroad')]
    : [hasIl && 'כתבות באתרי חדשות ורכב בישראל', hasForum && 'דיווחי בעלים בפורום רכב ישראלי', hasUs && 'תלונות לרשות הבטיחות בדרכים בארה״ב (NHTSA)', hasUk && 'סקרי בעלים בבריטניה', hasDe && 'סטטיסטיקת קריאות השירות של ADAC בגרמניה', hasTest && 'כתבות ומבחנים של אתרי רכב בחו״ל', hasRecall && 'ריקולים שפורסמו בחו״ל']
  ).filter(Boolean).join(isEn ? ', ' : ', ');
  const intro = isEn
    ? tr`${ownerOnly ? tr('The faults owners report most') : tr('Faults reported for this model')}${sources ? tr`, from ${sources}` : ''}.${ownerOnly ? tr(' These are owner reports, not a manufacturer finding.') : ''}${hasForum ? tr(' Forum posts describe the experience of single owners, not necessarily a common fault.') : ''} The cars sold in Israel may differ.`
    : `${ownerOnly ? 'התקלות שבעלי רכב מדווחים עליהן הכי הרבה' : 'תקלות שדווחו בדגם הזה'}${sources ? `, לפי ${sources}` : ''}.${ownerOnly ? ' אלה דיווחים של בעלים ולא ממצא של היצרן.' : ''}${hasForum ? ' דיווחים בפורום מתארים ניסיון של בעלי רכב בודדים, ולא בהכרח תקלה נפוצה.' : ''} הדגמים שנמכרים בישראל עשויים להיות שונים.`;

  const recallNote = isEn
    ? tr('A recall issued in another country does not necessarily cover cars sold in Israel: check with the importer by VIN.')
    : 'ריקול שפורסם במדינה אחרת לא בהכרח חל על הרכבים שנמכרו בישראל. כדאי לבדוק מול היבואן לפי מספר השלדה.';

  return (
    <section className="card" aria-labelledby="known-issues-title" style={{ padding: '18px 20px', marginBottom: 20 }}>
      <h2 id="known-issues-title" style={{ margin: '0 0 6px', fontSize: '1.15rem', fontWeight: 800 }}>
        {isEn ? tr`Reported faults: ${makeName} ${modelName}${year ? ` ${year}` : ''}` : `תקלות מדווחות ${prefix}${makeName} ${modelName}${year ? ` ${year}` : ''}`}
      </h2>
      <details className={css.about}>
        <summary>{isEn ? tr('Where this comes from, and what to keep in mind') : 'מאיפה המידע, ומה חשוב לדעת'}</summary>
        <p>{intro}</p>
      </details>
      {hasRecall && <p className={css.recallNote}>{recallNote}</p>}
      <KnownIssuesList
        items={items.map((i) => ({
          id: i.id, group: issueGroupId(i.category), ...splitIssueLabel(i.label), reportCount: i.reportCount, sourceUrl: i.sourceUrl,
          sourceLabel: knownIssueSourceLabel(i.source, isEn), years: i.years,
        }))}
        years={[...new Set(modelYears ?? [])].sort((a, b) => b - a)}
        fixedYear={year}
        isEn={isEn}
      />
    </section>
  );
}
