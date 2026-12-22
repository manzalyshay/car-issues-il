// Arabic plate check: every registry value reads in Arabic, and no Hebrew reaches the page.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ar from '../src/lib/vehicleLookupAr.ts';
import { COLOR_RU, FUEL_RU, OWNERSHIP_RU } from '../src/lib/vehicleLookupRu.ts';

const HEBREW = /[֐-׿]/;
const ARABIC = /[؀-ۿ]/;

test('every colour, fuel and ownership value the registry uses has an Arabic label', () => {
  for (const [map, fn, other] of [[COLOR_RU, ar.colorAr, 'لون آخر'], [FUEL_RU, ar.fuelAr, 'نوع آخر'], [OWNERSHIP_RU, ar.ownershipAr, 'أخرى']]) {
    for (const raw of Object.keys(map)) {
      const v = fn(raw);
      assert.ok(ARABIC.test(v) && !HEBREW.test(v), `${raw} -> ${v}`);
      if (!['אחר', 'טוניק', 'מלאנג', 'מלאנג מטאלי'].includes(raw)) assert.notEqual(v, other, raw);
    }
  }
});

test('values added to the registry later never show Hebrew', () => {
  for (const fn of [ar.colorAr, ar.fuelAr, ar.ownershipAr, ar.originAr]) assert.ok(!HEBREW.test(fn('ערך חדש לגמרי')));
});

test('hybrids are not read as plain petrol', () => {
  assert.equal(ar.fuelAr('חשמל/בנזין'), 'هجين (بنزين + كهرباء)');
  assert.equal(ar.colorAr('אפור כהה מטלי'), 'رمادي غامق ميتاليك');
});

test('no Hebrew in the page text; counts follow Arabic grammar', () => {
  for (const o of [ar.AR_LABELS, ar.AR_SEARCH, ar.AR_LANDING, ar.AR_CHROME]) assert.doesNotMatch(JSON.stringify(o), HEBREW);
  assert.deepEqual([1, 2, 3, 10, 11, 103].map(ar.periodsAr), ['فترة واحدة', 'فترتان', '3 فترات', '10 فترات', '11 فترة', '103 فترات']);
});
