import { dbAll } from './db';

export interface UserRepairReport {
  id?: string;
  make_slug: string;
  model_slug: string;
  year?: number | null;
  mileage?: number | null;
  repair_key: string;
  repair_name_he: string;
  cost_ils: number;
  workshop_type?: string | null;
  notes?: string | null;
  created_at: string;
}

/** Publicly display only distinct reports within the site's published price ranges. */
export async function getValidatedRepairReports(limit = 100): Promise<UserRepairReport[]> {
  const [reports, ranges] = await Promise.all([
    dbAll<UserRepairReport>(
      'SELECT id, make_slug, model_slug, year, mileage, repair_key, repair_name_he, cost_ils, workshop_type, notes, created_at FROM user_repair_costs ORDER BY created_at DESC LIMIT 1000',
    ),
    dbAll<{ repair_key: string; min_ils: number; max_ils: number }>(
      'SELECT repair_key, MIN(cost_min_ils) AS min_ils, MAX(cost_max_ils) AS max_ils FROM repair_costs WHERE cost_min_ils IS NOT NULL AND cost_max_ils IS NOT NULL GROUP BY repair_key',
    ),
  ]);
  const rangeByKey = new Map(ranges.map(r => [r.repair_key, r]));
  const seen = new Set<string>();
  const valid: UserRepairReport[] = [];
  for (const row of reports) {
    const range = rangeByKey.get(row.repair_key);
    if (!range || !Number.isFinite(row.cost_ils) || row.cost_ils < range.min_ils || row.cost_ils > range.max_ils) continue;
    const key = `${row.make_slug}/${row.model_slug}/${row.repair_key}/${row.cost_ils}`;
    if (seen.has(key)) continue;
    seen.add(key);
    valid.push(row);
    if (valid.length >= limit) break;
  }
  return valid;
}

export interface GroupedRepairReport {
  make_slug: string;
  model_slug: string;
  repair_key: string;
  repair_name_he: string;
  count: number;
  min_ils: number;
  max_ils: number;
  /** Set when every report in the group names the same workshop type */
  workshop_type: string | null;
  latest_at: string;
}

/** One row per model + repair, newest first, with the report count and the price range. */
export function groupRepairReports(reports: UserRepairReport[], limit = 100): GroupedRepairReport[] {
  const groups = new Map<string, GroupedRepairReport>();
  for (const r of reports) {
    const key = `${r.make_slug}/${r.model_slug}/${r.repair_key}`;
    const g = groups.get(key);
    if (!g) {
      groups.set(key, {
        make_slug: r.make_slug, model_slug: r.model_slug, repair_key: r.repair_key, repair_name_he: r.repair_name_he,
        count: 1, min_ils: r.cost_ils, max_ils: r.cost_ils, workshop_type: r.workshop_type ?? null, latest_at: r.created_at,
      });
      continue;
    }
    g.count++;
    g.min_ils = Math.min(g.min_ils, r.cost_ils);
    g.max_ils = Math.max(g.max_ils, r.cost_ils);
    if (g.workshop_type !== (r.workshop_type ?? null)) g.workshop_type = null;
    if (r.created_at > g.latest_at) g.latest_at = r.created_at;
  }
  return [...groups.values()].sort((a, b) => b.latest_at.localeCompare(a.latest_at)).slice(0, limit);
}
