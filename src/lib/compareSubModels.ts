/**
 * Like-for-like compare pages by sub-model (generation + powertrain).
 *
 * Every compare pair is compared by sub-model (subModels below):
 * - versions: the current lineup of the powertrains both cars offer (Sportage vs Corolla
 *   Cross compares hybrids); when they share none, each car's whole current lineup;
 * - recalls: Ministry of Transport notices only, built in the current generation
 *   (data/currentGenerations) and not naming another powertrain for the model ("KONA EV"),
 *   one row per campaign: notices with the same fault description are one campaign.
 *
 * Cars listed in CHECKED were checked by hand: when a page compares that powertrain, the
 * listed importer trunk figure and recall campaigns replace the automatic ones, on every
 * page the car appears on.
 *
 * US (NHTSA) campaigns are left out of every compare page: they cannot be matched to the
 * Israeli powertrains (the Kona Hybrid is not sold in the US, so the US Kona collects
 * petrol-only campaigns). Sources for every hand-checked figure are listed next to it.
 */
import type { Recall } from '@/app/api/recalls/route';
import type { TrimSpecWithYear } from '@/lib/trimSpecsDb';
import { CURRENT_GENERATION_START } from '@/data/currentGenerations';

interface CheckedSide {
  /** Powertrain these figures are for (car_trims.engine_type). */
  engineType: 'hybrid' | 'petrol' | 'diesel' | 'electric' | 'phev';
  /** Importer trunk figure for these versions, litres (seats up). */
  cargoLiters: number;
  /**
   * Recall campaigns of this generation and powertrain. Each inner list is one campaign:
   * every Ministry of Transport record id (IL-<recall_id>) that covers the same issue.
   */
  campaigns: string[][];
}

/**
 * Current-generation trunk figures (seats up, European/importer measure) where the synced
 * figure is wrong, checked Dec 2026. null: only a North American figure to the roof (SAE)
 * or a whole-car total exists, which would beat every European figure, so the comparison
 * shows no trunk winner for that model.
 */
const CARGO: Record<string, number | null> = {
  // auto.co.il 779 L is the US roof figure; Subaru UK: 508 L (6th generation, 2025).
  'subaru/forester': 508,
  // auto.co.il 835 L is to the roof; 647 L seats up (Parkers, Auto Express).
  'land-rover/range-rover-sport': 647,
  // New generation 514 L (priced "(דור חדש)" versions); old-generation rows list 580/733 L.
  'toyota/rav4': 514,
  // US-only measures: Outback (7th gen) 34.6 cu ft, Grand Cherokee 37.7 cu ft,
  // Trailblazer 25.3 cu ft, Equinox 29.9 cu ft, Range Rover 1,050 L to the roof.
  'subaru/outback': null,
  'jeep/grand-cherokee': null,
  'chevrolet/trailblazer': null,
  'chevrolet/equinox': null,
  'land-rover/range-rover': null,
  // Tesla lists every compartment together (frunk + underfloor + to the roof).
  'tesla/model-y': null,
  'tesla/model-3': null,
};

const CHECKED: Record<string, CheckedSide> = {
  // Hyundai Kona Hybrid, 2nd generation (SX2, in Israel from late 2023).
  // Trunk 466 L: Hyundai Israel / Colmobil spec sheet ILIL26KONA (Jan 2026), all versions.
  // Price from ₪176,990 and fuel 21.3 km/l (Premium, Pure, Ultimate) / 20.8 (N-Line):
  // auto.co.il 2026 version pages; the importer sheet lists 4.6-4.8 L/100 km.
  'hyundai/kona': {
    engineType: 'hybrid',
    cargoLiters: 466,
    campaigns: [
      // Instrument cluster restarts (2025 builds; every 2025 Kona in Israel is a hybrid).
      // Same campaign as NHTSA 26V047, which has no hybrid Kona.
      ['IL-16612'],
      // Not counted: IL-15390 battery cable (2024 SX2) and IL-15391 gear engagement
      // (2017-2023 builds): every open vehicle in the Ministry's per-vehicle recall data is
      // a petrol Kona, and the matching US campaign 23V-901 covers petrol cars only.
      // IL-16023 HP-EGR (2024 Kona/Venue/Elantra = NHTSA 24V-308, petrol MPI engines; the
      // only open vehicle is a petrol Venue). IL-16623 Kona Electric, IL-13504 1st gen.
    ],
  },
  // Toyota Corolla Cross Hybrid (one generation, in Israel since 2022, facelift 2025).
  // Trunk 436 L: Toyota Israel spec page (also for the base Active version, which
  // auto.co.il lists at 403 L). Price from ₪179,990 and 5.0 L/100 km (20.0 km/l):
  // Toyota Israel and auto.co.il 2026 version pages.
  'toyota/corolla-cross': {
    engineType: 'hybrid',
    cargoLiters: 436,
    campaigns: [
      // PCS pre-collision system off after start, front camera software (11 notices)
      ['IL-15534', 'IL-15882', 'IL-15883', 'IL-15884', 'IL-15885', 'IL-15886', 'IL-15887', 'IL-15888', 'IL-15889', 'IL-15890', 'IL-15891', 'IL-15892'],
      // Front/rear camera housing may open (4 notices)
      ['IL-15537', 'IL-15904', 'IL-15905', 'IL-15906'],
      // Instrument cluster blank, speedometer software (2 notices)
      ['IL-16197', 'IL-16638'],
      // Front passenger airbag, instrument panel production defect (2022 builds)
      ['IL-15145'],
    ],
  },
};

type Text = { he: string; en: string; ru: string };

export interface SubModelSide {
  /** Powertrain to add after the model name when only some versions are compared. */
  suffix?: { he: string; en: string };
  /** Powertrains compared (car_trims.engine_type); null = every current version. */
  engineTypes: string[] | null;
  /** Powertrains of the versions compared, for the recall filter. */
  powertrains: string[];
  /** Hand-checked trunk figure for every compared version; null = no comparable figure. */
  cargoLiters?: number | null;
  /** First production year of the current generation; unknown = every recall counts. */
  genStart?: number;
  /** Hand-checked campaigns (record ids per campaign); otherwise campaigns are grouped automatically. */
  campaigns?: string[][];
  includeUs: boolean;
}

export interface SubModels { a: SubModelSide; b: SubModelSide; basis: Text }

const PT_LABEL: Record<string, Text> = {
  hybrid: { he: 'היברידית', en: 'Hybrid', ru: 'гибрид' },
  phev: { he: 'פלאג-אין', en: 'Plug-in Hybrid', ru: 'плагин-гибрид' },
  electric: { he: 'חשמלית', en: 'Electric', ru: 'электро' },
  diesel: { he: 'דיזל', en: 'Diesel', ru: 'дизель' },
  petrol: { he: 'בנזין', en: 'Petrol', ru: 'бензин' },
};
const PT_BASIS: Record<string, Text> = {
  hybrid: { he: 'היברידי', en: 'hybrids', ru: 'гибрид' },
  phev: { he: 'פלאג-אין', en: 'plug-in hybrids', ru: 'плагин-гибрид' },
  electric: { he: 'חשמלי', en: 'electric', ru: 'электро' },
  diesel: { he: 'דיזל', en: 'diesel', ru: 'дизель' },
  petrol: { he: 'בנזין', en: 'petrol', ru: 'бензин' },
};

const typesOf = (trims: TrimSpecWithYear[]) => [...new Set(trims.map(t => t.engineType).filter((x): x is NonNullable<typeof x> => !!x && x in PT_LABEL))];

/**
 * The sub-models a compare page compares, from each car's current versions (getTrimSpecs).
 * Side a is make1/model1 as in the URL.
 */
export function subModels(make1: string, model1: string, make2: string, model2: string, trimsA: TrimSpecWithYear[], trimsB: TrimSpecWithYear[]): SubModels {
  const k1 = `${make1}/${model1}`, k2 = `${make2}/${model2}`;
  const typesA = typesOf(trimsA), typesB = typesOf(trimsB);
  const shared = typesA.filter(t => typesB.includes(t));
  const narrow = shared.length > 0 && (shared.length < typesA.length || shared.length < typesB.length);
  // A generation start after the newest version on record means the lineup shown is still
  // the previous generation (e.g. no 2024 Passat rows yet): count every recall then.
  const genFor = (key: string, trims: TrimSpecWithYear[]) => {
    const g = CURRENT_GENERATION_START[key];
    const latest = Math.max(0, ...trims.map(t => t.modelYear ?? 0));
    return g && (!latest || latest >= g) ? g : undefined;
  };
  const side = (key: string, types: string[], trims: TrimSpecWithYear[]): SubModelSide => {
    const pts = narrow ? shared : types;
    const label = pts.length === 1 && (narrow || pts[0] !== 'petrol') ? PT_LABEL[pts[0]] : undefined;
    const checked = CHECKED[key];
    const useChecked = checked && pts.length === 1 && pts[0] === checked.engineType;
    return {
      suffix: label ? { he: label.he, en: label.en } : undefined,
      engineTypes: narrow ? shared : null, powertrains: pts,
      genStart: genFor(key, trims), includeUs: false,
      ...(key in CARGO ? { cargoLiters: CARGO[key] } : {}),
      ...(useChecked ? { cargoLiters: checked.cargoLiters, campaigns: checked.campaigns } : {}),
    };
  };
  const a = side(k1, typesA, trimsA), b = side(k2, typesB, trimsB);
  const parts: Text[] = [];
  if (a.genStart && b.genStart) parts.push({ he: 'דור נוכחי', en: 'current generation', ru: 'текущее поколение' });
  const common = a.powertrains.length === 1 && b.powertrains.length === 1 && a.powertrains[0] === b.powertrains[0] ? a.powertrains[0] : null;
  if (common) parts.push(PT_BASIS[common]);
  parts.push({ he: 'משרד התחבורה', en: 'Israel', ru: 'Израиль' });
  const join = (l: 'he' | 'en' | 'ru') => parts.map(p => p[l]).join(', ');
  return { a, b, basis: { he: join('he'), en: join('en'), ru: join('ru') } };
}

/** The name the AI comparison uses for a side: the model plus the powertrain compared ("Hyundai Kona Hybrid"). */
export function subModelName(side: SubModelSide, base: string, locale: 'he' | 'en'): string {
  return base && side.suffix ? `${base} ${side.suffix[locale]}` : base;
}

/** Versions of the sub-model only (every version when none match), with any checked trunk figure. */
export function subModelTrims(trims: TrimSpecWithYear[], side: SubModelSide): TrimSpecWithYear[] {
  const sub = side.engineTypes ? trims.filter(t => t.engineType && side.engineTypes!.includes(t.engineType)) : trims;
  const out = sub.length ? sub : trims;
  if (side.cargoLiters === undefined) return out;
  return out.map(t => ({ ...t, cargoLiters: side.cargoLiters ?? undefined }));
}

// Hebrew prefixes (ו and one of ה ב ל כ מ ש) so "והמצלמה" and "מצלמה" match; at most one
// letter, so a word like "לכשל" keeps its root.
const stem = (w: string): string => {
  const t = w.replace(/^ו?[הבלכמש]/, '');
  return t.length >= 3 && t !== w ? t : w.replace(/^ו(?=...)/, '');
};

// Wording every notice shares ("a possible problem was found affecting ..."): ignored, so
// two notices match on what failed, not on boilerplate.
const BOILERPLATE = new Set(
  'חשש קיים החשש הוא כי אפשרות אפשרי אפשרית כשל תקלה תקלת ליקוי במקרים מקרים מסוימים מסוים מסוימות תתכן תיתכן ייתכן יתכן זוהתה בעיה משפיעה המשפיעה כלי רכב רכבים הרכב הרכבים חלק עלול עלולה עלולים עשוי עשויים להיתקל לחוות על של את עם או גם מצב בו זה זו לא אשר עקב בשל כתוצאה מכך לגרום גורם הגורם יגרום יגרמו בעת לאחר כאשר במהלך ידי the of a to in is may and or'.split(' ').map(stem),
);

// Content words of a fault description, for telling notices of one campaign apart.
function descWords(s: string): Set<string> {
  return new Set(
    s.replace(/[^\u0590-\u05FFA-Za-z0-9 ]/g, ' ').toLowerCase().split(/\s+/)
      .filter(w => w.length > 1).map(stem).filter(w => !BOILERPLATE.has(w)),
  );
}

/**
 * Same campaign: at least two content words in common, covering most of the shorter
 * description (checked on every current-generation notice of the compare-pair models: the
 * Corolla Cross PCS notices merge; Nissan's "problem affecting the fuel pipe" and "... the
 * battery" do not).
 */
function sameCampaign(a: Set<string>, b: Set<string>): boolean {
  let common = 0;
  for (const w of a) if (b.has(w)) common++;
  return common >= 2 && common / Math.max(1, Math.min(a.size, b.size)) >= 0.6;
}

/** Open cars needed before a notice's vehicle profile is trusted. */
const MIN_PROFILE = 2;

const buildEndYear = (r: Recall): number | null => {
  const e = parseInt((r.buildEnd || '').slice(0, 4));
  return isNaN(e) ? (r.ilRecallYear ?? null) : e;
};

/** One recall row per campaign of the sub-model, in the order the page lists them. */
export function subModelRecalls(recalls: Recall[], side: SubModelSide): Recall[] {
  const pool = recalls.filter(r => r.source === 'il' || side.includeUs);
  if (side.campaigns) {
    const campaignOf = new Map<string, number>();
    side.campaigns.forEach((ids, i) => ids.forEach(id => campaignOf.set(id, i)));
    const seen = new Set<number>();
    return pool.filter(r => {
      const c = campaignOf.get(r.id);
      if (c === undefined || seen.has(c)) return false;
      seen.add(c);
      return true;
    });
  }
  const kept: { r: Recall; words: Set<string>[] }[] = [];
  for (const r of pool) {
    if (side.genStart && r.source === 'il') {
      const end = buildEndYear(r);
      if (end != null && end < side.genStart) continue;
    }
    if (r.powertrains?.length && side.powertrains.length && !r.powertrains.some(p => side.powertrains.includes(p))) continue;
    // The cars of this model still open on the notice: two or more, none of the compared
    // powertrain (Kona battery cable notice: every open car a petrol Kona) or none built in
    // the current generation, and the notice is for other cars.
    const v = r.vehicles;
    if (v && v.n >= MIN_PROFILE) {
      if (side.powertrains.length && !side.powertrains.some(p => v.powertrains[p])) continue;
      if (side.genStart && Object.keys(v.years).every(y => Number(y) < side.genStart!)) continue;
    }
    const w = descWords(r.summary);
    const group = w.size ? kept.find(k => k.words.some(x => sameCampaign(w, x))) : undefined;
    if (group) group.words.push(w);
    else kept.push({ r, words: [w] });
  }
  return kept.map(k => k.r);
}
