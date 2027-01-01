// Bike page <title> and description (src/lib/motoTitle.ts). Names are real moto_models rows (D1, 2027-01-01).
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hebrewMotoDescription, hebrewMotoTitle } from '../src/lib/motoTitle.ts';

const n = (makeHe, modelHe, makeEn, modelEn) => ({ makeHe, modelHe, makeEn, modelEn });
const z900 = n('קוואסאקי', 'Z900', 'Kawasaki', 'Z900');
const forza = n('הונדה', 'פורזה 350', 'Honda', 'Forza 350');

test('the title has the Hebrew and the English name', () => {
  assert.equal(hebrewMotoTitle(z900, true), 'קוואסאקי Z900 (Kawasaki Z900): בעיות, ריקולים וחוות דעת');
  assert.equal(hebrewMotoTitle(forza, false), 'הונדה פורזה 350 (Honda Forza 350): ריקולים ונתונים בישראל');
});

test('a name that is the same in both languages appears once', () => {
  assert.equal(hebrewMotoTitle(n('KTM', 'EXC', 'KTM', 'EXC'), true), 'KTM EXC: בעיות נפוצות, ריקולים וחוות דעת');
});

test('titles stay within 60 characters, also for long names', () => {
  for (const names of [
    z900, forza,
    n('KTM', "1290 סופר אדוונצ'ר", 'KTM', '1290 Super Adventure'),
    n('רויאל אנפילד', 'הימלאיין', 'Royal Enfield', 'Himalayan'),
    n('ימאהה', 'טרייסר 7', 'Yamaha', 'Tracer 7 / Tracer 700'),
    n('סוזוקי', 'V-Strom 650', 'Suzuki', 'V-Strom 650'),
  ]) for (const has of [true, false]) {
    const t = hebrewMotoTitle(names, has);
    assert.ok(t.length <= 60, `${t} (${t.length})`);
    assert.ok(t.startsWith(`${names.makeHe} ${names.modelHe}`), t);
  }
});

test('problems and owner opinions are promised only when the page has them', () => {
  assert.doesNotMatch(hebrewMotoTitle(forza, false), /חוות דעת|בעיות/);
  const d = hebrewMotoDescription(forza, { siteReviews: 0, summaryOwners: null, onRoad: 6296 });
  assert.equal(d, 'הונדה פורזה 350 (Honda Forza 350): קריאות שירות (ריקולים) של משרד התחבורה ו-6,296 כלים על הכביש בישראל.');
});

test('the description names MCN as the source of the summary', () => {
  assert.match(hebrewMotoDescription(z900, { siteReviews: 0, summaryOwners: 32, onRoad: 1318 }), /סיכום של 32 ביקורות בעלים ומבחנים מאתר MCN/);
  assert.match(hebrewMotoDescription(z900, { siteReviews: 2, summaryOwners: 1, onRoad: null }), /: 2 ביקורות בעלים, סיכום ביקורות ומבחנים מאתר MCN/);
});
