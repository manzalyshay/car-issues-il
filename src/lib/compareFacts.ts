/**
 * Facts for a model-vs-model compare page, shared by the page body (ComparePageView) and
 * its search snippet (generateMetadata), so Google shows the same numbers the page does.
 * Only real data: a fact is dropped when either side is missing or the two are nearly equal.
 */
import type { TrimSpecWithYear } from '@/lib/trimSpecsDb';
import { normEngine } from '@/lib/specSummary';

export type Consumption = { kind: 'fuel' | 'electric'; score: number; min: number; max: number };

/**
 * Model-level consumption, matching the model page: PHEV electric-range WLTP figures are
 * excluded from km/L. Fuel: km/L (higher is better). Electric: kWh/100km (lower is better).
 */
export function consumptionOf(trims: TrimSpecWithYear[]): Consumption | null {
  const electric = trims.filter(t => normEngine(t.engineType) === 'electric' && typeof t.fuelConsumption === 'number' && t.fuelConsumption > 0 && t.fuelConsumption <= 50);
  const combustion = trims.filter(t => {
    const engine = normEngine(t.engineType);
    return (engine === 'petrol' || engine === 'hybrid' || engine === 'diesel') && typeof t.fuelConsumption === 'number' && t.fuelConsumption >= 3 && t.fuelConsumption <= 20;
  });
  if (combustion.length) {
    const values = combustion.map(t => 100 / t.fuelConsumption!);
    return { kind: 'fuel', score: values.reduce((s, v) => s + v, 0) / values.length, min: Math.min(...values), max: Math.max(...values) };
  }
  if (electric.length) {
    const values = electric.map(t => t.fuelConsumption!);
    return { kind: 'electric', score: values.reduce((s, v) => s + v, 0) / values.length, min: Math.min(...values), max: Math.max(...values) };
  }
  return null;
}

const positiveMin = (trims: TrimSpecWithYear[], key: 'priceIls') => {
  const v = trims.map(t => t[key]).filter((x): x is number => typeof x === 'number' && x > 0);
  return v.length ? Math.min(...v) : null;
};
const positiveMax = (trims: TrimSpecWithYear[], key: 'cargoLiters' | 'engineHp') => {
  const v = trims.map(t => t[key]).filter((x): x is number => typeof x === 'number' && x > 0);
  return v.length ? Math.max(...v) : null;
};

/**
 * Trunk figures that can be compared like for like. A 7-seater's listed trunk is usually the
 * space behind the third row (e.g. Outlander 137 L) while a 5-seat version of another model
 * lists the full boot (e.g. X-Trail e-Power 575 L), so the largest figure of each model is not
 * comparable. Compare the versions with a seat count both models offer (the smallest such
 * count); with no shared seat count there is no like-for-like figure.
 */
export interface ComparableCargo {
  a: number | null;
  b: number | null;
  /** Seat count of the versions compared; null when seat counts are unknown. */
  seats: number | null;
  /** 6+ seats and both figures under 300 L: measured with every seat in use (third row up). */
  allSeatsUp: boolean;
  comparable: boolean;
}

export function comparableCargo(a: TrimSpecWithYear[], b: TrimSpecWithYear[]): ComparableCargo {
  const bySeats = (trims: TrimSpecWithYear[]) => {
    const m = new Map<number, number>();
    for (const t of trims) {
      if (typeof t.cargoLiters !== 'number' || t.cargoLiters <= 0 || typeof t.seatCount !== 'number' || t.seatCount <= 0) continue;
      m.set(t.seatCount, Math.max(m.get(t.seatCount) ?? 0, t.cargoLiters));
    }
    return m;
  };
  const ma = bySeats(a), mb = bySeats(b);
  const common = [...ma.keys()].filter((s) => mb.has(s)).sort((x, y) => x - y);
  if (common.length) {
    const seats = common[0];
    const va = ma.get(seats)!, vb = mb.get(seats)!;
    // 6+ seats: under 300 L is measured behind the third row; 300 L and more is often
    // measured with the third row folded (Santa Fe 628 L, XC90 640 L). One of each = the
    // figures may be measured differently, so no winner.
    const sameBasis = seats < 6 || (va < 300) === (vb < 300);
    return { a: va, b: vb, seats, allSeatsUp: seats >= 6 && Math.max(va, vb) < 300, comparable: sameBasis };
  }
  const maxA = positiveMax(a, 'cargoLiters'), maxB = positiveMax(b, 'cargoLiters');
  // Both seat counts known but different (a 5-seater vs a 7-seater): show each, crown neither
  const comparable = !(ma.size && mb.size);
  return { a: maxA, b: maxB, seats: null, allSeatsUp: false, comparable };
}

/** Short note on which versions a cargo comparison uses, e.g. "7 seats, all in use". */
export function cargoBasisNote(c: ComparableCargo, lang: 'he' | 'en' | 'ru'): string | null {
  if (!c.comparable && c.seats != null) return { he: 'נמדד בתצורות שונות, אין השוואה ישירה', en: 'Measured in different configurations; not directly comparable', ru: 'Измерено в разных конфигурациях, прямое сравнение невозможно' }[lang];
  if (!c.comparable) return { he: 'מספר מושבים שונה, אין השוואה ישירה', en: 'Different seat counts; not directly comparable', ru: 'Разное число мест, прямое сравнение невозможно' }[lang];
  if (c.seats == null) return null;
  if (c.allSeatsUp) return { he: `${c.seats} מושבים, כולם בשימוש`, en: `${c.seats} seats, all in use`, ru: `${c.seats} мест, все заняты` }[lang];
  return { he: `גרסאות ${c.seats} מושבים`, en: `${c.seats}-seat versions`, ru: `версии на ${c.seats} мест` }[lang];
}

/** Relative difference below this counts as "about the same". */
const NEAR = 0.02;
const differ = (a: number, b: number, threshold = NEAR) => Math.abs(a - b) / Math.max(a, b) >= threshold;

/** Owner ratings are only quoted from this many reviews per model; fewer looks unreliable. */
export const MIN_REVIEWS_TO_QUOTE = 5;

/** The fields of the curated model data (lib/expertReviews) that hold its Israeli list price. */
export type CuratedPrice = { on_sale_il?: boolean; price_from_ils?: number; price_year?: number } | null | undefined;

/**
 * The model's lowest Israeli list price and its year. Trims without an imported price fall back
 * to the curated price (the model page's "החל מ-" line), so a car sold here never shows a
 * personal-import estimate. On a whole-model compare a newer curated price wins (i20: the official
 * list stops at 2024, a parallel importer lists it for 2026). A sub-model compare keeps its own
 * trims' price, since the curated price is for the whole model.
 */
export function listPriceOf(trims: TrimSpecWithYear[], d: CuratedPrice, isSub: boolean): { price: number | null; year: number | null } {
  const priced = trims.filter((t) => (t.priceIls ?? 0) > 0);
  const cheapest = priced.length ? priced.reduce((a, b) => ((b.priceIls ?? 0) < (a.priceIls ?? 0) ? b : a)) : null;
  const cp = typeof d?.price_from_ils === 'number' && d.price_from_ils > 0 ? d.price_from_ils : null;
  const cy = d?.price_year ?? null;
  if (cp != null && (!cheapest || (!isSub && cy != null && cheapest.modelYear != null && cy > cheapest.modelYear))) return { price: cp, year: cy };
  return { price: cheapest?.priceIls ?? null, year: cheapest?.modelYear ?? null };
}

/**
 * The price a search snippet may call a starting price, or null. Only a car still sold here,
 * priced for this year or last: a discontinued model's last list price is not "from ₪X" today.
 */
export function startingPriceOf(trims: TrimSpecWithYear[], d: CuratedPrice, isSub: boolean, thisYear = new Date().getFullYear()): number | null {
  if (d?.on_sale_il === false) return null;
  const { price, year } = listPriceOf(trims, d, isSub);
  return price != null && year != null && year >= thisYear - 1 ? price : null;
}

export interface SideData {
  name: string;
  trims: TrimSpecWithYear[];
  /** Recall count, Israeli + US (lib/recallsForPage). */
  recalls: number;
  /** How many of them are US (NHTSA) recalls. */
  usRecalls?: number;
  reviewCount: number;
  reviewAvg: number | null;
  /** Current Israeli starting price (startingPriceOf), quoted in the Hebrew snippet when both sides have one. */
  startingPrice?: number | null;
}

/** Which side wins each use case, with the numbers behind it. Missing = no real difference or no data. */
export interface UseCaseWinners {
  budget?: { win: 'a' | 'b'; cheap: number; dear: number };
  economy?: { win: 'a' | 'b'; kind: Consumption['kind']; best: number };
  space?: { win: 'a' | 'b'; big: number; small: number; basis: ComparableCargo };
  power?: { win: 'a' | 'b'; hp: number; otherHp: number };
  recalls?: { win: 'a' | 'b'; few: number; many: number };
  owners?: { win: 'a' | 'b'; avg: number; count: number };
}

export function useCaseWinners(a: SideData, b: SideData): UseCaseWinners {
  const out: UseCaseWinners = {};
  const pa = positiveMin(a.trims, 'priceIls'), pb = positiveMin(b.trims, 'priceIls');
  if (pa && pb && differ(pa, pb)) out.budget = pa < pb ? { win: 'a', cheap: pa, dear: pb } : { win: 'b', cheap: pb, dear: pa };

  const ca = consumptionOf(a.trims), cb = consumptionOf(b.trims);
  if (ca && cb && ca.kind === cb.kind && differ(ca.score, cb.score)) {
    const aWins = ca.kind === 'electric' ? ca.score < cb.score : ca.score > cb.score;
    const w = aWins ? ca : cb;
    out.economy = { win: aWins ? 'a' : 'b', kind: w.kind, best: w.kind === 'electric' ? w.min : w.max };
  }

  const cargo = comparableCargo(a.trims, b.trims);
  const sa = cargo.a, sb = cargo.b;
  if (cargo.comparable && sa && sb && differ(sa, sb, 0.05)) out.space = sa > sb ? { win: 'a', big: sa, small: sb, basis: cargo } : { win: 'b', big: sb, small: sa, basis: cargo };

  const ha = positiveMax(a.trims, 'engineHp'), hb = positiveMax(b.trims, 'engineHp');
  if (ha && hb && differ(ha, hb, 0.08)) out.power = ha > hb ? { win: 'a', hp: ha, otherHp: hb } : { win: 'b', hp: hb, otherHp: ha };

  // Both sides need records and a clear gap. A model not sold in the US has no NHTSA records,
  // so its total is only compared with another model that also has none.
  const sameSources = ((a.usRecalls ?? 0) > 0) === ((b.usRecalls ?? 0) > 0);
  if (sameSources && a.recalls > 0 && b.recalls > 0 && Math.max(a.recalls, b.recalls) >= 1.5 * Math.min(a.recalls, b.recalls) && Math.abs(a.recalls - b.recalls) >= 2) {
    out.recalls = a.recalls < b.recalls ? { win: 'a', few: a.recalls, many: b.recalls } : { win: 'b', few: b.recalls, many: a.recalls };
  }

  if (a.reviewCount >= MIN_REVIEWS_TO_QUOTE && b.reviewCount >= MIN_REVIEWS_TO_QUOTE && a.reviewAvg !== null && b.reviewAvg !== null && Math.abs(a.reviewAvg - b.reviewAvg) >= 0.3) {
    out.owners = a.reviewAvg > b.reviewAvg ? { win: 'a', avg: a.reviewAvg, count: a.reviewCount } : { win: 'b', avg: b.reviewAvg, count: b.reviewCount };
  }
  return out;
}

const ils = (v: number) => `₪${Math.round(v).toLocaleString('en-US')}`;

/**
 * Search snippet: lead with the concrete differences (price, fuel, recalls) instead of star
 * ratings from one or two reviews. Stars appear only with MIN_REVIEWS_TO_QUOTE reviews a side.
 */
export function compareSnippet(a: SideData, b: SideData, isEn: boolean): string {
  const w = useCaseWinners(a, b);
  const nm = (side: 'a' | 'b') => (side === 'a' ? a.name : b.name);
  // Each fact: who wins, the full clause (with the name) and the clause when the same car
  // already won the previous fact ("...and is also more fuel efficient").
  type F = { win: 'a' | 'b'; full: string; also: string };
  const facts: F[] = [];
  // Israeli list prices in shekels, in every language.
  // With both starting prices in the lead, the difference between them adds nothing.
  const showPrices = !!a.startingPrice && !!b.startingPrice;
  if (w.budget && !showPrices) {
    const d = ils(w.budget.dear - w.budget.cheap);
    facts.push(isEn
      ? { win: w.budget.win, full: `the ${nm(w.budget.win)} is ${d} cheaper`, also: `is ${d} cheaper` }
      : { win: w.budget.win, full: `${nm(w.budget.win)} זול ב-${d}`, also: `גם זול ב-${d}` });
  }
  if (w.economy) {
    const v = w.economy.best.toFixed(1);
    const n = nm(w.economy.win);
    facts.push(w.economy.kind === 'electric'
      ? (isEn ? { win: w.economy.win, full: `the ${n} uses less energy (from ${v} kWh/100km)`, also: `uses less energy (from ${v} kWh/100km)` }
        : { win: w.economy.win, full: `${n} צורך פחות חשמל (מ-${v} קוט"ש/100 ק"מ)`, also: `גם צורך פחות חשמל (מ-${v} קוט"ש/100 ק"מ)` })
      : (isEn ? { win: w.economy.win, full: `the ${n} is more fuel efficient (up to ${v} km/L)`, also: `more fuel efficient (up to ${v} km/L)` }
        : { win: w.economy.win, full: `${n} חסכוני יותר (עד ${v} ק"מ/ל)`, also: `גם חסכוני יותר (עד ${v} ק"מ/ל)` }));
  }
  if (facts.length < 2 && w.recalls) facts.push(isEn
    ? { win: w.recalls.win, full: `the ${nm(w.recalls.win)} has fewer recalls (${w.recalls.few} vs ${w.recalls.many})`, also: `has fewer recalls (${w.recalls.few} vs ${w.recalls.many})` }
    : { win: w.recalls.win, full: `ל${nm(w.recalls.win)} פחות ריקולים (${w.recalls.few} מול ${w.recalls.many})`, also: `גם עם פחות ריקולים (${w.recalls.few} מול ${w.recalls.many})` });
  if (facts.length < 2 && w.space) {
    const basis = cargoBasisNote(w.space.basis, isEn ? 'en' : 'he');
    const v = isEn ? `${Math.round(w.space.big)} L${basis ? `, ${basis}` : ''}` : `${Math.round(w.space.big)} ליטר${basis ? `, ${basis}` : ''}`;
    facts.push(isEn
      ? { win: w.space.win, full: `the ${nm(w.space.win)} has the bigger trunk (${v})`, also: `has the bigger trunk (${v})` }
      : { win: w.space.win, full: `ל${nm(w.space.win)} תא מטען גדול יותר (${v})`, also: `גם בעל תא מטען גדול יותר (${v})` });
  }
  if (facts.length < 2 && w.owners) facts.push(isEn
    ? { win: w.owners.win, full: `owners rate the ${nm(w.owners.win)} higher (${w.owners.avg.toFixed(1)}★, ${w.owners.count} reviews)`, also: `is rated higher by owners (${w.owners.avg.toFixed(1)}★)` }
    : { win: w.owners.win, full: `בעלי ${nm(w.owners.win)} מדרגים אותו גבוה יותר (${w.owners.avg.toFixed(1)}★, ${w.owners.count} ביקורות)`, also: `גם מדורג גבוה יותר בידי בעליו (${w.owners.avg.toFixed(1)}★)` });

  // Kept short: Google cuts descriptions around 150-160 characters.
  const lead = showPrices
    ? (isEn ? `${a.name} (from ${ils(a.startingPrice!)}) or ${b.name} (from ${ils(b.startingPrice!)}) in Israel?`
      : `${a.name} (החל מ-${ils(a.startingPrice!)}) או ${b.name} (החל מ-${ils(b.startingPrice!)})?`)
    : (isEn ? `${a.name} or ${b.name}?` : `${a.name} או ${b.name}?`);
  const tail = isEn ? (showPrices ? 'Fuel, recalls and common problems compared.' : 'Price, fuel, recalls and common problems compared.') : (showPrices ? 'השוואת דלק, ריקולים ובעיות נפוצות.' : 'השוואת מחיר, דלק, ריקולים ובעיות נפוצות.');
  if (facts.length === 0) return `${lead} ${tail}`;
  const [f1, f2] = facts;
  let body = f1.full;
  // English with both prices in the lead has room for one more fact only
  if (f2 && !(isEn && showPrices)) {
    if (f2.win === f1.win) body += isEn ? ` and ${f2.also}` : ` ו${f2.also}`;
    else body += isEn ? `, while ${f2.full}` : `, ו${f2.full}`;
  }
  const main = `${lead} ${body.charAt(0).toUpperCase()}${body.slice(1)}.`;
  // The prices make the lead longer; the closing line is the part to lose
  if (showPrices && main.length + 1 + tail.length > 160) return main;
  return `${main} ${tail}`;
}
