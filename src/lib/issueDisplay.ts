import type { YearSpan } from './issueYears';

/** How the "Reported faults" list is laid out: faults grouped by car system, each split into fault text and its years. */

export const ISSUE_GROUPS = [
  { id: 'engine', he: 'מנוע, דלק וקירור', en: 'Engine, fuel and cooling', categories: ['engine', 'powertrain', 'fuel', 'cooling'] },
  { id: 'gearbox', he: 'גיר והנעה', en: 'Gearbox and drivetrain', categories: ['transmission', 'drivetrain'] },
  { id: 'hybrid', he: 'מערכת היברידית וחשמלית', en: 'Hybrid and electric system', categories: ['hybrid'] },
  { id: 'brakes', he: 'בלמים', en: 'Brakes', categories: ['brakes'] },
  { id: 'chassis', he: 'היגוי, מתלים וגלגלים', en: 'Steering, suspension and wheels', categories: ['steering', 'suspension', 'wheels'] },
  { id: 'electrical', he: 'חשמל, עזרי נהיגה ומיזוג', en: 'Electrics, driver aids and air conditioning', categories: ['electrical', 'driver-assist', 'hvac'] },
  { id: 'restraints', he: 'כריות אוויר וחגורות', en: 'Airbags and seat belts', categories: ['airbags'] },
  { id: 'body', he: 'מרכב ותא נוסעים', en: 'Body and interior', categories: ['body', 'interior'] },
  // Anything not named above, so no fault can drop out of the list.
  { id: 'other', he: 'תקלות נוספות', en: 'Other faults', categories: [] },
] as const;

export type IssueGroupId = (typeof ISSUE_GROUPS)[number]['id'];

export function issueGroupId(category: string | null | undefined): IssueGroupId {
  return ISSUE_GROUPS.find((g) => (g.categories as readonly string[]).includes(category ?? ''))?.id ?? 'other';
}

const LRI = '\u2066';
const PDI = '\u2069';
const WJ = '\u2060';

/** Number ranges ("30,000-50,000", "2016-2021") stay in reading order in Hebrew text and never break across lines. */
export function isolateRanges(text: string): string {
  return text.replace(/(?<![\d,./A-Za-z]|[\dA-Za-z]-)(\d(?:[\d,]*\d)?)\s?[-–]\s?(\d(?:[\d,]*\d)?)(?![\d/-])/g, `${LRI}$1${WJ}–${WJ}$2${PDI}`);
}

export interface IssueLabelParts {
  text: string;
  /** What the source says about years, word for word, e.g. "2016-2021" or "Recall In Europe, Built 2015". */
  note: string | null;
  /** Written by one car owner, not a finding. */
  singleOwner: boolean;
}

const SINGLE_OWNER = /, (?:One Owner Reports|сообщает один владелец|לפי דיווח של בעל רכב)$/;

export function splitIssueLabel(label: string): IssueLabelParts {
  const m = /^(.*\S)\s*\(([^()]*\b20\d\d[^()]*)\)$/.exec(label);
  const text = m ? m[1] : label;
  return {
    text: isolateRanges(text.replace(SINGLE_OWNER, '')),
    note: m ? isolateRanges(m[2]) : null,
    singleOwner: SINGLE_OWNER.test(text),
  };
}

/** Within a group: newest cars first, faults without years after them, single-owner reports last. */
export function compareIssues(a: { years: YearSpan[] | null; singleOwner: boolean }, b: { years: YearSpan[] | null; singleOwner: boolean }): number {
  const latest = (y: YearSpan[] | null) => (y?.length ? Math.max(...y.map((s) => s.to ?? 9999)) : 0);
  return Number(a.singleOwner) - Number(b.singleOwner) || latest(b.years) - latest(a.years);
}
