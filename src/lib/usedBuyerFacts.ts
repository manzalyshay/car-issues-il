/**
 * Facts for the "buying used" summary of models no longer sold in Israel, and for the
 * "years and faults" part of trim pages. Pure functions over stored rows (car_trims,
 * known_issues): nothing here is estimated, and a fact with no stored value is left out.
 */
import type { YearSpan } from './issueYears';

// No runtime imports, so tests/usedBuyerFacts.test.mjs can load this file directly: callers pass
// engine and gearbox already normalized with engineKey() / transmissionKey() from trimLabels.
export type EngineKey = 'petrol' | 'diesel' | 'hybrid' | 'phev' | 'electric';
export type GearboxKey = 'automatic' | 'manual' | 'cvt' | 'dct';

export interface TrimRow {
  modelYear: number | null;
  engine: EngineKey | null;
  engineCc?: number | null;
  engineHp?: number | null;
  gearbox: GearboxKey | null;
  /** Litres per 100 km, as stored in car_trims.fuel_consumption. */
  fuelConsumption?: number | null;
  priceIls?: number | null;
}

export interface VersionGroup {
  engine: EngineKey | null;
  /** Displacement in litres, one decimal (1798 cc -> 1.8). */
  liters: number;
  hp: number;
  gearbox: GearboxKey | null;
  years: number[];
  /** Declared combined consumption in km per litre, when every dated row of the group agrees within 0.5. */
  kmPerLiter: number | null;
}

/**
 * The engine and gearbox versions sold in Israel, with the model years of each. Only rows
 * with a model year, displacement and power count: older imports often have rows without
 * them (and odd gearbox text), which would read as extra versions that were never sold.
 */
export function versionGroups(trims: TrimRow[]): VersionGroup[] {
  const groups = new Map<string, VersionGroup & { fuel: number[] }>();
  for (const t of trims) {
    if (t.modelYear == null || !t.engineCc || !t.engineHp) continue;
    const liters = Math.round(t.engineCc / 100) / 10;
    const { engine, gearbox } = t;
    const key = `${engine}|${liters}|${t.engineHp}|${gearbox}`;
    let g = groups.get(key);
    if (!g) {
      g = { engine, liters, hp: t.engineHp, gearbox, years: [], kmPerLiter: null, fuel: [] };
      groups.set(key, g);
    }
    if (!g.years.includes(t.modelYear)) g.years.push(t.modelYear);
    // Petrol / hybrid / diesel consumption is stored as L/100 km; plausible values only.
    if (engine !== 'electric' && t.fuelConsumption && t.fuelConsumption >= 2 && t.fuelConsumption <= 20) g.fuel.push(t.fuelConsumption);
  }
  return [...groups.values()]
    .map(({ fuel, ...g }) => {
      const spread = fuel.length ? Math.max(...fuel) - Math.min(...fuel) : Infinity;
      const avg = fuel.length ? fuel.reduce((s, f) => s + f, 0) / fuel.length : 0;
      return {
        ...g,
        years: g.years.sort((a, b) => a - b),
        kmPerLiter: spread <= 0.5 ? Math.round((100 / avg) * 10) / 10 : null,
      };
    })
    .sort((a, b) => a.years[0] - b.years[0] || a.liters - b.liters || a.hp - b.hp);
}

/** "2013–2018", "2013, 2016–2018" or "2019" (sorted, consecutive years joined). */
export function yearsLabel(years: number[]): string {
  const ys = [...new Set(years)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < ys.length; i++) {
    let j = i;
    while (j + 1 < ys.length && ys[j + 1] === ys[j] + 1) j++;
    parts.push(j > i ? `${ys[i]}–${ys[j]}` : `${ys[i]}`);
    i = j;
  }
  return parts.join(', ');
}

const FUEL_WORDS: Record<string, RegExp> = {
  petrol: /\bPetrol\b/i,
  diesel: /\bDiesel\b/i,
  hybrid: /\bHybrid\b/i,
};

/**
 * Whether a dated fault title fits a trim: it must cover at least half of the trim's model
 * years (so a fault of the previous generation that only overlaps the first year is left out),
 * and must not name a different fuel or engine size than the trim's. Belt-CVT faults are left
 * out for full hybrids, whose "CVT" is a planetary power-split gear with no belt.
 */
export function faultFitsTrim(
  title: string,
  years: YearSpan[] | null,
  trim: { years: number[]; engine: EngineKey | null; engineCc?: number | null },
): boolean {
  if (!years || !trim.years.length) return false;
  // Same test as appliesToYear() in issueYears.ts.
  const applies = (y: number) => years.some((s) => (s.from == null || y >= s.from) && (s.to == null || y <= s.to));
  const covered = trim.years.filter(applies).length;
  if (covered === 0 || covered < Math.ceil(trim.years.length / 2)) return false;
  const { engine } = trim;
  if (engine) {
    const names = Object.entries(FUEL_WORDS).filter(([, re]) => re.test(title)).map(([k]) => k);
    // A plug-in hybrid is still a hybrid for "Hybrid" faults.
    const own = engine === 'phev' ? ['hybrid', 'petrol'] : [engine];
    if (names.length && !names.some((n) => own.includes(n))) return false;
    if ((engine === 'hybrid' || engine === 'phev') && /^\s*(?:e-?)?CVT\b/i.test(title) && !/\bHybrid\b/i.test(title)) return false;
  }
  const size = title.match(/^\s*(\d\.\d{1,2})\b/);
  if (size && trim.engineCc) {
    if (Math.abs(Number(size[1]) * 1000 - trim.engineCc) > 120) return false;
  }
  return true;
}
