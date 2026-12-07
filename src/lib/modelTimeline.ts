/**
 * Model history timeline: generations (pro_review_scores) and engine changes
 * (car_trims, year by year). Built only from data the site already has.
 *
 * The trim history is noisy (a few hp up or down between years, an engine that
 * shows up for one year only), so:
 *  - engines are grouped by type + displacement, and horsepower within 6% of
 *    each other counts as the same engine;
 *  - an engine seen in a single year that is not the newest year is ignored.
 */
import { dbAll } from './db';

export interface TimelineEngine {
  type: string;
  liters: number | null;
  hpMin: number | null;
  hpMax: number | null;
}

export interface TimelineYear {
  year: number;
  /** First year of the trim data: `engines` lists what was on sale, not what changed. */
  isFirst: boolean;
  /** A generation that starts this year. */
  generation?: string;
  engines: TimelineEngine[];
  added: TimelineEngine[];
  dropped: TimelineEngine[];
}

export interface TimelineGeneration {
  name: string;
  from: number;
  to: number | null;
}

export interface ModelTimeline {
  firstYear: number;
  lastYear: number;
  generations: TimelineGeneration[];
  /** Years with something to show, oldest first. */
  years: TimelineYear[];
}

export interface TimelineTrimRow {
  model_year: number;
  engine_type: string | null;
  engine_cc: number | null;
  engine_hp: number | null;
}

const HP_TOLERANCE = 1.06;

interface EngineCluster extends TimelineEngine {
  years: Set<number>;
  /** Horsepower values seen per year, so a run of years gets its own range. */
  hpByYear: Map<number, number[]>;
}

function addYear(c: EngineCluster, year: number, hp: number | null) {
  c.years.add(year);
  if (hp == null) return;
  if (!c.hpByYear.has(year)) c.hpByYear.set(year, []);
  c.hpByYear.get(year)!.push(hp);
}

function clusterEngines(rows: TimelineTrimRow[]): EngineCluster[] {
  const groups = new Map<string, { hp: number | null; year: number }[]>();
  for (const r of rows) {
    if (!r.engine_type) continue;
    const liters = r.engine_cc ? Math.round(r.engine_cc / 100) / 10 : null;
    const key = `${r.engine_type}|${liters ?? ''}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push({ hp: r.engine_hp && r.engine_hp > 0 ? r.engine_hp : null, year: r.model_year });
  }
  const clusters: EngineCluster[] = [];
  for (const [key, items] of groups) {
    const [type, litersStr] = key.split('|');
    const liters = litersStr ? Number(litersStr) : null;
    // No horsepower: the whole type + displacement group is one engine.
    const noHp = items.filter(i => i.hp == null);
    const withHp = items.filter(i => i.hp != null).sort((a, b) => a.hp! - b.hp!);
    let cur: EngineCluster | null = null;
    for (const i of withHp) {
      if (cur && i.hp! <= cur.hpMax! * HP_TOLERANCE) {
        cur.hpMax = i.hp!;
      } else {
        cur = { type, liters, hpMin: i.hp!, hpMax: i.hp!, years: new Set(), hpByYear: new Map() };
        clusters.push(cur);
      }
      addYear(cur, i.year, i.hp);
    }
    if (noHp.length) {
      // Attach to the only hp cluster when there is one, else stand alone.
      const sameGroup = clusters.filter(c => c.type === type && c.liters === liters);
      if (sameGroup.length === 1) noHp.forEach(i => addYear(sameGroup[0], i.year, null));
      else clusters.push({ type, liters, hpMin: null, hpMax: null, years: new Set(noHp.map(i => i.year)), hpByYear: new Map() });
    }
  }
  return clusters;
}

/** "2013-2021", "2022-", "2019–present" → { from, to }. */
function parseYears(raw: string | null): { from: number; to: number | null } | null {
  const m = raw?.match(/((?:19|20)\d{2})(?:\s*[-–]\s*((?:19|20)\d{2}))?/);
  if (!m) return null;
  return { from: Number(m[1]), to: m[2] ? Number(m[2]) : null };
}

const strip = ({ type, liters, hpMin, hpMax }: EngineCluster): TimelineEngine => ({ type, liters, hpMin, hpMax });
const byPower = (a: TimelineEngine, b: TimelineEngine) => (a.hpMax ?? 0) - (b.hpMax ?? 0);

export function buildModelTimeline(
  rows: TimelineTrimRow[],
  generationSets: { name: string | null; years: string | null }[],
): ModelTimeline | null {
  const dataYears = [...new Set(rows.map(r => r.model_year))].sort((a, b) => a - b);
  if (dataYears.length < 2) return null;
  const firstYear = dataYears[0];
  const lastYear = dataYears[dataYears.length - 1];

  // Split each engine into runs of years on sale. One data year missing inside a run
  // is a gap in the data, not a change; a longer absence means it left and came back
  // (or a different engine of the same size and power).
  const idx = new Map(dataYears.map((y, i) => [y, i]));
  const engines: EngineCluster[] = [];
  for (const e of clusterEngines(rows)) {
    const ys = [...e.years].sort((a, b) => a - b);
    let run: number[] = [];
    const flush = () => {
      if (run.length >= 2 || run[0] === lastYear || run[0] === firstYear) {
        const hps = run.flatMap(y => e.hpByYear.get(y) ?? []);
        engines.push({
          ...e,
          years: new Set(run),
          hpMin: hps.length ? Math.min(...hps) : null,
          hpMax: hps.length ? Math.max(...hps) : null,
        });
      }
      run = [];
    };
    for (const y of ys) {
      if (run.length && idx.get(y)! - idx.get(run[run.length - 1])! > 2) flush();
      run.push(y);
    }
    if (run.length) flush();
  }

  const generations: TimelineGeneration[] = [];
  for (const g of generationSets) {
    const span = parseYears(g.years);
    if (!g.name || !span || generations.some(x => x.from === span.from)) continue;
    if (span.from > lastYear || (span.to != null && span.to < firstYear)) continue;
    generations.push({ name: g.name, ...span });
  }
  generations.sort((a, b) => a.from - b.from);

  const byYear = new Map<number, TimelineYear>();
  const at = (year: number) => {
    if (!byYear.has(year)) byYear.set(year, { year, isFirst: year === firstYear, engines: [], added: [], dropped: [] });
    return byYear.get(year)!;
  };

  for (const e of engines) {
    const ys = [...e.years].sort((a, b) => a - b);
    const first = ys[0];
    const last = ys[ys.length - 1];
    if (first === firstYear) at(firstYear).engines.push(strip(e));
    else at(first).added.push(strip(e));
    if (last < lastYear && ys.length >= 2) {
      const next = dataYears.find(y => y > last);
      if (next != null) at(next).dropped.push(strip(e));
    }
  }
  for (const g of generations) {
    if (g.from >= firstYear) at(g.from).generation = g.name;
  }

  const years = [...byYear.values()]
    .filter(y => y.isFirst || y.generation || y.added.length || y.dropped.length)
    .sort((a, b) => a.year - b.year);
  for (const y of years) {
    y.engines.sort(byPower);
    y.added.sort(byPower);
    y.dropped.sort(byPower);
  }
  // Only the first year means nothing changed that the data can show.
  if (years.length < 2) return null;
  return { firstYear, lastYear, generations, years };
}

export async function getModelTimeline(
  makeSlug: string,
  modelSlug: string,
  generationSets: { name: string | null; years: string | null }[],
): Promise<ModelTimeline | null> {
  const rows = await dbAll<TimelineTrimRow>(
    `SELECT DISTINCT model_year, engine_type, engine_cc, engine_hp FROM car_trims
     WHERE make_slug = ? AND model_slug = ? AND is_israel = 1 AND model_year IS NOT NULL`,
    makeSlug, modelSlug,
  ).catch(() => []);
  return buildModelTimeline(rows, generationSets);
}
