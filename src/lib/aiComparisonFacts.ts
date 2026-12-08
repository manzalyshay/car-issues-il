/**
 * Verified figures for the AI-written comparison on compare pages (/api/car-comparison).
 * The model is given only these figures and may quote no other number: earlier texts
 * invented specs ("CX-5: 875 L trunk"). Figures come from the current Israeli lineup in
 * D1 car_trims (importer / auto.co.il data), with the trunk compared like for like.
 */
import type { TrimSpecWithYear } from '@/lib/trimSpecsDb';
import { consumptionOf, comparableCargo, cargoBasisNote } from '@/lib/compareFacts';

type Lang = 'he' | 'en';

const fmt = (v: number) => Math.round(v).toLocaleString('en-US');
const span = (vals: number[], f: (v: number) => string = fmt) => {
  const mn = Math.min(...vals), mx = Math.max(...vals);
  return mn === mx ? f(mn) : `${f(mn)}-${f(mx)}`;
};

function modelLines(name: string, trims: TrimSpecWithYear[], lang: Lang): string[] {
  const he = lang === 'he';
  const out: string[] = [];
  const prices = trims.map(t => t.priceIls).filter((v): v is number => typeof v === 'number' && v >= 20000);
  // Shekel prices only on the Hebrew site (carissues.net shows no ILS prices)
  if (prices.length && he) out.push(`מחיר מחירון בישראל: ${span(prices)} ₪`);
  const hp = trims.map(t => t.engineHp).filter((v): v is number => typeof v === 'number' && v > 0);
  if (hp.length) out.push(he ? `הספק: ${span(hp)} כ"ס` : `Power: ${span(hp)} hp`);
  const c = consumptionOf(trims);
  if (c) {
    const f = (v: number) => v.toFixed(1);
    out.push(c.kind === 'electric'
      ? (he ? `צריכת חשמל: ${span([c.min, c.max], f)} קוט"ש ל-100 ק"מ` : `Energy use: ${span([c.min, c.max], f)} kWh/100 km`)
      : (he ? `צריכת דלק: ${span([c.min, c.max], f)} ק"מ לליטר` : `Fuel economy: ${span([c.min, c.max], f)} km/L`));
  }
  const seats = [...new Set(trims.map(t => t.seatCount).filter((v): v is number => typeof v === 'number' && v > 0))].sort();
  if (seats.length) out.push(he ? `מספר מושבים: ${seats.join(' או ')}` : `Seats: ${seats.join(' or ')}`);
  return out.length ? [`${name}:`, ...out.map(l => `- ${l}`)] : [];
}

/** Relative gap below which two figures count as "about the same" (as on the page). */
const differ = (a: number, b: number, threshold: number) => Math.abs(a - b) / Math.max(a, b) >= threshold;

/**
 * Who wins each figure, stated outright: given only the raw numbers the model drew wrong
 * conclusions ("the Corolla Cross is more economical at 20.0 km/l" against the Kona's 21.3).
 * Same thresholds as the page's "Who is better?" rows (lib/compareFacts).
 */
function verdictLines(nameA: string, trimsA: TrimSpecWithYear[], nameB: string, trimsB: TrimSpecWithYear[], lang: Lang, cargo: ReturnType<typeof comparableCargo>): string[] {
  const he = lang === 'he';
  const out: string[] = [];
  const same = he ? 'דומה בשני הדגמים' : 'about the same for both';
  const minOf = (t: TrimSpecWithYear[]) => { const v = t.map(x => x.priceIls).filter((x): x is number => typeof x === 'number' && x >= 20000); return v.length ? Math.min(...v) : null; };
  const maxOf = (t: TrimSpecWithYear[], k: 'engineHp') => { const v = t.map(x => x[k]).filter((x): x is number => typeof x === 'number' && x > 0); return v.length ? Math.max(...v) : null; };
  const pa = minOf(trimsA), pb = minOf(trimsB);
  if (he && pa && pb) out.push(`מחיר התחלתי: ${differ(pa, pb, 0.02) ? `${pa < pb ? nameA : nameB} זול יותר` : same}`);
  const ca = consumptionOf(trimsA), cb = consumptionOf(trimsB);
  if (ca && cb && ca.kind === cb.kind) {
    const aWins = ca.kind === 'electric' ? ca.score < cb.score : ca.score > cb.score;
    const w = differ(ca.score, cb.score, 0.02) ? (aWins ? nameA : nameB) : null;
    out.push(he ? `חיסכון בדלק: ${w ? `${w} חסכוני יותר` : same}` : `Fuel economy: ${w ? `the ${w} is more economical` : same}`);
  }
  if (cargo.comparable && cargo.a && cargo.b) {
    const w = differ(cargo.a, cargo.b, 0.05) ? (cargo.a > cargo.b ? nameA : nameB) : null;
    out.push(he ? `תא מטען: ${w ? `ל${w} תא מטען גדול יותר` : same}` : `Trunk: ${w ? `the ${w} has the bigger trunk` : same}`);
  }
  const ha = maxOf(trimsA, 'engineHp'), hb = maxOf(trimsB, 'engineHp');
  if (ha && hb) {
    const w = differ(ha, hb, 0.08) ? (ha > hb ? nameA : nameB) : null;
    out.push(he ? `הספק: ${w ? `${w} חזק יותר` : same}` : `Power: ${w ? `the ${w} is more powerful` : same}`);
  }
  return out.length ? [he ? 'מסקנות מהנתונים (מחייבות):' : 'What the figures show (binding):', ...out.map(l => `- ${l}`)] : [];
}

/** Fact block for the prompt; empty string when neither model has data. */
export function comparisonFacts(nameA: string, trimsA: TrimSpecWithYear[], nameB: string, trimsB: TrimSpecWithYear[], lang: Lang): string {
  const he = lang === 'he';
  const lines = [...modelLines(nameA, trimsA, lang), ...modelLines(nameB, trimsB, lang)];
  const cargo = comparableCargo(trimsA, trimsB);
  if (cargo.comparable && cargo.a && cargo.b) {
    const note = cargoBasisNote(cargo, lang);
    lines.push(he
      ? `תא מטען${note ? ` (${note})` : ''}: ${nameA} ${fmt(cargo.a)} ליטר, ${nameB} ${fmt(cargo.b)} ליטר`
      : `Trunk${note ? ` (${note})` : ''}: ${nameA} ${fmt(cargo.a)} L, ${nameB} ${fmt(cargo.b)} L`);
  }
  if (lines.length) lines.push(...verdictLines(nameA, trimsA, nameB, trimsB, lang, cargo));
  return lines.join('\n');
}

/**
 * Claims the facts cannot back: interior room, reliability and build quality have no figure
 * in the fact block, so a text making them is retried. Also a Latin letter glued to a Hebrew
 * one ("קrossover"), a garbled word.
 */
// Hebrew "reliable" only as a word of its own (not inside להאמין)
const UNSUPPORTED = /מרחב פנים|מרווח פנים|מרחב הפנים|מרווח הפנים|איכות בנייה|ו?ה?אמינות|(?:^|[\s,.("])ו?(?:אמין|אמינה|אמינים)(?=[\s,.)"]|$)|interior space|cabin space|roomier inside|reliab|build quality/i;
const GARBLED = /[\u0590-\u05FF][A-Za-z]|[A-Za-z][\u0590-\u05FF]/;
export function unsupportedClaims(text: string): string[] {
  const out: string[] = [];
  const u = text.match(UNSUPPORTED);
  if (u) out.push(u[0]);
  const g = text.match(GARBLED);
  if (g) out.push(g[0]);
  return out;
}

const numbersIn = (s: string) => (s.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map(n => n.replace(/,/g, ''));

/**
 * Numbers in the generated text that are not in the fact block. 1-3 are allowed
 * ("2-3 rows", "three rows"); anything else must be copied from the facts.
 */
export function numbersOutsideFacts(text: string, facts: string): string[] {
  const allowed = new Set([...numbersIn(facts), '1', '2', '3']);
  return [...new Set(numbersIn(text).filter(n => !allowed.has(n)))];
}
