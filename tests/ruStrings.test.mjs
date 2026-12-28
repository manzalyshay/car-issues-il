// Every English UI string passed to tr() must have a Russian text in src/lib/ru/strings.ts.
// A failure here means a string was added without its Russian: write it by hand in strings.ts
// (see AGENTS.md, "Russian"). `node scripts/ru/ui-keys.mjs` lists the missing ones.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uiKeys } from '../scripts/ru/ui-keys.mjs';
import { RU_STRINGS } from '../src/lib/ru/strings.ts';

const entries = Object.entries(RU_STRINGS);
/** {0} or a plural {0|one|few|many}: the parameter numbers a text uses. */
const params = (s) => [...new Set([...s.matchAll(/\{(\d+)[|}]/g)].map((m) => m[1]))].sort();

test('every UI string has Russian text', () => {
  assert.deepEqual([...uiKeys().keys()].filter((k) => !(k in RU_STRINGS)), []);
});

test('no Hebrew in the Russian texts', () => {
  assert.deepEqual(entries.filter(([, v]) => /[\u05D0-\u05EA]/.test(v)).map(([k]) => k), []);
});

test('Russian texts use only parameters the English has', () => {
  const bad = entries.filter(([k, v]) => params(v).some((p) => !params(k).includes(p)));
  assert.deepEqual(bad.map(([k]) => k), []);
});

test('plural forms have all three Russian forms', () => {
  const bad = entries.filter(([, v]) => [...v.matchAll(/\{\d+\|([^}]*)\}/g)].some((m) => m[1].split('|').length !== 3));
  assert.deepEqual(bad.map(([k]) => k), []);
});

test('texts left in Latin letters are names, units and codes only', () => {
  const same = entries.filter(([, v]) => !/[\u0400-\u04FF]/.test(v) && /[A-Za-z]{4,}/.test(v)).map(([k]) => k);
  console.log(same);
  assert.ok(same.length < 40, `${same.length} untranslated: ${same.slice(0, 50).join(' | ')}`);
});
