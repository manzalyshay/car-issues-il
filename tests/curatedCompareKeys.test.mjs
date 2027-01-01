// Compare pairs that must stay indexable (src/lib/curatedCompareKeys.ts). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_COMPARE_KEYS } from '../src/lib/curatedCompareKeys.ts';
import { COMPARE_PAIR_CLICKS, TOP_COMPARE_PAIRS } from '../src/data/top-compare-pairs.ts';

test('every pair with Search Console clicks is indexable, not only the top 30', () => {
  assert.ok(COMPARE_PAIR_CLICKS.length > TOP_COMPARE_PAIRS.length);
  for (const [a, b] of COMPARE_PAIR_CLICKS) assert.ok(CURATED_COMPARE_KEYS.has([a, b].sort().join('|')), `${a} ${b}`);
});

test('pairs that were clicked and then blocked are back', () => {
  for (const key of ['kia/sportage|mazda/cx5', 'hyundai/santa-fe|kia/sorento', 'mazda/cx5|skoda/kodiaq', 'hyundai/tucson|mazda/cx5']) {
    assert.ok(CURATED_COMPARE_KEYS.has(key), key);
  }
});

test('clicked pairs are in click order, with no pair twice', () => {
  const keys = COMPARE_PAIR_CLICKS.map(([a, b]) => [a, b].sort().join('|'));
  assert.equal(new Set(keys).size, keys.length);
  for (let i = 1; i < COMPARE_PAIR_CLICKS.length; i++) assert.ok(COMPARE_PAIR_CLICKS[i - 1][2] >= COMPARE_PAIR_CLICKS[i][2]);
});
