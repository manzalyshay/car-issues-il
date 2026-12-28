// Versions list and trim-fault filter of the "buying used" summary and trim pages.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { versionGroups, yearsLabel, faultFitsTrim } from '../src/lib/usedBuyerFacts.ts';
import { issueYears } from '../src/lib/issueYears.ts';

test('yearsLabel joins consecutive years', () => {
  assert.equal(yearsLabel([2018, 2013, 2014, 2015, 2016, 2017]), '2013–2018');
  assert.equal(yearsLabel([2013, 2016, 2017, 2018]), '2013, 2016–2018');
  assert.equal(yearsLabel([2019]), '2019');
  assert.equal(yearsLabel([]), '');
});

test('versionGroups: one line per engine and gearbox, rows without cc or hp ignored', () => {
  // Toyota Avensis rows as stored in car_trims (2026-12-28).
  const rows = [
    { modelYear: 2018, engine: 'petrol', engineCc: 1798, engineHp: 147, gearbox: 'cvt', fuelConsumption: 5.9 },
    { modelYear: 2013, engine: 'petrol', engineCc: 1798, engineHp: 147, gearbox: 'cvt', fuelConsumption: 5.9 },
    { modelYear: 2013, engine: 'petrol', engineCc: null, engineHp: null, gearbox: 'automatic', fuelConsumption: 7 },
    { modelYear: 2014, engine: 'petrol', engineCc: 1987, engineHp: 152, gearbox: 'cvt', fuelConsumption: 6.9 },
    { modelYear: 2015, engine: 'petrol', engineCc: 1987, engineHp: 152, gearbox: 'cvt', fuelConsumption: 6.1 },
    { modelYear: 2016, engine: 'petrol', engineCc: 1798, engineHp: 147, gearbox: 'cvt', fuelConsumption: 5.9 },
  ];
  const g = versionGroups(rows);
  assert.equal(g.length, 2);
  assert.deepEqual(g[0], { engine: 'petrol', liters: 1.8, hp: 147, gearbox: 'cvt', years: [2013, 2016, 2018], kmPerLiter: 16.9 });
  // 6.9 and 6.1 L/100 km disagree by more than 0.5: no single declared figure.
  assert.deepEqual(g[1], { engine: 'petrol', liters: 2, hp: 152, gearbox: 'cvt', years: [2014, 2015], kmPerLiter: null });
});

test('faultFitsTrim: years, fuel, engine size and hybrid CVT', () => {
  const excite = { years: [2019, 2020, 2021, 2022], engine: 'hybrid', engineCc: 1798 };
  const fits = (t) => faultFitsTrim(t, issueYears(t), excite);
  assert.equal(fits('Soft Paint: The Front Of The Body Chips Quickly (2019 Onwards)'), true);
  assert.equal(fits('12V Battery Goes Flat Or Fails (2019-2022 Builds)'), true);
  assert.equal(fits('Hybrid: At High Mileage The Traction Battery Needs Checking (2019 Onwards)'), true);
  // Previous generation, overlaps only the first year.
  assert.equal(fits('Front Struts Wear Quickly On Bad Roads (2013-2019)'), false);
  // Other fuel or engine size.
  assert.equal(fits('1.6 Petrol: Water Pump Often Fails (2019 Onwards)'), false);
  assert.equal(fits('1.2 Turbo Petrol: Carbon Builds Up On The Intake Valves (2019)'), false);
  // Belt-CVT fault on a full hybrid.
  assert.equal(fits('CVT: Wear Limit Around 150,000 km (2019-2022)'), false);
  // Undated faults are left to the model's issues page.
  assert.equal(fits('Engine Uses Excessive Oil'), false);
  // A petrol trim keeps petrol and CVT faults, drops hybrid ones.
  const petrol = { years: [2016, 2017, 2018], engine: 'petrol', engineCc: 1598 };
  const fitsP = (t) => faultFitsTrim(t, issueYears(t), petrol);
  assert.equal(fitsP('1.6 Petrol (1ZR-FE): Water Pump Leaks (2013-2019)'), true);
  assert.equal(fitsP('CVT: Wear Limit Around 150,000 km (2013-2019)'), true);
  assert.equal(fitsP('1.8 Petrol (2ZR-FAE): Oil Consumption (2013-2019)'), false);
  assert.equal(fitsP('Hybrid: Inverter Cooling Pump Fails (2016-2018)'), false);
});
