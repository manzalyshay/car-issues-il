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
  return lines.join('\n');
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
