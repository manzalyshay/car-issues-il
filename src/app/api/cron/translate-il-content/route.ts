/**
 * GET /api/cron/translate-il-content
 * Fills the English columns for Israeli content the English site shows only once
 * translated: recalls_il.fault_description_en (shared by every notice with the same
 * Hebrew text) and expert_reviews.chips_json_en. Small batches per run, hourly via
 * worker-entry.js. Protected by CRON_SECRET.
 */
import { NextRequest, NextResponse } from 'next/server';
import { dbAll, dbRun } from '@/lib/db';
import { runWorkersAI } from '@/lib/workersAi';

export const dynamic = 'force-dynamic';

const RECALL_BATCH = 25;
const CHIPS_BATCH = 10;
const CHIP_KEYS = ['who_for_chip', 'safety_chip', 'main_strength_chip', 'main_weakness_chip'] as const;

/** Translate a list of Hebrew strings in one call; null when the answer isn't a same-length array. */
async function translateList(items: string[], hint: string): Promise<string[] | null> {
  const prompt = `Translate each Hebrew ${hint} to clear, natural English. Keep references to Israel, Israeli bodies and model names as they are. Return ONLY a JSON array of strings in the same order, nothing else.\n\n${JSON.stringify(items)}`;
  const raw = await runWorkersAI([{ role: 'user', content: prompt }], { max_tokens: 4000, temperature: 0.1 });
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim());
    if (!Array.isArray(parsed) || parsed.length !== items.length) return null;
    const out = parsed.map((x) => (typeof x === 'string' ? x.trim() : ''));
    // A translation that still contains Hebrew (or is empty) is not stored.
    return out.map((s) => (s && !/[֐-׿]/.test(s) ? s : ''));
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Recalls: one translation per distinct Hebrew description.
  const descs = await dbAll<{ d: string }>(
    `SELECT DISTINCT fault_description AS d FROM recalls_il
     WHERE fault_description IS NOT NULL AND fault_description != '' AND fault_description_en IS NULL
     LIMIT ${RECALL_BATCH}`,
  );
  let recalls = 0;
  if (descs.length) {
    const en = await translateList(descs.map((r) => r.d), 'vehicle recall notice description');
    if (en) {
      for (let i = 0; i < descs.length; i++) {
        if (!en[i]) continue;
        await dbRun(`UPDATE recalls_il SET fault_description_en = ? WHERE fault_description = ? AND fault_description_en IS NULL`, en[i], descs[i].d);
        recalls++;
      }
    }
  }

  // Review chips: four short labels per model.
  const rows = await dbAll<{ id: string; chips_json: string }>(
    `SELECT id, chips_json FROM expert_reviews
     WHERE chips_json IS NOT NULL AND chips_json != '' AND chips_json_en IS NULL LIMIT ${CHIPS_BATCH}`,
  );
  let chips = 0;
  const parsedRows = rows.flatMap((r) => {
    try {
      const c = JSON.parse(r.chips_json) as Record<string, string | null>;
      return [{ id: r.id, c }];
    } catch { return []; }
  });
  const flat = parsedRows.flatMap(({ c }) => CHIP_KEYS.map((k) => c[k] ?? ''));
  if (flat.some(Boolean)) {
    const en = await translateList(flat, 'short car-review label');
    if (en) {
      for (let i = 0; i < parsedRows.length; i++) {
        const out: Record<string, string | null> = {};
        let ok = true;
        CHIP_KEYS.forEach((k, j) => {
          const src = parsedRows[i].c[k];
          const t = en[i * CHIP_KEYS.length + j];
          if (src && !t) ok = false;
          out[k] = src ? t : null;
        });
        if (!ok) continue;
        await dbRun(`UPDATE expert_reviews SET chips_json_en = ? WHERE id = ?`, JSON.stringify(out), parsedRows[i].id);
        chips++;
      }
    }
  }

  const [left] = await dbAll<{ recalls: number; chips: number }>(
    `SELECT (SELECT COUNT(DISTINCT fault_description) FROM recalls_il WHERE fault_description IS NOT NULL AND fault_description != '' AND fault_description_en IS NULL) AS recalls,
            (SELECT COUNT(*) FROM expert_reviews WHERE chips_json IS NOT NULL AND chips_json != '' AND chips_json_en IS NULL) AS chips`,
  );
  return NextResponse.json({ ok: true, translated: { recalls, chips }, remaining: left });
}
