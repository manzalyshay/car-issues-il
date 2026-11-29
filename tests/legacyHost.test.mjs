// carissues.net must 301 to the same path on en.carissues.co.il; real hosts are untouched.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { legacyHostRedirect } from '../src/lib/legacyHost.ts';

test('carissues.net pages go to the same path on en.carissues.co.il', () => {
  assert.equal(legacyHostRedirect('carissues.net', '/', ''), 'https://en.carissues.co.il/');
  assert.equal(
    legacyHostRedirect('carissues.net', '/cars/volkswagen/arteon/2026', ''),
    'https://en.carissues.co.il/cars/volkswagen/arteon/2026',
  );
  assert.equal(
    legacyHostRedirect('carissues.net', '/cars/compare/honda/jazz/toyota/aygo', '?a=1'),
    'https://en.carissues.co.il/cars/compare/honda/jazz/toyota/aygo?a=1',
  );
});

test('host matching ignores case, port and trailing dot; www hosts are legacy too', () => {
  assert.equal(legacyHostRedirect('CarIssues.NET', '/tco', ''), 'https://en.carissues.co.il/tco');
  assert.equal(legacyHostRedirect('carissues.net:443', '/news', ''), 'https://en.carissues.co.il/news');
  assert.equal(legacyHostRedirect('carissues.net.', '/news', ''), 'https://en.carissues.co.il/news');
  assert.equal(legacyHostRedirect('www.carissues.net', '/cars', ''), 'https://en.carissues.co.il/cars');
  assert.equal(legacyHostRedirect('www.en.carissues.co.il', '/cars', ''), 'https://en.carissues.co.il/cars');
});

test('/ru on the legacy host goes straight to carissues.co.il', () => {
  assert.equal(legacyHostRedirect('carissues.net', '/ru', ''), 'https://carissues.co.il/ru');
  assert.equal(
    legacyHostRedirect('carissues.net', '/ru/vehicle-lookup', ''),
    'https://carissues.co.il/ru/vehicle-lookup',
  );
  assert.equal(legacyHostRedirect('carissues.net', '/rules', ''), 'https://en.carissues.co.il/rules');
});

test('canonical hosts are not redirected', () => {
  for (const h of ['carissues.co.il', 'www.carissues.co.il', 'en.carissues.co.il', 'localhost:7000', 'ru.carissues.co.il', 'xen.carissues.co.il']) {
    assert.equal(legacyHostRedirect(h, '/cars', ''), null, h);
  }
});
