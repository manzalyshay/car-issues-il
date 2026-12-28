/**
 * Text for the per-model "common problems" page, built only from stored facts:
 * Israeli Ministry of Transport recall notices, cached US recalls and the model's
 * documented weaknesses. Pure functions - no DB access - so they are unit-testable.
 */
import type { Locale } from './translations';
import { enTr, type Tr } from './ru/makeTr.ts';
import type { IsraeliRecall } from './israeliRecallsDb';

/** The Ministry's fixed category lists, in English (every value in recalls_il as of 2026-11-29). */
export const IL_FAULT_TYPE_EN: Record<string, string> = {
  'אביזרים': 'Accessories',
  'אחר': 'Other',
  'בלמים': 'Brakes',
  'היגוי ומתלים': 'Steering and suspension',
  'חגורות בטיחות': 'Seat belts',
  'חשמל אליקטרוניקה ומיזוג': 'Electrical, electronics and A/C',
  'כריות אוויר': 'Airbags',
  'מנוע ומערכותיו': 'Engine',
  'מערכת הבטיחות': 'Safety systems',
  'מערכת הדלק': 'Fuel system',
  'מערכת העברת כוח': 'Drivetrain',
  'מערכת הפליטה': 'Exhaust system',
  'מערכת יציבות': 'Stability control',
  'מרכב ושילדה': 'Body and chassis',
};
export const IL_FIX_METHOD_EN: Record<string, string> = {
  'בדיקה': 'Inspection',
  'החלפה': 'Part replacement',
  'הידוק': 'Tightening',
  'התקנת אביזר': 'Accessory installation',
  'טיפול': 'Service',
  'עדכון תוכנה': 'Software update',
};

/** Ministry catch-all category (Hebrew, or its English label) - not informative enough to headline. */
const OTHER_FAULTS = new Set(['אחר', 'Other']);

/** Ministry spellings tidied for display. */
const FAULT_LABELS: Record<string, string> = {
  'חשמל אליקטרוניקה ומיזוג': 'חשמל, אלקטרוניקה ומיזוג',
  'מרכב ושילדה': 'מרכב ושלדה',
};

export function faultLabel(faultType: string | null | undefined): string {
  const f = (faultType ?? '').trim();
  return FAULT_LABELS[f] ?? f;
}

/** "2015–2020", "2019" or "" when the production window is unknown. */
export function buildYearsLabel(r: Pick<IsraeliRecall, 'buildBegin' | 'buildEnd'>): string {
  const b = parseInt((r.buildBegin || '').slice(0, 4));
  const e = parseInt((r.buildEnd || '').slice(0, 4));
  if (isNaN(b) && isNaN(e)) return '';
  if (isNaN(b)) return String(e);
  if (isNaN(e) || e === b) return String(b);
  return `${b}–${e}`;
}

export interface IlRecallSummary {
  total: number;
  /** Notices typed as a safety defect (as opposed to a technical service campaign). */
  safety: number;
  latestYear: number | null;
  /** Named systems by number of notices, most frequent first ("other" excluded). */
  systems: { label: string; count: number }[];
}

export function summarizeIlRecalls(recalls: Pick<IsraeliRecall, 'year' | 'faultType' | 'recallType'>[]): IlRecallSummary {
  const counts = new Map<string, number>();
  let latestYear: number | null = null;
  let safety = 0;
  for (const r of recalls) {
    if (r.year != null && (latestYear == null || r.year > latestYear)) latestYear = r.year;
    if ((r.recallType ?? '').includes('בטיחות')) safety++;
    const f = (r.faultType ?? '').trim();
    if (f && !OTHER_FAULTS.has(f)) counts.set(f, (counts.get(f) ?? 0) + 1);
  }
  const systems = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'he'))
    .map(([f, count]) => ({ label: faultLabel(f), count }));
  return { total: recalls.length, safety, latestYear, systems };
}

const heRecallCount = (n: number) => (n === 1 ? 'קריאת שירות אחת' : `${n} קריאות שירות`);

export interface IssuesFacts {
  makeName: string;
  modelName: string;
  il: IlRecallSummary;
  usRecallCount: number;
  cons: string[];
  /** The page has a "Reported faults" section. */
  hasReportedFaults?: boolean;
  /** The page lists weaknesses found in road tests. */
  hasRoadTestWeaknesses?: boolean;
}

/** Opening paragraph: answers "what goes wrong with this model" from the data on the page. */
export function buildIssuesIntro(f: IssuesFacts, locale: Locale, tr: Tr = enTr): string {
  const name = `${f.makeName} ${f.modelName}`;
  const parts: string[] = [];
  if (locale !== 'he') {
    if (f.il.total > 0) {
      let s = tr`${f.il.total} Israeli recall notice${f.il.total === 1 ? tr(' has') : tr('s have')} been published for the ${name} by the Ministry of Transport`;
      if (f.il.latestYear) s += tr`, the latest in ${f.il.latestYear}`;
      parts.push(`${s}.`);
      if (f.il.systems.length > 0) {
        const en = (label: string) => tr(IL_FAULT_TYPE_EN[label] ?? IL_FAULT_TYPE_EN[Object.keys(FAULT_LABELS).find((k) => FAULT_LABELS[k] === label) ?? ''] ?? label);
        const top = f.il.systems.slice(0, 3).map((x) => (f.il.total > 1 ? `${en(x.label)} (${x.count})` : en(x.label)));
        parts.push(`${f.il.systems.length === 1 ? tr('System affected') : tr('Most frequent systems')}: ${top.join(', ')}.`);
      }
    }
    if (f.usRecallCount > 0) {
      parts.push(tr`${f.usRecallCount} US safety recall${f.usRecallCount === 1 ? tr(' has') : tr('s have')} been recorded for the ${name}.`);
    }
    if (f.cons.length > 0) {
      parts.push(tr`The weaknesses raised most often: ${f.cons.slice(0, 3).join('; ')}.`);
    }
    return parts.join(' ');
  }
  if (f.il.total > 0) {
    let s = `ל${name} פורסמו בישראל ${heRecallCount(f.il.total)} (ריקול) רשמיות במאגר משרד התחבורה`;
    if (f.il.latestYear) s += `, האחרונה בשנת ${f.il.latestYear}`;
    parts.push(`${s}.`);
    if (f.il.safety > 0) {
      parts.push(f.il.safety === f.il.total
        ? (f.il.total === 1 ? 'היא סווגה כתקלה סדרתית בטיחותית.' : 'כולן סווגו כתקלה סדרתית בטיחותית.')
        : `${f.il.safety} מהן סווגו כתקלה סדרתית בטיחותית.`);
    }
    if (f.il.systems.length > 0) {
      const top = f.il.systems.slice(0, 3).map((x) => (f.il.total > 1 ? `${x.label} (${x.count})` : x.label));
      parts.push(`${f.il.systems.length === 1 ? 'המערכת שבה נמצאה התקלה' : 'המערכות שחזרו הכי הרבה'}: ${top.join(', ')}.`);
    }
  } else {
    parts.push(`ל${name} לא נמצאו קריאות שירות (ריקול) במאגר משרד התחבורה.`);
  }
  if (f.usRecallCount > 0) {
    parts.push(`בארה״ב ${f.usRecallCount === 1 ? 'תועד ריקול אחד' : `תועדו ${f.usRecallCount} ריקולים`} לדגם.`);
  }
  if (f.cons.length > 0) {
    parts.push(`החולשות שעולות בביקורות: ${f.cons.slice(0, 3).join('; ')}.`);
  }
  return parts.join(' ');
}

/**
 * Models whose documented problems (known_issues, listed on the page) headline the Hebrew search
 * result instead of the recall counts. Each phrase restates an entry shown on the page, so update
 * it if that entry changes. `title` is the short form for the page title.
 */
export const ISSUE_HEADLINES_HE: Record<string, { title: string; problems: string[] }> = {
  'nissan/qashqai': {
    title: 'CVT, מנוע וריקולים',
    problems: ['טלטולים בתיבת CVT', 'צריכת שמן במנוע 1.2 טורבו', 'דפיקות בהגה'],
  },
  'kia/sportage': {
    title: 'מנוע, תיבה וריקולים',
    problems: ['שחיקת בוכנות במנועי בנזין 2.0', 'טלטולים בתיבה האוטומטית', 'דפיקות בהגה'],
  },
};

/** Hebrew description that opens with the model's documented problems, then the recall counts. */
export function buildHeadlineDescription(f: IssuesFacts, problems: string[]): string {
  const recalls = [
    f.il.total > 0 && `${f.il.total === 1 ? 'ריקול אחד' : `${f.il.total} ריקולים`} בישראל${f.il.latestYear ? ` (האחרון ב-${f.il.latestYear})` : ''}`,
    f.usRecallCount > 0 && `${f.usRecallCount === 1 ? 'ריקול אחד' : `${f.usRecallCount} ריקולים`} בארה״ב`,
  ].filter(Boolean).join(' ו-');
  return `התקלות שדווחו ב${f.makeName} ${f.modelName}: ${problems.join(', ')}.${recalls ? ` ${recalls}.` : ''}`;
}

/** Search-result description stating the page's actual numbers; null when there is nothing specific to say. */
export function buildIssuesDescription(f: IssuesFacts, locale: Locale, tr: Tr = enTr): string | null {
  const name = `${f.makeName} ${f.modelName}`;
  // Both sources, as on the page: Israeli notices (Ministry of Transport) and US recalls (NHTSA).
  if (locale !== 'he') {
    const counts = [
      f.il.total > 0 && tr`${f.il.total} Israeli recall${f.il.total === 1 ? '' : 's'}`,
      f.usRecallCount > 0 && tr`${f.usRecallCount} US recall${f.usRecallCount === 1 ? '' : 's'}`,
    ].filter(Boolean).join(tr(' and '));
    if (!counts) return null;
    // The closing words name only sections this model's page has.
    const extras = [f.hasReportedFaults && tr('reported faults'), f.hasRoadTestWeaknesses && tr('weaknesses found in road tests')].filter(Boolean).join(tr(' and '));
    return tr`${name} problems: ${counts}${extras ? tr`, plus ${extras}` : tr(', with the details of each recall')}.`;
  }
  if (f.il.total === 0 && f.usRecallCount === 0) return null;
  const parts: string[] = [];
  if (f.il.total > 0) {
    const systems = f.il.systems.slice(0, 3).map((x) => x.label).join(', ');
    let s = `${heRecallCount(f.il.total)} (ריקול) בישראל ל${name}`;
    if (f.il.latestYear) s += `, האחרונה ב-${f.il.latestYear}`;
    if (systems) s += `: ${systems}`;
    parts.push(`${s}.`);
  }
  if (f.usRecallCount > 0) {
    parts.push(f.il.total > 0
      ? `בארה״ב: ${f.usRecallCount === 1 ? 'ריקול אחד' : `${f.usRecallCount} ריקולים`}.`
      : `${f.usRecallCount === 1 ? 'ריקול אחד' : `${f.usRecallCount} ריקולים`} בארה״ב ל${name}.`);
  }
  // The closing sentence names only sections this model's page has.
  const extras = [f.hasReportedFaults && 'תקלות שדווחו', f.hasRoadTestWeaknesses && 'חולשות ממבחני דרכים'].filter(Boolean).join(' ו');
  return `${parts.join(' ')} ${extras ? `בעמוד גם ${extras}` : 'פירוט כל ריקול בעמוד'}.`;
}
