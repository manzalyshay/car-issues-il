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
const ROWS = [
  ['mazda/cx30', DE, 29990, '2.5 e-Skyactiv-G 140 Prime-Line', 'petrol', 0.07, 'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/mazda/cx-30/dm/'],
  ['hyundai/i30', DE, 28700, null, 'petrol', 0, 'https://de.driveduel.de/compare/hyundai/i30/vs/mazda/2'],
  ['toyota/prius', CH, 45290, '2.0 Plug-in 223 PS', 'phev', 0.07, 'https://de.toyota.ch/content/dam/toyota/nmsc/switzerland/pdf_preislisten/PL_Prius_de_01_01_26.pdf'],
  ['subaru/xv', DE, 34900, 'Crosstrek', 'hybrid', 0.07, 'https://de.driveduel.de/compare/subaru/crosstrek/vs/toyota/prius'],
  ['subaru/impreza', DE, 35400, null, 'hybrid', 0.07, 'https://de.driveduel.de/compare/subaru/impreza/vs/toyota/prius'],
  ['volkswagen/polo', DE, 20135, null, 'petrol', 0, 'https://www.volkswagen.de/de/konfigurator.html'],
  ['volkswagen/passat', DE, 42540, null, 'petrol', 0, 'https://www.volkswagen.de/de/konfigurator.html'],
  ['volkswagen/id3', DE, 33995, 'ID.3 Neo', 'electric', 0, 'https://www.volkswagen.de/de/konfigurator.html/__app/der-id3-neo.app'],
  ['volkswagen/id4', DE, 40580, null, 'electric', 0, 'https://www.volkswagen.de/de/konfigurator.html'],
  ['volkswagen/id5', DE, 43360, null, 'electric', 0, 'https://www.volkswagen.de/de/konfigurator.html/__app/id-5.app'],
  ['ford/kuga', DE, 37950, '1.5 EcoBoost Style', 'petrol', 0, 'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/ford/kuga/iii-facelift/'],
  ['ford/puma', DE, 36900, 'Puma Gen-E', 'electric', 0, 'https://www.ford.de/content/dam/guxeu/de/documents/brochures/cars/puma-gen-e/PL_Ford_Puma_Gen-E_2026.pdf'],
  ['citroen/c5-aircross', DE, 33990, 'Hybrid 145', 'hybrid', 0, 'https://de.motor1.com/news/780547/citroen-neuheiten-2026-ueberblick/'],
  ['citroen/c5x', DE, 32490, null, 'hybrid', 0.07, 'https://de.motor1.com/news/686905/citroen-senkt-preise-deutschland-deutlich/'],
  ['audi/a7', DE, 64200, null, 'petrol', 0, 'https://de.driveduel.de/compare/audi/a7/vs/mercedes-benz/glb'],
  ['mercedes/glb', DE, 50400, null, 'petrol', 0, 'https://de.driveduel.de/compare/audi/a7/vs/mercedes-benz/glb'],
  ['nissan/leaf', DE, 35950, 'Engage', 'electric', 0.07, 'https://www.electrive.net/2026/02/19/nissan-leaf-ab-35-950-euro-bestellbar/'],
  ['cupra/born', DE, 41550, 'e-Boost', 'electric', 0, 'https://www.allianz.de/auto/kfz-versicherung/elektroauto-versicherung/elektroauto-vergleich/'],
  ['lamborghini/revuelto', DE, 500000, null, 'phev', 0, 'https://de.driveduel.de/compare/lamborghini/revuelto/vs/mercedes-benz/s-class'],
  ['chevrolet/equinox', US, 29995, 'incl. destination', 'petrol', 0, 'https://cars.com/articles/how-much-is-the-2026-chevrolet-equinox-509224'],
  ['jetour/t2', EU_NET, 41092, 'T2 i-DM', 'phev', 0.07, 'https://auto-china.com/en/guide/jetour'],
  // Second pass
  ['hyundai/i20', DE, 21950, '1.0 T-GDI Select', 'petrol', 0, 'https://www.meinauto.de/hyundai/neuwagen/655-i20/angebote/i20'],
  ['honda/crv', DE, 46900, 'e:HEV Elegance 2WD', 'hybrid', 0.07, 'https://kfzpick.de/honda/cr-v/'],
  ['peugeot/308', DE, 34310, 'Hybrid 145', 'hybrid', 0, 'https://www.europe-mobile.de/blog-reimport-ratgeber/peugeot-308-2026-facelift-sw-preise-motoren-kofferraum'],
  ['mitsubishi/l200', DE, 39990, '2.4 DI-D Diamant', 'diesel', 0.07, 'https://www.meinauto.de/news/2026/09/mitsubishi-l200-kehrt-nach-deutschland-zurueck-neuer-pick-up-startet-bei-39-990-euro'],
  ['fiat/500', DE, 19990, '500 Hybrid Pop', 'hybrid', 0, 'https://www.media.stellantis.com/de-de/fiat/press/der-neue-fiat-500-hybrid-die-modellreihe-im-detail'],
  ['ssangyong/tivoli', DE, 22900, null, 'petrol', 0, 'https://www.autoscout24.de/auto/ssangyong/'],
  ['ssangyong/rexton', DE, 45000, null, 'diesel', 0, 'https://www.autoscout24.de/auto/ssangyong/'],
  ['mercedes/b-class', DE, 37580, 'B 180', 'petrol', 0, 'https://autotijd.be/de/preise/mercedes/b-klasse/deutschland'],
  ['polestar/polestar-2', DE, 57690, 'Long Range Single Motor', 'electric', 0.07, 'https://www.autobild.de/marken-modelle/polestar/polestar-2/'],
  ['polestar/polestar-3', DE, 78590, null, 'electric', 0.07, 'https://www.autohled.cz/de/magazin/cinska-auta-v-nemecku-kompletni-prehled-znacek-modelu-a-cen-2026/13976'],
  ['chevrolet/trailblazer', US, 24395, 'LS, incl. destination', 'petrol', 0, 'https://www.cars.com/articles/how-much-is-the-2026-chevrolet-trailblazer-510377'],
  ['mercedes/eqs', US, 123900, 'EQS 580 4MATIC', 'electric', 0, 'https://www.edmunds.com/mercedes-benz/eqs/2026/eqs-580-4matic/'],
  ['mercedes/maybach-s', US, 207150, 'S 580 4MATIC', 'petrol', 0, 'https://www.edmunds.com/mercedes-benz/maybach/2026/st-402100636/features-specs/'],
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
