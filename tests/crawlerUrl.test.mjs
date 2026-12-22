// Crawlers must be sent from ?clang= / ?tab= duplicates to the clean page URL.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crawlerCleanSearch } from '../src/lib/crawlerUrl.ts';

test('strips the language and tab parameters', () => {
  assert.equal(crawlerCleanSearch('/cars/jaecoo/jaecoo5', '?clang=1'), '');
  assert.equal(crawlerCleanSearch('/', '?clang=1'), '');
  assert.equal(crawlerCleanSearch('/cars/toyota/land-cruiser/2024', '?tab=recalls'), '');
  assert.equal(crawlerCleanSearch('/cars/toyota/land-cruiser', '?clang=1&tab=recalls'), '');
});

test('keeps the other parameters', () => {
  assert.equal(crawlerCleanSearch('/news', '?page=2&clang=1'), '?page=2');
});

test('null when there is nothing to strip, so a clean URL never redirects to itself', () => {
  assert.equal(crawlerCleanSearch('/cars/jaecoo/jaecoo5', ''), null);
  assert.equal(crawlerCleanSearch('/news', '?page=2'), null);
  assert.equal(crawlerCleanSearch('/admin', '?tab=contact'), null);
});
