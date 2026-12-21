// Goal events: the right event per link, and never a licence plate in what GA4 receives.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withoutPlate, plateClickEvent, trackEvent } from '../src/lib/analytics.ts';

test('the plate is removed from lookup addresses', () => {
  assert.equal(withoutPlate('https://carissues.co.il/vehicle-lookup/1234567?a=1#b'), 'https://carissues.co.il/vehicle-lookup/plate');
  assert.equal(withoutPlate('https://carissues.co.il/ru/vehicle-lookup/12-345-67'), 'https://carissues.co.il/ru/vehicle-lookup/plate');
  assert.equal(withoutPlate('https://carissues.co.il/vehicle-lookup'), 'https://carissues.co.il/vehicle-lookup');
  assert.equal(withoutPlate('https://carissues.co.il/cars/kia/niro'), 'https://carissues.co.il/cars/kia/niro');
});

test('links on a plate result map to one goal each', () => {
  assert.equal(plateClickEvent('/cars/kia/niro'), 'plate_to_model');
  assert.equal(plateClickEvent('/cars/kia/niro/issues'), 'plate_to_model');
  assert.equal(plateClickEvent('/cars/kia/niro?tab=recalls'), 'plate_to_model');
  assert.equal(plateClickEvent('/cars/kia/niro#write-review'), 'plate_to_review');
  assert.equal(plateClickEvent('/cars/compare/kia/niro/toyota/chr'), 'plate_to_compare');
  assert.equal(plateClickEvent('/ru/cars/compare/kia/niro/toyota/chr'), 'plate_to_compare');
  assert.equal(plateClickEvent('/checklist'), 'plate_to_checklist');
  assert.equal(plateClickEvent('#open-recalls'), null);
  assert.equal(plateClickEvent('https://www.gov.il/x'), null);
});

test('no field of a sent event contains the plate', () => {
  const sent = [];
  globalThis.window = {
    location: { href: 'https://carissues.co.il/vehicle-lookup/1234567', pathname: '/vehicle-lookup/1234567' },
    gtag: (...args) => sent.push(args),
  };
  globalThis.document = { title: 'Kia 12-345-67', referrer: 'https://carissues.co.il/vehicle-lookup/7654321' };
  trackEvent('plate_found');
  delete globalThis.window; delete globalThis.document;
  assert.equal(sent.length, 1);
  assert.equal(sent[0][1], 'plate_found');
  assert.doesNotMatch(JSON.stringify(sent), /1234567|7654321|12-345-67/);
});
