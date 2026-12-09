/**
 * scripts/check-compare-data.mjs
 *
 * Cross-checks the figures compare pages lead with against the Ministry of Transport:
 *  - "from" price: the lowest current-version price on the site vs the lowest price in the
 *    importer price list (data.gov.il) for the model's newest model year;
 *  - fuel: the best km/l on the site vs the best WLTP figure in the Ministry's model list,
 *    from CO2 (petrol 23.2 g CO2 per 0.01 L, diesel 26.4; plug-ins and EVs skipped).
 * Prints models where they differ by more than 15%. Read-only.
 *
 * Site fuel_consumption is L/100 km; both sides are compared as km/l.
 *
 * Usage: node scripts/check-compare-data.mjs [--json out.json]
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODEL_MAP, recordMatchesModel } from './lib/gov-model-map.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://data.gov.il/api/3/action/datastore_search';
const PRICES = '39f455bf-6db0-4926-859d-017f34eacbcb';
const WLTP = '142afde2-6228-49f9-8a29-9b6c3a0cbe40';
const Y = new Date().getFullYear();
const YEARS = [Y - 1, Y, Y + 1];
const TOL = 0.15;

async function fetchAll(resource, year) {
  const out = [];
  for (let offset = 0; ; offset += 5000) {
    const url = `${API}?resource_id=${resource}&limit=5000&offset=${offset}&filters=${encodeURIComponent(JSON.stringify({ shnat_yitzur: year }))}`;
    let d;
    for (let attempt = 0; ; attempt++) {
      try { d = (await (await fetch(url)).json()).result; break; }
      catch (e) { if (attempt >= 2) throw e; await new Promise(r => setTimeout(r, 2000)); }
    }
    out.push(...d.records);
    if (offset + 5000 >= d.total) return out;
  }
}
function d1(sql) {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'car-issues-db', '--remote', '--json', '--command', sql],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(out.slice(out.indexOf('[')))[0].results;
}
const key = r => `${r.tozeret_cd}|${r.degem_cd}|${r.shnat_yitzur}`;
const kmpl = r => {
  if (!r.CO2_WLTP || r.CO2_WLTP < 80) return null; // plug-ins / EVs
  const f = r.delek_nm === 'דיזל' ? 26.4 : r.delek_nm?.includes('בנזין') ? 23.2 : null;
  return f ? 100 / (r.CO2_WLTP / f) : null;
};

const prices = new Map(), wltp = [];
for (const y of YEARS) {
  const [p, w] = await Promise.all([fetchAll(PRICES, y), fetchAll(WLTP, y)]);
  for (const r of p) if (r.mehir >= 20000) (prices.get(key(r)) || prices.set(key(r), []).get(key(r))).push(r.mehir);
  wltp.push(...w);
}
const site = d1(`WITH l AS (SELECT make_slug m, model_slug s, max(model_year) y FROM car_trims WHERE is_israel=1 GROUP BY 1,2)
  SELECT t.make_slug||'/'||t.model_slug k, min(CASE WHEN t.price_source IS NOT NULL THEN t.price_ils END) price,
         100.0 / min(CASE WHEN t.fuel_consumption > 2 THEN t.fuel_consumption END) fuel FROM car_trims t JOIN l ON l.m=t.make_slug AND l.s=t.model_slug AND l.y=t.model_year
  WHERE t.is_israel=1 GROUP BY 1`);
const bySite = new Map(site.map(r => [r.k, r]));

const out = [];
for (const e of MODEL_MAP) {
  const k = `${e.make}/${e.model}`, s = bySite.get(k);
  if (!s) continue;
  const rows = wltp.filter(r => recordMatchesModel(r, e));
  const priced = rows.filter(r => prices.has(key(r)));
  const year = priced.length ? Math.max(...priced.map(r => r.shnat_yitzur)) : null;
  // Lowest price per model code; codes under 0.7x the median are list entry errors
  // (Land Cruiser at ₪40,000).
  const mins = year ? priced.filter(r => r.shnat_yitzur === year).map(r => Math.min(...prices.get(key(r)))).sort((a, b) => a - b) : [];
  const med = mins[Math.floor(mins.length / 2)];
  const gov = mins.find(m => m >= 0.7 * med) ?? null;
  const newest = rows.length ? Math.max(...rows.map(r => r.shnat_yitzur)) : null;
  const fuels = rows.filter(r => r.shnat_yitzur === newest).map(kmpl).filter(Boolean);
  const govFuel = fuels.length ? Math.max(...fuels) : null;
  const off = (a, b) => a && b ? Math.abs(a - b) / Math.max(a, b) > TOL : false;
  const flags = [];
  if (off(s.price, gov)) flags.push(`price site ₪${s.price} vs importer list ₪${gov} (${year})`);
  if (off(s.fuel, govFuel)) flags.push(`fuel site ${s.fuel.toFixed(1)} km/l vs WLTP ${govFuel.toFixed(1)} km/l (${newest})`);
  out.push({ k, sitePrice: s.price, gov, year, siteFuel: s.fuel, govFuel: govFuel && +govFuel.toFixed(1), flags });
}
for (const r of out.filter(r => r.flags.length)) console.log(r.k.padEnd(28), r.flags.join(' | '));
console.log(`${out.length} models checked, ${out.filter(r => r.flags.length).length} flagged`);
const j = process.argv.indexOf('--json');
if (j > 0) writeFileSync(process.argv[j + 1], JSON.stringify(out, null, 1));
