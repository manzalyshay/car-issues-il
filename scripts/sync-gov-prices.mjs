/**
 * scripts/sync-gov-prices.mjs
 *
 * Sets car_trims.price_ils from the Ministry of Transport's importer price list (data.gov.il
 * "יבואנים ומחירוני רכב חדש", every model year since ~2009, updated daily from what importers
 * report), with price_source = 'gov-importer' + price_checked_at. A trim gets the price of its
 * own model_year, so older years get the list price they had then.
 *
 * The price list has model codes but no trim names, so it is joined to the Ministry's WLTP model
 * list (trim level, engine, power, gearbox, fuel, drive, seats) on (tozeret_cd, degem_cd, year),
 * and each of our trims is matched to WLTP rows by scripts/lib/gov-match.mjs.
 *
 * Only the importer that lists the most versions of a model that year counts (the official one;
 * parallel importers list one or two, often at odd prices). One trim can match several model codes
 * (body/engine variants): it gets the lowest price, the "from" price.
 *
 * Never touched:
 *  - trims priced by auto.co.il or an importer site (price_source 'auto.co.il' / 'importer-site');
 *  - unpriced trims in a model's newest year when auto.co.il priced others in that year: auto.co.il
 *    prices only versions on sale, and the pages hide the unpriced ones as replaced versions.
 * A price below 0.5x or above 2.5x the median of the model-year's matched trims is skipped.
 *
 * Checked against the 760 trims auto.co.il prices (VALIDATE=1): 78% within 2%, 96% within 10%.
 *
 * Usage:
 *   node scripts/sync-gov-prices.mjs                # dry run: report + SQL in .price-sync/
 *   node scripts/sync-gov-prices.mjs --apply        # also runs the SQL on remote D1
 *   node scripts/sync-gov-prices.mjs --cached       # reuse .price-sync/gov-*.json downloads
 *   VALIDATE=1 node scripts/sync-gov-prices.mjs     # compare with auto.co.il prices, write nothing
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAKES, makeMatcher, matchTrim } from './lib/gov-match.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, '.price-sync');
const APPLY = process.argv.includes('--apply');
const CACHED = process.argv.includes('--cached');
const VALIDATE = !!process.env.VALIDATE;
const TODAY = new Date().toISOString().slice(0, 10);
const API = 'https://data.gov.il/api/3/action/datastore_search';
const PRICES = '39f455bf-6db0-4926-859d-017f34eacbcb'; // יבואנים ומחירוני רכב חדש
const WLTP = '142afde2-6228-49f9-8a29-9b6c3a0cbe40';   // תוצרים ודגמים של כלי רכב WLTP
const MIN_YEAR = 2015;
const MIN_PLAUSIBLE = 20000;

async function fetchAll(resource, fields) {
  const out = [];
  for (let offset = 0; ; offset += 10000) {
    const url = `${API}?resource_id=${resource}&limit=10000&offset=${offset}&fields=${fields}`;
    let d;
    for (let attempt = 0; ; attempt++) {
      try { d = (await (await fetch(url)).json()).result; break; }
      catch (e) { if (attempt >= 3) throw e; await new Promise(r => setTimeout(r, 3000)); }
    }
    out.push(...d.records);
    if (offset + 10000 >= d.total) return out;
  }
}
async function load(name, resource, fields) {
  const file = resolve(OUT, `gov-${name}.json`);
  if (CACHED && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const rows = await fetchAll(resource, fields);
  writeFileSync(file, JSON.stringify(rows));
  return rows;
}

function d1(sql) {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'car-issues-db', '--remote', '--json', '--command', sql],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(out.slice(out.indexOf('[')))[0].results;
}
const q = v => v == null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const pkey = r => `${r.tozeret_cd}|${r.degem_cd}|${r.shnat_yitzur}`;
const push = (m, k, v) => (m.get(k) || m.set(k, []).get(k)).push(v);

async function main() {
  mkdirSync(OUT, { recursive: true });
  const [prices, wltp] = await Promise.all([
    load('prices', PRICES, 'shem_yevuan,tozeret_cd,degem_cd,shnat_yitzur,mehir,kinuy_mishari'),
    load('wltp', WLTP, 'tozeret_cd,tozar,degem_cd,shnat_yitzur,nefah_manoa,ramat_gimur,delek_nm,koah_sus,automatic_ind,kinuy_mishari,hanaa_nm,technologiat_hanaa_nm,mispar_moshavim'),
  ]);
  console.log(`${prices.length} price rows, ${wltp.length} WLTP rows`);

  const priceMap = new Map();
  for (const r of prices) if (r.mehir >= MIN_PLAUSIBLE && r.shnat_yitzur >= MIN_YEAR) push(priceMap, pkey(r), r);

  const trims = d1(`SELECT id, make_slug, model_slug, name, model_year, engine_cc, engine_hp, engine_type, transmission, price_ils, price_source FROM car_trims WHERE is_israel = 1 AND model_year >= ${MIN_YEAR}`);
  const modelsOf = new Map();
  for (const t of trims) (modelsOf.get(t.make_slug) || modelsOf.set(t.make_slug, new Set()).get(t.make_slug)).add(t.model_slug);

  // WLTP rows that have a price, by our model + year
  const tozarToMakes = new Map();
  for (const [mk, ts] of Object.entries(MAKES)) for (const t of ts) push(tozarToMakes, t, mk);
  const matchers = new Map([...modelsOf].map(([mk, ms]) => [mk, makeMatcher(mk, [...ms])]));
  const rowsBy = new Map();
  for (const r of wltp) {
    if (!priceMap.has(pkey(r))) continue;
    for (const mk of tozarToMakes.get(r.tozar) || []) {
      const k = matchers.get(mk)?.(r);
      if (k) push(rowsBy, `${k}|${r.shnat_yitzur}`, r);
    }
  }

  // Importer per model-year: most price rows that year; ties go to the model's top importer overall
  const overall = new Map(), importerOf = new Map();
  for (const [kk, rows] of rowsBy) {
    const o = overall.get(kk.split('|')[0]) || overall.set(kk.split('|')[0], new Map()).get(kk.split('|')[0]);
    for (const r of rows) for (const p of priceMap.get(pkey(r))) o.set(p.shem_yevuan, (o.get(p.shem_yevuan) || 0) + 1);
  }
  for (const [kk, rows] of rowsBy) {
    const c = new Map(), o = overall.get(kk.split('|')[0]);
    for (const r of rows) for (const p of priceMap.get(pkey(r))) c.set(p.shem_yevuan, (c.get(p.shem_yevuan) || 0) + 1);
    importerOf.set(kk, [...c].sort((a, b) => b[1] - a[1] || o.get(b[0]) - o.get(a[0]))[0][0]);
  }

  // Newest year per model, and whether auto.co.il priced any trim in it
  const newest = new Map(), autoPricedNewest = new Set();
  for (const t of trims) { const k = `${t.make_slug}/${t.model_slug}`; newest.set(k, Math.max(newest.get(k) || 0, t.model_year)); }
  for (const t of trims) if (t.price_source === 'auto.co.il' && t.model_year === newest.get(`${t.make_slug}/${t.model_slug}`)) autoPricedNewest.add(`${t.make_slug}/${t.model_slug}`);

  const results = [];
  for (const t of trims) {
    const mk = `${t.make_slug}/${t.model_slug}`, kk = `${mk}|${t.model_year}`;
    if (VALIDATE ? t.price_source !== 'auto.co.il' : ['auto.co.il', 'importer-site'].includes(t.price_source)) continue;
    if (!VALIDATE && t.model_year === newest.get(mk) && autoPricedNewest.has(mk)) continue;
    const imp = importerOf.get(kk);
    const cands = (rowsBy.get(kk) || []).filter(r => priceMap.get(pkey(r)).some(p => p.shem_yevuan === imp));
    const picked = cands.length ? matchTrim(t, cands) : null;
    if (!picked) { results.push({ t, kk, price: null }); continue; }
    const ps = picked.flatMap(r => priceMap.get(pkey(r))).filter(p => p.shem_yevuan === imp).map(p => p.mehir);
    results.push({ t, kk, price: Math.min(...ps), max: Math.max(...ps), level: [...new Set(picked.map(r => r.ramat_gimur))].join('/'), kinuy: [...new Set(picked.map(r => r.kinuy_mishari))].join('/'), importer: imp });
  }

  // Outliers against the model-year's matched trims
  const medians = new Map();
  { const by = new Map(); for (const r of results) if (r.price) push(by, r.kk, r.price);
    for (const [k, v] of by) { v.sort((a, b) => a - b); medians.set(k, v[Math.floor(v.length / 2)]); } }
  for (const r of results) if (r.price && (r.price < 0.5 * medians.get(r.kk) || r.price > 2.5 * medians.get(r.kk))) { r.note = `outlier vs median ₪${medians.get(r.kk)}`; r.price = null; }
  // A whole model-year far from the model's other years is an entry error (Levante 2020 at ₪6,100,000)
  const yearMeds = new Map();
  for (const [kk, m] of medians) push(yearMeds, kk.split('|')[0], m);
  const modelMed = k => { const v = [...yearMeds.get(k)].sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
  for (const r of results) {
    if (!r.price) continue;
    const mm = modelMed(r.kk.split('|')[0]), ym = medians.get(r.kk);
    if (ym > 4 * mm || ym < mm / 4) { r.note = `year median ₪${ym} vs model ₪${mm}`; r.price = null; }
  }

  if (VALIDATE) {
    const cmp = results.filter(r => r.price && r.t.price_ils).map(r => r.price / r.t.price_ils - 1);
    const within = th => cmp.filter(d => Math.abs(d) <= th).length;
    console.log({ autoTrims: results.length, matched: cmp.length, within2: within(0.02), within5: within(0.05), within10: within(0.10) });
    return;
  }

  const updates = results.filter(r => r.price && r.price !== r.t.price_ils)
    .map(r => `UPDATE car_trims SET price_ils = ${r.price}, price_source = 'gov-importer', price_checked_at = ${q(TODAY)} WHERE id = ${q(r.t.id)};`);
  const report = results.map(r => ({ model: r.kk, trim: r.t.name, old: r.t.price_ils, price: r.price, max: r.max, level: r.level, kinuy: r.kinuy, importer: r.importer, note: r.note }));
  writeFileSync(resolve(OUT, 'gov-report.json'), JSON.stringify(report, null, 1));
  writeFileSync(resolve(OUT, 'gov-updates.sql'), updates.join('\n') + '\n');

  const newestRows = results.filter(r => r.t.model_year === newest.get(`${r.t.make_slug}/${r.t.model_slug}`));
  const sum = {
    trimsConsidered: results.length, matched: results.filter(r => r.price).length, updates: updates.length,
    outliers: results.filter(r => r.note).length,
    newestYearTrims: newestRows.length, newestYearMatched: newestRows.filter(r => r.price).length,
    modelsNoMinistryRows: [...new Set(results.filter(r => !rowsBy.has(r.kk)).map(r => r.kk.split('|')[0]))].length,
  };
  console.log(sum);
  writeFileSync(resolve(OUT, 'gov-summary.json'), JSON.stringify(sum, null, 1));
  if (APPLY && updates.length) {
    console.log(`Applying ${updates.length} updates to remote D1…`);
    execFileSync('npx', ['wrangler', 'd1', 'execute', 'car-issues-db', '--remote', '--file', resolve(OUT, 'gov-updates.sql')], { cwd: ROOT, stdio: 'inherit' });
  } else if (!APPLY) console.log('Dry run: nothing written. Re-run with --apply to update D1.');
}

main().catch(e => { console.error(e); process.exit(1); });
