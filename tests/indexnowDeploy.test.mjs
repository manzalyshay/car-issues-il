import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSitemap, fixedPagePath, plan, looksBroken } from '../scripts/indexnow-deploy.mjs';

const host = 'carissues.co.il', B = `https://${host}`;

test('parses urlset and sitemap index entries', () => {
  assert.deepEqual(parseSitemap('<urlset><url>\n<loc>https://x/a?b=1&amp;c=2</loc>\n<lastmod>2026-12-01</lastmod>\n</url><url><loc>https://x/b</loc></url></urlset>'),
    [{ loc: 'https://x/a?b=1&c=2', lastmod: '2026-12-01' }, { loc: 'https://x/b', lastmod: '' }]);
  assert.equal(parseSitemap('<sitemapindex><sitemap><loc>https://x/s.xml</loc></sitemap></sitemapindex>')[0].loc, 'https://x/s.xml');
});

test('maps only fixed pages to paths', () => {
  assert.equal(fixedPagePath('src/app/about/page.tsx'), '/about');
  assert.equal(fixedPagePath('src/app/page.tsx'), '/');
  assert.equal(fixedPagePath('src/app/news/(list)/page.tsx'), '/news');
  assert.equal(fixedPagePath('src/app/cars/[make]/page.tsx'), null);
  assert.equal(fixedPagePath('src/components/Footer.tsx'), null);
});

test('sends new and re-dated pages and nothing unchanged', () => {
  const before = { [`${B}/a`]: '', [`${B}/n`]: '2026-12-01' };
  const now = { [`${B}/a`]: '', [`${B}/n`]: '2026-12-02', [`${B}/new`]: '' };
  assert.deepEqual(plan({ before, now, files: [], host }).send, [`${B}/n`, `${B}/new`]);
});

test('first run sends only fixed pages that are in the sitemap', () => {
  const now = { [B]: '', [`${B}/about`]: '', [`${B}/x`]: '' };
  const files = ['src/app/about/page.tsx', 'src/app/profile/page.tsx', 'src/app/page.tsx'];
  assert.deepEqual(plan({ before: undefined, now, files, host }).send, [`${B}/about`, B]);
});

test('over the cap, compare pages wait and are retried next time', () => {
  const now = { [`${B}/cars/compare/a/b`]: '', [`${B}/cars/a`]: '', [`${B}/old`]: '2' };
  const r = plan({ before: { [`${B}/old`]: '1' }, now, files: [], host, max: 1 });
  assert.equal(r.send.length, 1);
  assert.equal(r.later.at(-1), `${B}/cars/compare/a/b`);
  const again = plan({ before: r.next, now, files: [], host });
  assert.deepEqual(again.send.sort(), r.later.sort());
});

test('an empty or suddenly small sitemap is treated as broken', () => {
  assert.equal(looksBroken(undefined, {}), true);
  assert.equal(looksBroken({ a: '', b: '', c: '' }, { a: '' }), true);
  assert.equal(looksBroken({ a: '' }, { a: '', b: '' }), false);
});
