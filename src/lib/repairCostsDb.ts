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

export async function getModelRepairCosts(makeSlug: string, modelSlug: string): Promise<ModelRepairCost[]> {
  try {
    return await dbAll<ModelRepairCost>(
      `SELECT repair_key, repair_name_he, cost_ils, workshop_type, notes, year
       FROM user_repair_costs WHERE make_slug = ? AND model_slug = ? ORDER BY repair_key`,
      makeSlug, modelSlug,
    );
  } catch {
    return [];
  }
}
