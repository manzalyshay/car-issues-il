// Hebrew compare snippet: starting prices only when both cars have a current one.
// Run: npm test
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';

// compareFacts uses the "@/" alias, which Node does not know
registerHooks({
  resolve: (s, ctx, next) => next(s.startsWith('@/') ? new URL(`../src/${s.slice(2)}.ts`, import.meta.url).href : s, ctx),
});
const { compareSnippet, startingPriceOf } = await import('../src/lib/compareFacts.ts');

const side = (name, price, extra = {}) => ({
  name, trims: [{ name: 'x', priceIls: price, modelYear: 2026 }], recalls: 0, reviewCount: 0, reviewAvg: null, startingPrice: price, ...extra,
});

test('both prices lead the snippet and replace the price difference', () => {
  const s = compareSnippet(side('יונדאי קונה', 150000), side('קיה נירו', 170000, { startingPrice: 170000 }), false);
  assert.match(s, /^יונדאי קונה \(החל מ-₪150,000\) או קיה נירו \(החל מ-₪170,000\)\?/);
  assert.doesNotMatch(s, /זול ב/);
});

test('one missing price keeps the old text; English shows Israeli prices too', () => {
  const a = side('יונדאי קונה', 150000), b = side('קיה נירו', 170000, { startingPrice: null });
  assert.match(compareSnippet(a, b, false), /^יונדאי קונה או קיה נירו\? .*זול ב-₪20,000/);
  assert.match(compareSnippet(side('Kona', 150000), side('Niro', 170000), true), /^Kona \(from ₪150,000\) or Niro \(from ₪170,000\) in Israel\?/);
  assert.match(compareSnippet(side('Kona', 150000), side('Niro', 170000, { startingPrice: null }), true), /^Kona or Niro\? The Kona is ₪20,000 cheaper/);
});

test('old, undated and discontinued prices are not starting prices', () => {
  const t = (modelYear) => [{ name: 'x', priceIls: 100000, modelYear }];
  assert.equal(startingPriceOf(t(2026), null, false, 2026), 100000);
  assert.equal(startingPriceOf(t(2025), null, false, 2026), 100000);
  assert.equal(startingPriceOf(t(2024), null, false, 2026), null);
  assert.equal(startingPriceOf(t(undefined), null, false, 2026), null);
  assert.equal(startingPriceOf(t(2026), { on_sale_il: false }, false, 2026), null);
  // a newer curated price wins, as on the page
  assert.equal(startingPriceOf(t(2024), { price_from_ils: 90000, price_year: 2026 }, false, 2026), 90000);
});
