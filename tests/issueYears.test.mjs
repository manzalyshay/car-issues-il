// Model years read from fault titles, used by the year filter on the issues page.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { issueYears, appliesToYear } from '../src/lib/issueYears.ts';

const years = (title) => {
  const s = issueYears(title);
  const out = [];
  for (let y = 2010; y <= 2027; y++) if (appliesToYear(s, y)) out.push(y);
  return out;
};
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

test('single years, ranges and lists', () => {
  assert.deepEqual(years('Diesel: Stalling (Recall In Australia, 2023)'), [2023]);
  assert.deepEqual(years('CVT: Wear Limit Around 150,000 km (2013-2019)'), range(2013, 2019));
  assert.deepEqual(years('12V Battery Fails (2015-2017, 2022 Builds)'), [2015, 2016, 2017, 2022]);
});

test('open-ended years', () => {
  assert.deepEqual(years('Turbo Wastegate Sticks (2018 On)'), range(2018, 2027));
  assert.deepEqual(years('Door Rattles (2017 Onwards)'), range(2017, 2027));
  assert.deepEqual(years('Shudders (2021 On; Hyundai Issued A Software Update)'), range(2021, 2027));
  assert.deepEqual(years('eCall Software (Recall In The UK, Built To July 2023)'), range(2010, 2023));
  assert.deepEqual(years('Fuel Pump (Recall In The UK, Built Up To Oct 2019)'), range(2010, 2019));
  assert.deepEqual(years('Front Brake Pads Wear Fast (Early Builds, Fixed Autumn 2016)'), range(2010, 2016));
});

test('build months and remarks', () => {
  assert.deepEqual(years('Shudder (Recall In Poland, Built December 2024-April 2025)'), [2024, 2025]);
  assert.deepEqual(years('510 Cars Built May-Nov 2018 (Recall In The UK)'), [2018]);
  assert.deepEqual(years('Electrical Faults (2014-2021, Mostly Before 2018)'), range(2014, 2021));
  assert.deepEqual(years('Steering Knocks (2010-2015, Improved After The 2015 Facelift)'), range(2010, 2015));
});

test('no years stated', () => {
  assert.equal(issueYears('Headlights Fog Up Inside'), null);
  assert.equal(issueYears('1.6 Petrol: Burns Oil After 100,000 km (2.0: Nearer 200,000 km)'), null);
  assert.equal(appliesToYear(null, 2020), false);
});

test('every fault in the 2026-12-25 batch states its years', () => {
  const sql = readFileSync(new URL('../scripts/data-changes/2026-12-25-add-indexed-model-known-issues.sql', import.meta.url), 'utf8');
  const titles = [...sql.matchAll(/, NULL, '((?:[^']|'')+)', '\w+', \d+, NULL/g)].map((m) => m[1]);
  assert.equal(titles.length, 60);
  for (const t of titles) assert.ok(issueYears(t), t);
});
