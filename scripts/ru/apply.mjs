/**
 * Stores translations written for a file made by pending.mjs.
 *
 *   node scripts/ru/apply.mjs <pending.json> <lines.txt>
 *
 * lines.txt has one "number|translation" line per text ("\n" for a line break). A line that
 * looks wrong (unknown number, Hebrew left in Russian, no Cyrillic) is reported and skipped.
 */
import { readFileSync } from 'node:fs';
import { query, hash } from './d1.mjs';

const [srcFile, linesFile] = process.argv.slice(2);
const { lang, texts } = JSON.parse(readFileSync(srcFile, 'utf8'));
const rows = [], bad = [], got = new Set();
for (const line of readFileSync(linesFile, 'utf8').split('\n')) {
  if (!line.trim()) continue;
  const at = line.indexOf('|');
  const i = Number(line.slice(0, at)), text = line.slice(at + 1).replace(/\\n/g, '\n').trim();
  const source = texts[i];
  const nums = (s) => (s.match(/\d+/g) ?? []).length;
  if (at < 1 || !source || !text) bad.push(`${line.slice(0, 80)} (no such text)`);
  else if (got.has(i)) bad.push(`${line.slice(0, 80)} (number repeated)`);
  else if (lang === 'ru' && /[\u0590-\u05FF]/.test(text)) bad.push(`${line.slice(0, 80)} (Hebrew left)`);
  else if (lang === 'en' ? /[\u0590-\u05FF\u0400-\u04FF]/.test(text) : lang === 'he' ? !/[\u05D0-\u05EA]/.test(text) : !/[\u0400-\u04FF]/.test(text) && text !== source.trim()) bad.push(`${line.slice(0, 80)} (wrong language)`);
  else {
    got.add(i);
    if (nums(source) !== nums(text)) console.log(`check numbers: ${i}| ${source.slice(0, 110)} => ${text.slice(0, 110)}`);
    rows.push([lang, hash(source), source.trim(), text.replace(/\s*\u2014\s*/g, ' - ')]);
  }
}
// English goes on the review itself, only where it has none yet.
if (lang === 'en') {
  for (const [, , source, text] of rows) {
    await query('UPDATE reviews SET body_en = ? WHERE trim(body, char(32, 9, 10, 13)) = ? AND body_en IS NULL', [text, source]);
    await query('UPDATE reviews SET title_en = ? WHERE trim(title, char(32, 9, 10, 13)) = ? AND title_en IS NULL', [text, source]);
  }
}
const CHUNK = 25; // D1 allows 100 bound parameters per query
const jobs = [];
if (lang !== 'en') for (let i = 0; i < rows.length; i += CHUNK) jobs.push(rows.slice(i, i + CHUNK));
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let part; (part = jobs.shift());) {
    await query(`INSERT INTO text_translations (lang, source_hash, source, text) VALUES ${part.map(() => '(?,?,?,?)').join(',')}
      ON CONFLICT(lang, source_hash) DO UPDATE SET text = excluded.text, created_at = datetime('now')`, part.flat());
  }
}));
const missing = texts.map((_, i) => i).filter((i) => !got.has(i));
console.log(`stored ${rows.length} of ${texts.length}`);
if (bad.length) console.log('SKIPPED\n' + bad.join('\n'));
if (missing.length) console.log('missing numbers:', missing.slice(0, 60).join(' '));
