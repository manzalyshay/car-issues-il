import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loggedVehicle } from '../src/lib/lookupLogVehicle.ts';

const car = { plate: 1234567, name: 'SPORTAGE', makeHe: 'קיה', year: 2021, color: 'לבן', vin: 'X', dbMatch: { makeSlug: 'kia', modelSlug: 'sportage', year: 2021 } };

test('keeps the returned car and indexes make, model and year', () => {
  const r = loggedVehicle(car);
  assert.deepEqual([r.make, r.model, r.year], ['kia', 'sportage', 2021]);
  assert.deepEqual(JSON.parse(r.json), car);
});

test('falls back to the registry names when the car is not in the catalogue', () => {
  const r = loggedVehicle({ ...car, dbMatch: null });
  assert.deepEqual([r.make, r.model], ['קיה', 'SPORTAGE']);
});

test('drops unknown fields and ignores anything that is not a car', () => {
  assert.equal(JSON.parse(loggedVehicle({ ...car, evil: 'x' }).json).evil, undefined);
  for (const bad of [null, undefined, 'x', 5, [], {}, { evil: 1 }]) assert.equal(loggedVehicle(bad).json, null);
});

test('caps the size: long lists go first, then the whole record', () => {
  const long = loggedVehicle({ ...car, ownershipHistory: Array(2000).fill({ date: 202201 }) });
  assert.equal(JSON.parse(long.json).ownershipHistory, undefined);
  assert.equal(JSON.parse(long.json).vin, 'X');
  const huge = loggedVehicle({ ...car, color: 'x'.repeat(20000) });
  assert.equal(huge.json, null);
  assert.equal(huge.make, 'kia');
});
