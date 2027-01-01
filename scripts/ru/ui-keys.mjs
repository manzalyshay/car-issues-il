/**
 * Every English UI string the site passes to tr(), found in the source with the TypeScript
 * parser. Used by tests/ruStrings.test.mjs, and on its own it prints the strings that have no
 * Russian in src/lib/ru/strings.ts:
 *
 *   node scripts/ru/ui-keys.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

function* sourceFiles(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* sourceFiles(p);
    else if (/\.tsx?$/.test(e.name)) yield p;
  }
}

/** Is this callee tr, or trFor(locale)? */
const isTr = (n) => (ts.isIdentifier(n) && n.text === 'tr')
  || (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'trFor');

/** English labels kept in data tables and passed to tr() by variable: [file, pattern with the text in group 1]. */
const S = `'((?:[^'\\\\]|\\\\.)*)'`;
const DATA = [
  ['src/app/chinese-cars/page.tsx', `\\ben: ${S}`],
  ['src/data/cars.ts', `labelEn: ${S}`],
  ['src/data/repairPrices.ts', `(?:nameEn|footerEn|\\ben): ${S}`],
  ['src/components/ComplaintsSection.tsx', `\\ben: ${S}`],
  ['src/components/home/HomePage.tsx', `^  \\w+: ${S},$`],
  ['src/components/VerdictCard.tsx', `labelEn: ${S}`],
  ['src/components/VerdictCard.tsx', `labelEn: isFuel \\? ${S}`],
  ['src/components/VerdictCard.tsx', `labelEn: isFuel \\? '[^']*' : ${S}`],
  ['src/components/ReviewNudge.tsx', `\\b\\d: '([A-Z][a-z]+)'`],
  ['src/lib/issuesSummary.ts', `^  '[\\u0590-\\u05FF ]+': ${S},$`],
  ['src/data/repairPrices.ts', `^    ${S},$`],
  ['src/app/cars/category/[cat]/page.tsx', `\\ben: ${S}`],
  ['src/app/cars/category/[cat]/page.tsx', `\\bdesc_en: ${S}`],
  ['src/app/cars/compare/page.tsx', `\\ben: ${S}, links|\\ben: ${S} `],
  ['src/app/israel-car-stats/page.tsx', `\\['[^']+', ${S}`],
  ['src/app/israel-car-stats/page.tsx', `\\["[^"]+", ${S}`],
  ['src/components/CarDiagramRecalls.tsx', `\\ben: ${S}`],
  ['src/lib/issueDisplay.ts', `\\ben: ${S}`],
  ['src/lib/aiScore.ts', `_EN = ${S}`],
  ['src/lib/importEstimate.ts', `PT_EN.*?electric: ${S}`],
];

/** key -> files that use it */
export function uiKeys() {
  const keys = new Map();
  const add = (key, file) => keys.set(key, (keys.get(key) ?? new Set()).add(file));
  for (const file of sourceFiles(join(ROOT, 'src'))) {
    const text = readFileSync(file, 'utf8');
    if (!/\btr\b|\btrFor\(/.test(text)) continue;
    const name = file.slice(ROOT.length);
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const literals = (n) => {
      if (ts.isStringLiteralLike(n)) add(n.text, name);
      else if (ts.isConditionalExpression(n)) { literals(n.whenTrue); literals(n.whenFalse); }
      else if (ts.isParenthesizedExpression(n)) literals(n.expression);
      else if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) literals(n.right);
    };
    const visit = (n) => {
      if (ts.isCallExpression(n) && isTr(n.expression) && n.arguments.length === 1) literals(n.arguments[0]);
      if (ts.isTaggedTemplateExpression(n) && isTr(n.tag)) {
        const t = n.template;
        add(ts.isNoSubstitutionTemplateLiteral(t) ? t.text
          : t.head.text + t.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join(''), name);
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  for (const [file, pattern] of DATA) {
    for (const m of readFileSync(join(ROOT, file), 'utf8').matchAll(new RegExp(pattern, 'gm'))) {
      if (m[1] && /[A-Za-z]/.test(m[1])) add(m[1].replace(/\\'/g, "'"), file);
    }
  }
  keys.delete('');
  return keys;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { RU_STRINGS } = await import('../../src/lib/ru/strings.ts');
  const missing = [...uiKeys()].filter(([k]) => !(k in RU_STRINGS));
  for (const [k, files] of missing) console.log(JSON.stringify(k), '<-', [...files].join(', '));
  console.error(`${missing.length} strings without Russian`);
}
