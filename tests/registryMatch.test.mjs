import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exactModel, makeFromRegistry } from '../src/lib/registryMatch.ts';

const cat = (...names) => names.map(n => { const [slug, name_en] = n.split('='); return { slug, name_en }; });

test('reads makes the registry spells in several words or with marks', () => {
  for (const [he, slug] of [["מ.ג'י סין", 'mg'], ['בי ווי די סין', 'byd'], ['ב מ וו ארהב"', 'bmw'], ["ג'אקו סין", 'jaecoo'],
    ['וולבו בלגיה', 'volvo'], ["קיי ג'י מובילי", 'kgm'], ['סאנגיונג ד.קור', 'ssangyong'], ['פולקסווגן-ספרד', 'volkswagen']]) {
    assert.equal(makeFromRegistry(he), slug, he);
  }
  assert.equal(makeFromRegistry('נטע סין'), null);
});

test('matches the full model name, not a lookalike', () => {
  const mazda = cat('mazda2=Mazda2', 'mazda3=Mazda3', 'cx5=CX-5');
  assert.equal(exactModel('mazda', 'MAZDA 3', mazda), 'mazda3');
  assert.equal(exactModel('mazda', 'CX5', mazda), 'cx5');
  const mg = cat('ehs=EHS', 'hs=HS', 'mg-zs=MG ZS', 'mg4=MG4');
  assert.equal(exactModel('mg', 'EHS PHEV', mg), 'ehs');
  assert.equal(exactModel('mg', 'HS HYBRID', mg), 'hs');
  assert.equal(exactModel('mg', 'ZS EV', mg), 'mg-zs');
  const toyota = cat('corolla=Corolla', 'corolla-cross=Corolla Cross');
  assert.equal(exactModel('toyota', 'COROLLA CROSS HYB', toyota), 'corolla-cross');
  assert.equal(exactModel('toyota', 'COROLLA', toyota), 'corolla');
  assert.equal(exactModel('bmw', '530E IPERFORMAN', cat('series3=3 Series', 'series5=5 Series')), 'series5');
});

test('returns null rather than a different car', () => {
  const byd = cat('seal=Seal', 'sealion6=Sealion 6');
  assert.equal(exactModel('byd', 'SEAL U', byd), 'sealion6');
  assert.equal(exactModel('byd', 'BYD SEAL 5', byd), null);
  assert.equal(exactModel('citroen', 'C3 AIRCROSS', cat('c3=C3')), null);
});
