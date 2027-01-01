// The Israeli "from" price and the English titles built on it.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { israelPriceFrom, fmtIlsEn } from '../src/lib/israelPrice.ts';
import { englishModelTitle, englishYearTitle } from '../src/lib/modelTitle.ts';

test('the newest priced year wins, and implausible prices are ignored', () => {
  const trims = [{ priceIls: 120000, modelYear: 2024 }, { priceIls: 154990, modelYear: 2026 }, { priceIls: 169990, modelYear: 2026 }, { priceIls: 1990, modelYear: 2026 }];
  assert.deepEqual(israelPriceFrom(null, trims), { price: 154990, year: 2026 });
});

test('the curated price wins, as on the page', () => {
  assert.deepEqual(israelPriceFrom({ on_sale_il: true, price_from_ils: 147900, price_year: 2026 }, [{ priceIls: 150900, modelYear: 2026 }]), { price: 147900, year: 2026 });
});

test('no price for a model that left the market or has no list price', () => {
  assert.equal(israelPriceFrom({ on_sale_il: false, price_from_ils: 99000 }, [{ priceIls: 99000, modelYear: 2026 }]), null);
  assert.equal(israelPriceFrom(null, [{ priceIls: undefined, modelYear: 2026 }]), null);
});

test('English titles say Israel and stay within 60 characters', () => {
  assert.equal(englishModelTitle('BYD', 'Atto 3'), 'BYD Atto 3 in Israel: Price, Reviews & Common Problems');
  assert.equal(englishModelTitle('Mazda', 'Mazda3'), 'Mazda3 in Israel: Price, Reviews & Common Problems');
  assert.equal(englishYearTitle('Geely', 'Monjaro', 2026), 'Geely Monjaro 2026: Price in Israel, Trims & Common Problems');
  for (const [a, b] of [['Mercedes-Benz', 'GLC Coupe'], ['Land Rover', 'Range Rover Evoque'], ['Lynk & Co', '01']]) {
    assert.ok(englishModelTitle(a, b).length <= 60);
    assert.ok(englishYearTitle(a, b, 2026).length <= 60);
  }
});

test('shekels are formatted the same everywhere', () => assert.equal(fmtIlsEn(154990), '₪154,990'));
