/**
 * The engine a reported fault is about, read from the start of its English title, e.g.
 * "1.6 Petrol (1ZR-FE): Water Pump Leaks", "2.0/2.5 Petrol: ...", "Plug-In Hybrid: ...", "Diesel: ...".
 * Used on model-year pages to leave out faults of engines that year was not sold with in Israel.
 */
export type Fuel = 'petrol' | 'diesel' | 'hybrid' | 'phev' | 'electric';
export interface IssueEngine { liters: number[]; fuels: Fuel[] }
export interface OfferedEngine { cc?: number | null; type?: string | null; /** Trim name, e.g. "2.5 ל' דיזל, ידני" */ name?: string | null }

/** The title's lead-in before ":" when it is short enough to be a label ("1.6 Petrol:", "Hybrid:"). */
function leadIn(title: string): string | null {
  const i = title.indexOf(':');
  return i > 1 && i <= 45 ? title.slice(0, i) : null;
}

export function issueEngine(title: string): IssueEngine | null {
  const lead = leadIn(title);
  if (!lead) return null;
  // "Previous Generation, 1.5 Diesel" / "S-Cross 1.6 Petrol": the engine words count wherever they are in the label.
  const liters = [...lead.matchAll(/\b(\d\.\d{1,2})(?=\b|\/)/g)].map((m) => Number(m[1]));
  const fuels = new Set<Fuel>();
  if (/plug-in|\bphev\b/i.test(lead)) fuels.add('phev');
  else if (/hybrid|e-boxer/i.test(lead)) fuels.add('hybrid');
  if (/\bpetrol\b|\bgasoline\b|\btsi\b|\btfsi\b/i.test(lead)) fuels.add('petrol');
  if (/\bdiesel\b|\bbluehdi\b|\btdi\b|\bcrdi\b/i.test(lead)) fuels.add('diesel');
  if (/\belectric\b|\bev\b/i.test(lead)) fuels.add('electric');
  // A displacement with no fuel word, e.g. "1.2 Turbo:" - still names an engine.
  if (!liters.length && !fuels.size) return null;
  return { liters, fuels: [...fuels] };
}

function fuelOf(type: string | null | undefined): Fuel | null {
  if (!type) return null;
  const t = type.toLowerCase();
  if (t === 'phev' || t.includes('תקע')) return 'phev';
  if (t.includes('hybrid') || t.includes('היברידי')) return 'hybrid';
  if (t.includes('diesel') || t.includes('דיזל')) return 'diesel';
  if (t.includes('electric') || t.includes('חשמלי')) return 'electric';
  if (t.includes('petrol') || t.includes('gasoline') || t.includes('בנזין')) return 'petrol';
  return null;
}

/**
 * A diesel by its trim name ("2.5 ל' דיזל", "1.5dCI", "1.6TDI"). Some diesel trims are stored with
 * engine type petrol (Isuzu D-Max 2012-2020, Renault Kangoo), so the name decides.
 */
const DIESEL_NAME = /דיזל|(?<![a-z])(?:diesel|c?dti|tdi|cdi|dci|crdi|(?:blue)?hdi)(?![a-z])/i;

/** Does a trim's fuel fit the fuel a title names? A hybrid has a petrol engine; "Hybrid" covers plug-ins too. */
function fuelFits(named: Fuel, trim: Fuel | null): boolean {
  if (trim == null) return true;
  if (named === 'petrol') return trim === 'petrol' || trim === 'hybrid' || trim === 'phev';
  if (named === 'hybrid') return trim === 'hybrid' || trim === 'phev';
  return named === trim;
}

/**
 * false only when the title names an engine and none of the year's engines matches it.
 * With no engine list (no trim data for the year) nothing is ruled out.
 */
export function engineOffered(engine: IssueEngine | null, offered: OfferedEngine[]): boolean {
  if (!engine || !offered.length) return true;
  return offered.some((o) => {
    const fuel = fuelOf(o.type);
    const diesel = DIESEL_NAME.test(o.name ?? '');
    const fuelOk = !engine.fuels.length || engine.fuels.some((f) =>
      // A diesel hybrid keeps its hybrid faults and has the diesel ones too.
      diesel && (f === 'diesel' || f === 'petrol') ? f === 'diesel' : fuelFits(f, fuel));
    const sizeOk = !engine.liters.length || o.cc == null || engine.liters.some((l) => Math.abs(o.cc! / 1000 - l) < 0.06);
    return fuelOk && sizeOk;
  });
}
