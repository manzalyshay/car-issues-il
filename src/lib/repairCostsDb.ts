import { dbAll } from '@/lib/db';
import { getRuMap } from '@/lib/textTranslations';

const CATEGORY_TIER: Record<string, string> = {
  suv: 'suv', crossover: 'suv', pickup: 'suv',
  sedan: 'family', hatchback: 'family', wagon: 'family', minivan: 'family',
  sports: 'family', electric: 'family', luxury: 'luxury',
};

export interface RepairCost {
  repair_key: string;
  repair_name_he: string;
  repair_name_en?: string | null;
  cost_min_ils: number;
  cost_max_ils: number;
  category: string;
  applies_to: string;
  notes?: string;
}

export async function getRepairCosts(category: string): Promise<RepairCost[]> {
  const tier = CATEGORY_TIER[category] ?? 'family';
  try {
    const rows = await dbAll<RepairCost>(
      `SELECT repair_key, repair_name_he, repair_name_en, cost_min_ils, cost_max_ils, category, applies_to, notes
       FROM repair_costs
       WHERE applies_to IN ('all', ?) AND cost_min_ils IS NOT NULL AND cost_max_ils IS NOT NULL
       ORDER BY category, repair_key`,
      tier,
    );
    const ru = await getRuMap(() => rows.map((r) => r.repair_name_he));
    return ru ? rows.filter((r) => ru.has(r.repair_name_he)).map((r) => ({ ...r, repair_name_en: ru.get(r.repair_name_he)! })) : rows;
  } catch {
    return [];
  }
}

export interface ModelRepairCost {
  repair_key: string;
  repair_name_he: string;
  cost_ils: number;
  workshop_type: string | null;
  notes: string | null;
  year: number | null;
}

/** Owner-reported costs for one model, keeping only reports inside the market range for that repair
 *  (same rule as /repairs): a ₪150 gearbox repair is a typo or a part-only price, not a repair cost. */
export async function getModelRepairCosts(makeSlug: string, modelSlug: string): Promise<ModelRepairCost[]> {
  try {
    const [rows, ranges] = await Promise.all([
      dbAll<ModelRepairCost>(
        `SELECT repair_key, repair_name_he, cost_ils, workshop_type, notes, year
         FROM user_repair_costs WHERE make_slug = ? AND model_slug = ? ORDER BY repair_key`,
        makeSlug, modelSlug,
      ),
      dbAll<{ repair_key: string; min_ils: number; max_ils: number }>(
        'SELECT repair_key, MIN(cost_min_ils) AS min_ils, MAX(cost_max_ils) AS max_ils FROM repair_costs WHERE cost_min_ils IS NOT NULL AND cost_max_ils IS NOT NULL GROUP BY repair_key',
      ),
    ]);
    const range = new Map(ranges.map((r) => [r.repair_key, r]));
    return rows.filter((r) => {
      const rg = range.get(r.repair_key);
      return !!rg && Number.isFinite(r.cost_ils) && r.cost_ils >= rg.min_ils && r.cost_ils <= rg.max_ils;
    });
  } catch {
    return [];
  }
}
