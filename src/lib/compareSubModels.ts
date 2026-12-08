/**
 * Like-for-like compare pages by sub-model (generation + powertrain).
 *
 * SAMPLE, one pair only (Kona Hybrid vs Corolla Cross Hybrid), awaiting approval before it
 * is applied to other pages. For a listed pair the compare page uses:
 * - only the versions of the named generation and powertrain;
 * - trunk figures checked against the importer spec sheet (auto.co.il version tables still
 *   carry the previous-generation Kona trunk, 407 L, where Hyundai Israel lists 466 L);
 * - recalls of that generation and powertrain only, counted per campaign: the Ministry of
 *   Transport files one issue as several notices (Corolla Cross PCS camera: 11 notices, one
 *   campaign). Only the first notice of each campaign is kept, so the list shows one row per
 *   campaign and every count on the page is a campaign count.
 * - Israeli campaigns only when one of the powertrains is not sold in the US (Kona Hybrid):
 *   otherwise the car sold in the US collects US-only campaigns the other cannot have.
 *
 * Sources for every figure are listed next to it.
 */
import type { Recall } from '@/app/api/recalls/route';
import type { TrimSpecWithYear } from '@/lib/trimSpecsDb';

interface SubModelSide {
  /** Name of the sub-model, used in the AI comparison text. */
  name: { he: string; en: string };
  /** Powertrain of the versions compared (car_trims.engine_type). */
  engineType: 'hybrid' | 'petrol' | 'diesel' | 'electric' | 'phev';
  /** Importer trunk figure for these versions, litres (seats up). */
  cargoLiters: number;
  /**
   * Recall campaigns of this generation and powertrain. Each inner list is one campaign:
   * every record id (IL-<recall_id> or NHTSA campaign number) that covers the same issue.
   */
  campaigns: string[][];
  /** Count US (NHTSA) campaigns too. False when either powertrain is not sold in the US. */
  includeUs: boolean;
}

const SUB_MODELS: Record<string, { a: SubModelSide; b: SubModelSide; basis: { he: string; en: string; ru: string } }> = {
  // Canonical pair key: alphabetical "make/model__make/model", as the compare URL.
  'hyundai/kona__toyota/corolla-cross': {
    basis: { he: 'דור נוכחי, היברידי, משרד התחבורה', en: 'current generation hybrids, Israel', ru: 'текущее поколение, гибрид, Израиль' },
    // Hyundai Kona Hybrid, 2nd generation (SX2, in Israel from late 2023).
    // Trunk 466 L: Hyundai Israel / Colmobil spec sheet ILIL26KONA (Jan 2026), all versions.
    // Price from ₪176,990 and fuel 21.3 km/l (Premium, Pure, Ultimate) / 20.8 (N-Line):
    // auto.co.il 2026 version pages; the importer sheet lists 4.6-4.8 L/100 km.
    a: {
      name: { he: 'יונדאי קונה היברידית', en: 'Hyundai Kona Hybrid' },
      engineType: 'hybrid',
      cargoLiters: 466,
      includeUs: false, // the Kona Hybrid is not sold in the US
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
    b: {
      name: { he: 'טויוטה קורולה קרוס היברידית', en: 'Toyota Corolla Cross Hybrid' },
      engineType: 'hybrid',
      cargoLiters: 436,
      includeUs: false,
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
  },
};

export type SubModelPair = (typeof SUB_MODELS)[string];

/** The sub-model definition for a compare pair (either slug order), or null. */
export function subModelPair(make1: string, model1: string, make2: string, model2: string): { pair: SubModelPair; swapped: boolean } | null {
  const k1 = `${make1}/${model1}`, k2 = `${make2}/${model2}`;
  const [c1, c2] = [k1, k2].sort();
  const pair = SUB_MODELS[`${c1}__${c2}`];
  return pair ? { pair, swapped: k1 !== c1 } : null;
}

/** Versions of the sub-model only, with the checked trunk figure. */
export function subModelTrims(trims: TrimSpecWithYear[], side: SubModelSide): TrimSpecWithYear[] {
  const sub = trims.filter(t => t.engineType === side.engineType);
  return (sub.length ? sub : trims).map(t => ({ ...t, cargoLiters: side.cargoLiters }));
}

/** One recall row per campaign of the sub-model, in the order the page lists them. */
export function subModelRecalls(recalls: Recall[], side: SubModelSide): Recall[] {
  const campaignOf = new Map<string, number>();
  side.campaigns.forEach((ids, i) => ids.forEach(id => campaignOf.set(id, i)));
  const seen = new Set<number>();
  return recalls.filter(r => {
    if (r.source !== 'il' && !side.includeUs) return false;
    const c = campaignOf.get(r.id);
    if (c === undefined || seen.has(c)) return false;
    seen.add(c);
    return true;
  });
}
