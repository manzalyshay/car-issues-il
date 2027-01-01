// Engine filter for faults on model-year pages (src/lib/issueEngines.ts).
// Trim names, types and fault titles are real rows (D1, 2027-01-01). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engineOffered, issueEngine } from '../src/lib/issueEngines.ts';

const offered = (title, ...trims) => engineOffered(issueEngine(title), trims);
const EGR = 'Diesel: Clogged EGR Valve Hurts Engine Performance (2012-2020)';

test('a diesel stored as petrol keeps its diesel faults', () => {
  assert.ok(offered(EGR, { cc: 1898, type: 'petrol', name: "איסוזו די-מקס 1.9 ל' דיזל, אוט', 4x4, LS, ד.ק" }));
  assert.ok(offered(EGR, { cc: null, type: 'petrol', name: "2.5DTI 4X4 ד.קבינה Premium אוטו'" }));
  assert.ok(offered('1.5 Diesel: X', { cc: null, type: 'petrol', name: '1.5dCI ידני 5 דלתות Authentique' }));
  assert.ok(offered('1.6 Diesel: X', { cc: null, type: 'petrol', name: "1.6TDI, אוט', Trendline" }));
  assert.ok(!offered('Petrol: X', { cc: null, type: 'petrol', name: '1.5dCI, ידני, Authentique' }));
});

test('a diesel plug-in hybrid has both diesel and hybrid faults', () => {
  const gle = { cc: 1950, type: 'phev', name: "350de, אוט', 2.0 ל' דיזל, פלאג אין הייבריד, AMG Line, 4x4" };
  assert.ok(offered('Diesel: X', gle));
  assert.ok(offered('Plug-In Hybrid: X', gle));
  assert.ok(!offered('Petrol: X', gle));
});

test('a petrol car still loses diesel faults, and the other way round', () => {
  const tsi = { cc: 1395, type: 'petrol', name: "1.4TSI, אוט', Trendline" };
  assert.ok(!offered(EGR, tsi));
  assert.ok(offered('1.4 TSI: X', tsi));
  assert.ok(!offered('Petrol: X', { cc: 1900, type: 'diesel', name: "1.9 ל' דיזל, אוט', LS" }));
});

test('no engine list or no engine in the title rules nothing out', () => {
  assert.ok(offered(EGR));
  assert.ok(offered('Front Driveshaft Universal Joints Wear', { type: 'petrol', name: 'x' }));
});
