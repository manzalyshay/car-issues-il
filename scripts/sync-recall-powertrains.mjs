#!/usr/bin/env node
/**
 * scripts/sync-recall-powertrains.mjs
 *
 * Which powertrains and build years each Israeli recall notice actually reaches, per site
 * model, from the cars still waiting for the repair. A notice often lists only the model
 * ("KONA") although it concerns one powertrain (a petrol-engine part): compare pages
 * (src/lib/compareSubModels.ts) drop it from a hybrid comparison when every car of that
 * model on the notice is petrol.
 *
 * Data (data.gov.il, Ministry of Transport):
 *   open recalls per vehicle  36bf1404-0be4-49d2-82dc-2f1ead4a8b93 (MISPAR_RECHEV, RECALL_ID)
 *   private vehicle registry  053cea08-09bc-40ec-8f7a-156f0677aff3 (tozeret_cd, degem_cd, shnat_yitzur, kinuy_mishari)
 *   vehicle model catalogue   142afde2-6228-49f9-8a29-9b6c3a0cbe40 (technologiat_hanaa_nm, delek_nm per model code and year)
 * Up to SAMPLE plates per notice are looked up. A notice whose cars were all repaired has
 * no open vehicles and gets no profile (compare pages then keep it).
 *
 * Writes D1 table recall_il_profile (replaced on every run):
 *   id (recalls_il.id), make_slug, model_slug, vehicles, powertrains JSON {engine_type: n}, years JSON {year: n}
 *
 * Run: node --experimental-strip-types scripts/sync-recall-powertrains.mjs   (needs wrangler auth for remote D1)
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAKE_ALIASES, degemMatches, degemSegmentMatches, normalizeForMatch } from '../src/lib/israeliRecallMatch.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, '.recall-sync');
const API = 'https://data.gov.il/api/3/action/datastore_search';
const OPEN = '36bf1404-0be4-49d2-82dc-2f1ead4a8b93';
const REGISTRY = '053cea08-09bc-40ec-8f7a-156f0677aff3';
const CATALOG = '142afde2-6228-49f9-8a29-9b6c3a0cbe40';
const SAMPLE = 150;
const FROM_YEAR = '2014'; // notices whose production ended before this are not profiled

function d1(sql) {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'car-issues-db', '--remote', '--json', '--command', sql],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  return JSON.parse(out.slice(out.indexOf('[')))[0].results;
}

async function search(body) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()).result.records;
    } catch (e) {
      if (i >= 4) throw e;
      await new Promise(r => setTimeout(r, 2000 * (i + 1)));
    }
  }
}

async function all(resource, fields) {
  const rows = [];
  for (let offset = 0; ; offset += 32000) {
    const page = await search({ resource_id: resource, fields, limit: 32000, offset });
    rows.push(...page);
    if (page.length < 32000) return rows;
  }
}

async function pool(items, n, fn) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

/** car_trims.engine_type for a catalogue row. */
function powertrain(c) {
  const tech = c.technologiat_hanaa_nm || '';
  if (/חשמלי/.test(tech) || c.delek_nm === 'חשמל') return 'electric';
  if (/PLUG/i.test(tech) || c.delek_nm === 'חשמל/בנזין') return 'phev';
  if (/היברידי/.test(tech)) return 'hybrid';
  if (c.delek_nm === 'דיזל') return 'diesel';
  return 'petrol';
}

const q = v => v == null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;

async function main() {
  mkdirSync(OUT, { recursive: true });
  const recalls = d1(`SELECT id, recall_id, make, degem FROM recalls_il WHERE recall_id IS NOT NULL AND (build_end IS NULL OR build_end >= '${FROM_YEAR}')`);
  const models = d1('SELECT m.make_slug, m.slug, mk.name_en AS make_en, m.name_en AS model_en FROM car_models m JOIN car_makes mk ON mk.slug = m.make_slug')
    .map(m => {
      const makeKey = normalizeForMatch(m.make_en);
      return { ...m, makeKeys: MAKE_ALIASES[makeKey] ?? [makeKey], modelKey: normalizeForMatch(m.model_en) };
    })
    .filter(m => m.makeKeys[0] && m.modelKey);

  // Site models each notice names, as getIsraeliRecalls matches them.
  const candidates = new Map();
  for (const r of recalls) {
    const ms = models.filter(m => m.makeKeys.includes(r.make) && degemMatches(r.degem, m.modelKey, m.makeKeys));
    if (ms.length) candidates.set(r.recall_id, { recall: r, models: ms });
  }
  console.log(`${recalls.length} notices, ${candidates.size} matched to site models`);

  const open = await all(OPEN, ['MISPAR_RECHEV', 'RECALL_ID']);
  const plates = new Map();
  for (const o of open) {
    if (!candidates.has(o.RECALL_ID)) continue;
    const list = plates.get(o.RECALL_ID) ?? [];
    if (list.length < SAMPLE) list.push(o.MISPAR_RECHEV);
    plates.set(o.RECALL_ID, list);
  }
  const allPlates = [...new Set([...plates.values()].flat())];
  console.log(`${open.length} open vehicle rows; ${plates.size} notices with open vehicles; ${allPlates.length} plates to look up`);

  const batches = [];
  for (let i = 0; i < allPlates.length; i += 150) batches.push(allPlates.slice(i, i + 150));
  const reg = new Map();
  let done = 0;
  await pool(batches, 6, async b => {
    const rows = await search({ resource_id: REGISTRY, filters: { mispar_rechev: b }, limit: 1000,
      fields: ['mispar_rechev', 'tozeret_cd', 'degem_cd', 'shnat_yitzur', 'kinuy_mishari', 'degem_nm'] });
    rows.forEach(r => reg.set(r.mispar_rechev, r));
    if (++done % 50 === 0) process.stdout.write(`\rregistry ${done}/${batches.length}`);
  });
  console.log(`\nregistry: ${reg.size} of ${allPlates.length} plates found`);

  const catalog = new Map();
  for (const c of await all(CATALOG, ['tozeret_cd', 'degem_cd', 'shnat_yitzur', 'delek_nm', 'technologiat_hanaa_nm'])) {
    catalog.set(`${c.tozeret_cd}/${c.degem_cd}/${c.shnat_yitzur}`, c);
  }

  const profiles = new Map(); // `${id}|${make}/${model}` -> profile
  let unmatched = 0;
  for (const [recallId, list] of plates) {
    const { recall, models: ms } = candidates.get(recallId);
    for (const p of list) {
      const v = reg.get(p);
      if (!v) continue;
      const c = catalog.get(`${v.tozeret_cd}/${v.degem_cd}/${v.shnat_yitzur}`);
      if (!c) { unmatched++; continue; }
      const m = ms.find(x => degemSegmentMatches(v.kinuy_mishari || '', x.modelKey, x.makeKeys));
      if (!m) continue;
      const key = `${recall.id}|${m.make_slug}/${m.slug}`;
      const prof = profiles.get(key) ?? { id: recall.id, make_slug: m.make_slug, model_slug: m.slug, vehicles: 0, powertrains: {}, years: {} };
      prof.vehicles++;
      const pt = powertrain(c);
      prof.powertrains[pt] = (prof.powertrains[pt] ?? 0) + 1;
      prof.years[v.shnat_yitzur] = (prof.years[v.shnat_yitzur] ?? 0) + 1;
      profiles.set(key, prof);
    }
  }
  console.log(`${profiles.size} notice/model profiles (${unmatched} vehicles without a catalogue entry)`);

  const today = new Date().toISOString().slice(0, 10);
  const sql = [
    'DROP TABLE IF EXISTS recall_il_profile;',
    `CREATE TABLE recall_il_profile (id TEXT NOT NULL, make_slug TEXT NOT NULL, model_slug TEXT NOT NULL, vehicles INTEGER NOT NULL,
      powertrains TEXT NOT NULL, years TEXT NOT NULL, synced_at TEXT, PRIMARY KEY (id, make_slug, model_slug));`,
    ...[...profiles.values()].map(p => `INSERT INTO recall_il_profile VALUES (${q(p.id)}, ${q(p.make_slug)}, ${q(p.model_slug)}, ${p.vehicles}, ${q(JSON.stringify(p.powertrains))}, ${q(JSON.stringify(p.years))}, ${q(today)});`),
  ];
  writeFileSync(resolve(OUT, 'profile.sql'), sql.join('\n'));
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'car-issues-db', '--remote', '--yes', '--file', resolve(OUT, 'profile.sql')], { cwd: ROOT, stdio: 'inherit' });
}

main().catch(e => { console.error(e); process.exit(1); });
