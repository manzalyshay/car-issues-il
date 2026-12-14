/**
 * scripts/import-price-estimates.mjs
 *
 * Writes D1 `import_price_estimates`: for models with no Israeli list price, a retail price
 * found abroad, which src/lib/importEstimate.ts turns into a personal-import estimate
 * (shown with "*" and a tooltip).
 *
 * Only prices from a named source for a car on sale new in 2026. Models with none
 * (no longer sold new, or no reliable source found) are left out and show no estimate.
 * Exchange rates: Bank of Israel representative rates of 2026-12-09.
 *
 * Usage: node scripts/import-price-estimates.mjs            # prints the SQL
 *        node scripts/import-price-estimates.mjs --apply    # writes remote D1
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CHECKED = '2026-12-09';
const FX = { EUR: 3.5733, USD: 3.287, CHF: 3.8449 };
const DE = { he: 'גרמניה', en: 'Germany', currency: 'EUR', vat: 0.19, europe: 1 };
const CH = { he: 'שווייץ', en: 'Switzerland', currency: 'CHF', vat: 0.081, europe: 1 };
const US = { he: 'ארה"ב', en: 'the US', currency: 'USD', vat: 0, europe: 0 };
// Independent importers in Europe quoting a price before VAT
const EU_NET = { he: 'אירופה (יבואן עצמאי, לפני מע"מ)', en: 'Europe (independent importer, before VAT)', currency: 'EUR', vat: 0, europe: 1 };

// customs: 0 when built in the EU, US, UK, Turkey, Mexico or Korea (free-trade agreements), 0.07 otherwise
// Only for models with no Israeli list price at all (checked against the Ministry of Transport
// importer list, CarZone and Yad2 on 2026-12-09). Models sold in Israel get price_from_ils instead.
const ROWS = [
  ['mazda/cx30', DE, 29990, '2.5 e-Skyactiv-G 140 Prime-Line', 'petrol', 0.07, 'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/mazda/cx-30/dm/'],
  ['hyundai/i30', DE, 28700, null, 'petrol', 0, 'https://de.driveduel.de/compare/hyundai/i30/vs/mazda/2'],
  ['toyota/prius', CH, 45290, '2.0 Plug-in 223 PS', 'phev', 0.07, 'https://de.toyota.ch/content/dam/toyota/nmsc/switzerland/pdf_preislisten/PL_Prius_de_01_01_26.pdf'],
  ['subaru/impreza', DE, 35400, null, 'hybrid', 0.07, 'https://de.driveduel.de/compare/subaru/impreza/vs/toyota/prius'],
  ['volkswagen/polo', DE, 20135, null, 'petrol', 0, 'https://www.volkswagen.de/de/konfigurator.html'],
  ['volkswagen/passat', DE, 42540, null, 'petrol', 0, 'https://www.volkswagen.de/de/konfigurator.html'],
  ['ford/kuga', DE, 37950, '1.5 EcoBoost Style', 'petrol', 0, 'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/ford/kuga/iii-facelift/'],
  ['ford/puma', DE, 36900, 'Puma Gen-E', 'electric', 0, 'https://www.ford.de/content/dam/guxeu/de/documents/brochures/cars/puma-gen-e/PL_Ford_Puma_Gen-E_2026.pdf'],
  ['citroen/c5x', DE, 32490, null, 'hybrid', 0.07, 'https://de.motor1.com/news/686905/citroen-senkt-preise-deutschland-deutlich/'],
  ['mercedes/glb', DE, 50400, null, 'petrol', 0, 'https://de.driveduel.de/compare/audi/a7/vs/mercedes-benz/glb'],
  ['nissan/leaf', DE, 35950, 'Engage', 'electric', 0.07, 'https://www.electrive.net/2026/02/19/nissan-leaf-ab-35-950-euro-bestellbar/'],
  ['cupra/born', DE, 41550, 'e-Boost', 'electric', 0, 'https://www.allianz.de/auto/kfz-versicherung/elektroauto-versicherung/elektroauto-vergleich/'],
  ['chevrolet/equinox', US, 29995, 'incl. destination', 'petrol', 0, 'https://cars.com/articles/how-much-is-the-2026-chevrolet-equinox-509224'],
  ['jetour/t2', EU_NET, 41092, 'T2 i-DM', 'phev', 0.07, 'https://auto-china.com/en/guide/jetour'],
  // Second pass
  ['peugeot/308', DE, 34310, 'Hybrid 145', 'hybrid', 0, 'https://www.europe-mobile.de/blog-reimport-ratgeber/peugeot-308-2026-facelift-sw-preise-motoren-kofferraum'],
  ['mitsubishi/l200', DE, 39990, '2.4 DI-D Diamant', 'diesel', 0.07, 'https://www.meinauto.de/news/2026/09/mitsubishi-l200-kehrt-nach-deutschland-zurueck-neuer-pick-up-startet-bei-39-990-euro'],
  ['mercedes/b-class', DE, 37580, 'B 180', 'petrol', 0, 'https://autotijd.be/de/preise/mercedes/b-klasse/deutschland'],
  ['polestar/polestar-3', DE, 78590, null, 'electric', 0.07, 'https://www.autohled.cz/de/magazin/cinska-auta-v-nemecku-kompletni-prehled-znacek-modelu-a-cen-2026/13976'],
];

const q = (v) => v == null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const sql = [
  `CREATE TABLE IF NOT EXISTS import_price_estimates (
    make_slug TEXT NOT NULL, model_slug TEXT NOT NULL, version TEXT,
    market_he TEXT NOT NULL, market_en TEXT NOT NULL, currency TEXT NOT NULL,
    foreign_price REAL NOT NULL, foreign_vat REAL NOT NULL, fx REAL NOT NULL, from_europe INTEGER NOT NULL,
    powertrain TEXT NOT NULL, customs REAL NOT NULL, source_url TEXT, checked_at TEXT,
    PRIMARY KEY (make_slug, model_slug));`,
  'DELETE FROM import_price_estimates;',
  ...ROWS.map(([key, m, price, version, pt, customs, url]) => {
    const [make, model] = key.split('/');
    return `INSERT INTO import_price_estimates VALUES (${[make, model, version, m.he, m.en, m.currency, price, m.vat, FX[m.currency], m.europe, pt, customs, url, CHECKED].map(q).join(', ')});`;
  }),
].join('\n');

if (!process.argv.includes('--apply')) { console.log(sql); process.exit(0); }
const file = join(mkdtempSync(join(tmpdir(), 'ipe-')), 'ipe.sql');
writeFileSync(file, sql);
execFileSync('npx', ['wrangler', 'd1', 'execute', 'car-issues-db', '--remote', '--yes', '--file', file], { cwd: ROOT, stdio: 'inherit' });
console.log(`Wrote ${ROWS.length} estimates.`);
