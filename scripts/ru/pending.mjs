/**
 * Lists database texts that have no translation yet, by kind, most visible first.
 *
 *   node scripts/ru/pending.mjs                       counts per kind
 *   node scripts/ru/pending.mjs <kind> [limit] [out]  writes the texts to a JSON file and prints
 *                                                     them numbered, ready to translate
 *
 * The translations are written by Claude in the session (one "number|text" line each) and
 * stored with apply.mjs. No translation service or AI API is called, on purpose.
 */
import { writeFileSync } from 'node:fs';
import { query, hash } from './d1.mjs';

const parse = (raw, empty = []) => { try { const v = JSON.parse(raw); return v && Array.isArray(v) === Array.isArray(empty) ? v : empty; } catch { return empty; } };
const HE = /[\u05D0-\u05EA]/, RU = /[\u0400-\u04FF]/;
/** Rows of the busiest models first. */
const BUSY = `LEFT JOIN car_models m ON m.make_slug = t.make_slug AND m.slug = t.model_slug`;
const BY_BUSY = `ORDER BY COALESCE(m.active_vehicles_il, 0) DESC`;

const col = (sql, pick) => async () => (await query(sql)).flatMap(pick);
const expert = (cols, pick, where = `t.year IS NULL AND t.make_slug NOT LIKE 'moto-%'`) =>
  col(`SELECT ${cols} FROM expert_reviews t ${BUSY} WHERE ${where} ${BY_BUSY}`, pick);

export const KINDS = {
  issues: col(`SELECT t.title FROM known_issues t ${BUSY} ${BY_BUSY}, t.rank`, (r) => [r.title]),
  // A few rows have only the English list or chips; those are translated from English.
  proscons: expert('t.pros, t.cons, t.pros_en, t.cons_en', (r) => [[r.pros, r.pros_en], [r.cons, r.cons_en]].flatMap(([he, en]) => (parse(he).length ? parse(he) : parse(en)))),
  chips: expert('t.chips_json, t.chips_json_en', (r) => { const he = Object.values(parse(r.chips_json, {})); return he.length ? he : Object.values(parse(r.chips_json_en, {})); }),
  summaries: expert('t.summary_he s, t.local_summary_he l, t.global_summary_he g', (r) => [r.s, r.l, r.g]),
  safety: expert('t.safety_he s, t.tech_comfort_he t2, t.who_for_he w, t.pros_cons_note n', (r) => [r.s, r.t2, r.w, r.n]),
  repairs: col('SELECT repair_name_he n FROM repair_costs', (r) => [r.n]),
  history: col('SELECT title_en a, details_en b FROM model_history_events', (r) => [r.a, ...parse(r.b)]),
  status: expert(`json_extract(t.model_data_json, '$.status_note') n`, (r) => [r.n]),
  recalls_il: col('SELECT fault_description d FROM recalls_il ORDER BY recall_year DESC', (r) => [r.d]),
  tests: col(`SELECT t.weaknesses w FROM model_synthesis t ${BUSY} ${BY_BUSY}`, (r) => parse(r.w).map((x) => x.text_en)),
  test_scores: col(`SELECT t.generation_en g, t.powertrains_en p, t.caveats_en c, t.tested_variants_en v, t.not_applicable_en n, t.sources s FROM pro_review_scores t ${BUSY} ${BY_BUSY}`,
    (r) => [r.g, ...[r.p, r.c, r.v, r.n].flatMap((x) => parse(x)), ...parse(r.s).map((x) => x.note_en)]),
  moto: expert('t.summary_he s, t.pros, t.cons, t.model_data_json d', (r) => [r.s, ...parse(r.pros), ...parse(r.cons), ...(JSON.parse(r.d || '{}').areas ?? []).map((a) => a.label)], `t.make_slug LIKE 'moto-%'`),
  news: col(`SELECT title_en t, body_en b FROM car_news WHERE hidden IS NULL OR hidden = 0 ORDER BY published_at DESC`, (r) => [r.t, r.b]),
  // No page shows the per-year rows, in any language, so these two can wait.
  year_proscons: expert('t.pros, t.cons', (r) => [...parse(r.pros), ...parse(r.cons)], `t.year IS NOT NULL AND t.make_slug NOT LIKE 'moto-%'`),
  year_summaries: expert('t.local_summary_he l, t.global_summary_he g', (r) => [r.l, r.g], `t.year IS NOT NULL AND t.make_slug NOT LIKE 'moto-%'`),
  // NHTSA component names, whole ("A:B:C") the last part and the first, which pages show.
  components: col('SELECT DISTINCT component_en c FROM recalls_cache', (r) => [r.c, r.c?.split(':').at(-1).trim(), r.c?.split(':')[0].split(',')[0].trim()]),
  // Busiest models in Israel first, then newest (dates are stored as DD/MM/YYYY).
  recalls_us: col(`SELECT c.summary_en b, c.consequence_en c, c.remedy_en d FROM recalls_cache c
    LEFT JOIN (SELECT l.id, MAX(m.active_vehicles_il) n FROM recalls_cache_models l
      JOIN car_makes k ON lower(k.name_en) = l.make JOIN car_models m ON m.make_slug = k.slug AND lower(m.name_en) = l.model
      GROUP BY l.id) x ON x.id = c.id
    ORDER BY COALESCE(x.n, 0) DESC, substr(c.date, 7, 4) || substr(c.date, 4, 2) || substr(c.date, 1, 2) DESC`, (r) => [r.b, r.c, r.d]),
  // Owner reviews are shown in the reader's language, marked as translated.
  reviews: col(`SELECT title, body FROM reviews ORDER BY created_at DESC`, (r) => [r.title, r.body].filter((s) => s && !RU.test(s))),
  reviews_to_he: col(`SELECT title, body FROM reviews ORDER BY created_at DESC`, (r) => (HE.test(`${r.title} ${r.body}`) ? [] : [r.title, r.body])),
  // English is stored on the review itself. A review already in English is written back unchanged.
  reviews_to_en: col(`SELECT title, body, title_en, body_en FROM reviews WHERE body_en IS NULL OR (title_en IS NULL AND title <> '') ORDER BY created_at DESC`,
    (r) => [r.title_en ? '' : r.title, r.body_en ? '' : r.body]),
};
export const langOf = (kind) => ({ reviews_to_he: 'he', reviews_to_en: 'en' }[kind] ?? 'ru');

/** Distinct texts of a kind that have no translation row. */
export async function pending(kind, done) {
  const seen = new Set();
  return (await KINDS[kind]()).filter((s) => {
    if (typeof s !== 'string' || !/\p{L}/u.test(s)) return false;
    const h = hash(s);
    if (seen.has(h) || done.has(`${langOf(kind)}:${h}`)) return false;
    seen.add(h);
    return true;
  });
}

export async function doneSet() {
  const done = new Set();
  for (let after = '';;) {
    const rows = await query(`SELECT lang || ':' || source_hash k FROM text_translations WHERE lang || ':' || source_hash > ? ORDER BY k LIMIT 20000`, [after]);
    for (const r of rows) done.add(r.k);
    if (rows.length < 20000) return done;
    after = rows.at(-1).k;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [kind, limit = '200', out = 'ru-pending.json'] = process.argv.slice(2);
  const done = await doneSet();
  if (!kind) {
    for (const k of Object.keys(KINDS)) {
      const p = await pending(k, done).catch((e) => e);
      console.log(k.padEnd(16), p instanceof Error ? p.message : `${p.length} texts, ${p.reduce((n, s) => n + s.length, 0)} chars`);
    }
  } else {
    const list = (await pending(kind, done)).slice(0, Number(limit));
    writeFileSync(out, JSON.stringify({ lang: langOf(kind), kind, texts: list }));
    list.forEach((s, i) => console.log(`${i}|${s.replace(/\n/g, '\\n')}`));
  }
}
