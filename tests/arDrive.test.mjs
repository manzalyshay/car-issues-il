// The AR toy car: which way it goes for each stick position, at any size.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newDriveState, stepDrive, topSpeed } from '../src/lib/arDrive/driveModel.ts';
import { DEFAULT_CAR, driveCar } from '../src/lib/arDrive/cars.ts';
import { carPagePath } from '../src/lib/arDrive/backPath.ts';
import { blocked, findBay, furnitureFrom, inside, overlap, parkingScore } from '../src/lib/arDrive/obstacles.ts';
import { isDevHostname } from '../src/lib/devHost.ts';

const size = length => ({ length, wheelbase: length * 0.6, wheelRadius: length * 0.076 });
const run = (input, seconds, len = 0.3, from = newDriveState()) => {
  let s = from;
  for (let i = 0; i < seconds * 60; i++) s = stepDrive(s, input, size(len), 1 / 60);
  return s;
};

test('straight ahead goes along the heading, up to top speed', () => {
  const s = run({ throttle: 1, steer: 0 }, 2);
  assert.equal(s.x, 0);
  assert.ok(s.z > 0.8 && Math.abs(s.speed - topSpeed(size(0.3))) < 1e-9);
});

test('facing +z, a right turn goes towards -x, and a left turn mirrors it', () => {
  const r = run({ throttle: 1, steer: 1 }, 0.6), l = run({ throttle: 1, steer: -1 }, 0.6);
  assert.ok(r.x < 0 && r.heading < 0 && r.z > 0);
  assert.ok(Math.abs(r.x + l.x) < 1e-9 && Math.abs(r.z - l.z) < 1e-9);
});

test('reverse is slower, and the car stops when the stick is released', () => {
  const back = run({ throttle: -1, steer: 0 }, 2);
  assert.ok(back.z < 0 && Math.abs(back.speed) < topSpeed(size(0.3)));
  assert.equal(run({ throttle: 0, steer: 0 }, 1, 0.3, back).speed, 0);
});

test('steering alone does not move the car', () => {
  const s = run({ throttle: 0, steer: 1 }, 1);
  assert.deepEqual([s.x, s.z, s.heading], [0, 0, 0]);
});

test('a long pause between frames does not make it jump', () => {
  const s = stepDrive(run({ throttle: 1, steer: 0 }, 2), { throttle: 1, steer: 0 }, size(0.3), 30);
  assert.ok(s.z < run({ throttle: 1, steer: 0 }, 2).z + 0.1);
});

test('a real-size car stays slow', () => assert.ok(topSpeed(size(4.6)) <= 3));

test('only prepared cars, and only on dev hosts', () => {
  assert.ok(driveCar(DEFAULT_CAR));
  assert.equal(driveCar('constructor'), null);
  assert.equal(driveCar('undefined/undefined'), null);
  for (const h of ['localhost', 'car-issues-il-dev.x.workers.dev', 'ar-drive-car-issues-il-dev.x.workers.dev']) assert.ok(isDevHostname(h), h);
  for (const h of ['carissues.co.il', 'en.carissues.co.il', 'car-issues-il.x.workers.dev', 'car-issues-il-dev.evil.com']) assert.ok(!isDevHostname(h), h);
});

test('closing goes back only to a car model page', () => {
  for (const p of ['/cars/kia/sportage', '/cars/kia/sportage/2023', '/cars/byd/atto3']) assert.equal(carPagePath(p), p);
  for (const p of ['//evil.com/a', 'https://evil.com/cars/a/b', '/cars/a/b?x', '/cars/compare/a-vs-b', '/motorcycles/honda/cb', '/cars/kia', ['/cars/a/b'], undefined, null]) assert.equal(carPagePath(p), null, String(p));
});

const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) < d, `${a} ~ ${b}`);
const carAt = (x, z, heading = 0) => ({ x, z, heading, hw: 0.06, hl: 0.15 });

test('furniture goes back from the marked edge, away from the viewer, whichever way it was dragged', () => {
  for (const [a, b] of [[-0.5, 0.5], [0.5, -0.5]]) {
    const r = furnitureFrom({ x: a, z: -2 }, { x: b, z: -2 }, { x: 0, z: 0 });
    near(r.x, 0); near(r.z, -2.25); near(r.hw, 0.5); near(r.hl, 0.25);
    near(overlap(r, { x: 0, z: -2 + 0.1, heading: 0, hw: 0.1, hl: 0.1 }), 0);
  }
  const tap = furnitureFrom({ x: 1, z: 0 }, { x: 1, z: 0 }, { x: 0, z: 0 });
  near(tap.x, 1.075); near(tap.z, 0);
  const slanted = furnitureFrom({ x: 0, z: 1 }, { x: 1, z: 2 }, { x: 0, z: 0 });
  assert.ok(Math.hypot(slanted.x, slanted.z) > Math.hypot(0.5, 1.5) - 1e-9 || slanted.x < 0.5);
});

test('overlap handles turned rectangles', () => {
  const box = { x: 0, z: 0, heading: 0, hw: 0.5, hl: 0.5 };
  near(overlap(box, { ...box, x: 0.9 }), 0.1);
  assert.ok(overlap(box, { ...box, x: 1.1, heading: Math.PI / 4 }) > 0);  // the corner reaches in
  assert.ok(overlap(box, { ...box, x: 1.25, heading: Math.PI / 4 }) < 0);
});

test('the car cannot drive through furniture, and can always get out', () => {
  const sofa = [{ x: 0, z: 1, heading: 0, hw: 0.5, hl: 0.25 }];
  let s = newDriveState();
  for (let i = 0; i < 300; i++) {
    const n = stepDrive(s, { throttle: 1, steer: 0 }, size(0.3), 1 / 60);
    s = blocked(carAt(s.x, s.z), carAt(n.x, n.z), sofa) ? { ...s, speed: 0 } : n;
  }
  assert.ok(s.z > 0.55 && s.z <= 0.6 + 1e-6, `stopped at ${s.z}`);
  assert.ok(!blocked(carAt(0, 0.7), carAt(0, 0.69), sofa), 'backs out when marked on top of the car');
  assert.ok(blocked(carAt(0, 0.7), carAt(0, 0.71), sofa));
});

test('the parking bay is free, allowed, fits the car, and prefers a gap in the furniture', () => {
  const car = carAt(0, 0), all = () => true;
  let n = 1; const random = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const wall = [{ x: 0.8, z: 0, heading: 0, hw: 0.2, hl: 2 }];
  for (let i = 0; i < 100; i++) {
    const bay = findBay(car, wall, p => p.z > 0, random);
    assert.ok(bay && bay.z > 0 && overlap(bay, wall[0]) < 0 && overlap(bay, car) < 0);
    assert.ok(inside(carAt(bay.x, bay.z, bay.heading), bay) && inside(carAt(bay.x, bay.z, bay.heading + Math.PI), bay));
    assert.ok(!inside(carAt(bay.x, bay.z, bay.heading + Math.PI / 2), bay));
  }
  const pair = [{ x: -0.5, z: 1.5, heading: 0, hw: 0.2, hl: 0.2 }, { x: 0.5, z: 1.5, heading: 0, hw: 0.2, hl: 0.2 }];
  const gap = findBay(car, pair, all, random);
  near(gap.x, 0); near(gap.z, 1.5);
  assert.equal(findBay(car, [], () => false, random), null);
});

test('parking score: quick and clean is best', () => {
  assert.deepEqual(parkingScore(5, 0), { points: 100, stars: 3 });
  assert.deepEqual(parkingScore(18, 1), { points: 65, stars: 2 });
  assert.deepEqual(parkingScore(500, 9), { points: 10, stars: 1 });
});
