// Grouping and label splitting of the "Reported faults" list.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitIssueLabel, issueGroupId, isolateRanges, compareIssues } from '../src/lib/issueDisplay.ts';

const plain = (s) => s?.replace(/[\u2060\u2066\u2069]/g, '');

test('years move out of the fault text, word for word', () => {
  const p = splitIssueLabel('דפיקות בציר ההגה כבר מ-30,000-50,000 ק"מ (2010-2015, שופר אחרי מתיחת הפנים ב-2015)');
  assert.equal(plain(p.text), 'דפיקות בציר ההגה כבר מ-30,000–50,000 ק"מ');
  assert.equal(plain(p.note), '2010–2015, שופר אחרי מתיחת הפנים ב-2015');
});

test('a closing remark without a year stays in the text', () => {
  const p = splitIssueLabel('מצבר 12V ריק או תקול (18.8% מהרכבים בגיל 0-4)');
  assert.equal(p.note, null);
  assert.match(p.text, /18\.8%/);
});

test('single-owner wording becomes a flag', () => {
  for (const l of ['רעש, לפי דיווח של בעל רכב (2016)', 'Noise, One Owner Reports (2016)', 'Шум, сообщает один владелец (2016)']) {
    const p = splitIssueLabel(l);
    assert.equal(p.singleOwner, true);
    assert.equal(p.note, '2016');
    assert.ok(!/בעל רכב|Owner|владелец/.test(p.text));
  }
  assert.equal(splitIssueLabel('רעש, לפי בעלי רכב בישראל (2016)').singleOwner, false);
});

test('codes and model names are not treated as ranges', () => {
  for (const s of ['קוד B27D1-00', 'CX-30', 'E-GMP', 'P0420']) assert.equal(isolateRanges(s), s);
});

test('unknown categories fall into the last group, and single-owner reports sort last', () => {
  assert.equal(issueGroupId('something-new'), 'other');
  assert.equal(issueGroupId(null), 'other');
  assert.equal(issueGroupId('drivetrain'), 'gearbox');
  const y = (n) => [{ from: n, to: n }];
  const rows = [{ k: 'o', years: y(2024), singleOwner: true }, { k: 'n', years: null, singleOwner: false }, { k: 'a', years: y(2015), singleOwner: false }, { k: 'b', years: y(2020), singleOwner: false }];
  assert.deepEqual(rows.sort(compareIssues).map((r) => r.k), ['b', 'a', 'n', 'o']);
});
