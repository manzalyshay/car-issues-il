// Model hub <title> (src/lib/modelTitle.ts). Names are real car_models rows (D1, 2026-11-19).
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hebrewModelTitle, hebrewYearTitle, ownerReviewsHe } from '../src/lib/modelTitle.ts';

test('carries both the Hebrew and English model name', () => {
  assert.equal(hebrewModelTitle('יונדאי', 'i20', 'Hyundai', 'i20', true), 'יונדאי i20 (Hyundai i20) — חוות דעת, בעיות נפוצות ומחיר');
  assert.equal(hebrewModelTitle('קיה', 'סטוניק', 'Kia', 'Stonic', true), 'קיה סטוניק (Kia Stonic) — חוות דעת, בעיות נפוצות ומחיר');
});

test('does not repeat the make when the English model name already has it', () => {
  assert.equal(hebrewModelTitle('מאזדה', '3', 'Mazda', 'Mazda3', true), 'מאזדה 3 (Mazda3) — חוות דעת, בעיות נפוצות ומחיר');
});

test('no "ומחיר" without a price', () => {
  assert.equal(hebrewModelTitle('קיה', 'סטוניק', 'Kia', 'Stonic', false), 'קיה סטוניק (Kia Stonic) — חוות דעת ובעיות נפוצות');
});

test('long names fall back but stay within 60 characters', () => {
  const cases = [
    ['טויוטה', 'יאריס קרוס', 'Toyota', 'Yaris Cross'],
    ['מיצובישי', 'אקליפס קרוס', 'Mitsubishi', 'Eclipse Cross'],
    ['לנד רובר', 'ריינג׳ רובר אבוק', 'Land Rover', 'Range Rover Evoque'],
    ["צ'רי", 'Tiggo 8 Pro', 'Chery', 'Tiggo 8 Pro'],
  ];
  for (const [mh, oh, me, oe] of cases) {
    for (const price of [true, false]) {
      const t = hebrewModelTitle(mh, oh, me, oe, price);
      assert.ok(t.length <= 60, `${t} (${t.length})`);
      assert.ok(t.includes(oh), t);
    }
  }
  assert.equal(hebrewModelTitle('טויוטה', 'יאריס קרוס', 'Toyota', 'Yaris Cross', true), 'טויוטה יאריס קרוס — חוות דעת, בעיות נפוצות ומחיר');
});

test('year title: name + year, English name and price range', () => {
  assert.equal(hebrewYearTitle('ג׳טור', 'T2', 'Jetour', 'T2', 2026, null, null), 'ג׳טור T2 2026 (Jetour T2) – מחיר, חוות דעת ואמינות');
  assert.equal(hebrewYearTitle('סוזוקי', "ג'ימני", 'Suzuki', 'Jimny', 2026, 159990, 159990), "סוזוקי ג'ימני 2026 (Suzuki Jimny): מחיר ₪160K וחוות דעת");
  assert.equal(hebrewYearTitle('ג׳אקו', '8', 'Jaecoo', '8', 2026, 230000, 255000), 'ג׳אקו 8 2026 (Jaecoo 8): מחיר ₪230K-₪255K, חוות דעת ואמינות');
});

test('year title: long names stay within 60 characters and keep the year', () => {
  for (const [lo, hi] of [[null, null], [151000, 164000], [1151000, 1964000]]) {
    const t = hebrewYearTitle('לנד רובר', 'ריינג׳ רובר אבוק', 'Land Rover', 'Range Rover Evoque', 2026, lo, hi);
    assert.ok(t.length <= 60, `${t} (${t.length})`);
    assert.ok(t.includes('2026'), t);
  }
});

test('owner review count in Hebrew', () => {
  assert.equal(ownerReviewsHe(0), '');
  assert.equal(ownerReviewsHe(1), 'ביקורת בעלים אחת');
  assert.equal(ownerReviewsHe(3), '3 ביקורות בעלים');
});
