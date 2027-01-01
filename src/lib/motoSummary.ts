import { cache } from 'react';
import { dbFirst } from '@/lib/db';
import { motoKey } from '@/lib/motoKeys';

export interface MotoSummaryRow { summary_he: string; pros: string; cons: string; sources_list: string | null; model_data_json: string | null }

/** The owners' and road-test summary of a bike (expert_reviews under 'moto-<make>'), or null. Read once per request. */
export const getMotoSummary = cache(async (makeSlug: string, modelSlug: string): Promise<MotoSummaryRow | null> => {
  const row = await dbFirst<MotoSummaryRow>(
    'SELECT summary_he, pros, cons, sources_list, model_data_json FROM expert_reviews WHERE make_slug = ? AND model_slug = ? AND year IS NULL LIMIT 1',
    motoKey(makeSlug), modelSlug,
  ).catch(() => null);
  return row?.summary_he ? row : null;
});

/** How many owners' reviews the summary is based on. */
export function summaryOwnerCount(row: MotoSummaryRow): number {
  try { return (JSON.parse(row.model_data_json ?? '{}') as { ownerCount?: number }).ownerCount ?? 0; } catch { return 0; }
}
