/**
 * Runs after every deploy (.github/workflows/deploy-cf.yml) and tells IndexNow
 * (Bing, Yandex, Naver, …) about pages that changed since the previous deploy:
 *   - URLs that are new in the sitemaps, or whose lastmod changed, compared with a saved snapshot
 *   - fixed pages (src/app/about/page.tsx → /about) whose own file changed in this push
 * It never sends the whole sitemap: IndexNow rate-limits sites that resubmit unchanged pages.
 * With no snapshot (first run) it saves one and sends only fixed pages.
 *
 *   node scripts/indexnow-deploy.mjs --snapshot <file> [--files <changed-files.txt>] [--dry-run]
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const KEY = '8201965612f7fe1c62dfa112a6909f61'; // public by design: served as /<KEY>.txt
export const HOSTS = {
  'carissues.co.il': ['/sitemap.xml', '/sitemaps/ru.xml'],
  'en.carissues.co.il': ['/sitemap.xml'],
};
export const MAX_PER_HOST = 2000;

const unescapeXml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** [{ loc, lastmod }] from a urlset or a sitemap index. */
export function parseSitemap(xml) {
  return [...xml.matchAll(/<(url|sitemap)>([\s\S]*?)<\/\1>/g)].map(([, , block]) => ({
    loc: unescapeXml(block.match(/<loc>(.*?)<\/loc>/)?.[1] ?? ''),
    lastmod: block.match(/<lastmod>(.*?)<\/lastmod>/)?.[1] ?? '',
  })).filter((e) => e.loc);
}

/** src/app/about/page.tsx → /about. Routes with [params] or private pages → null. */
export function fixedPagePath(file) {
  const m = file.match(/^src\/app\/(?:(.*)\/)?page\.tsx$/);
  if (!m) return null;
  const parts = (m[1] ?? '').split('/').filter((p) => p && !/^\(.*\)$/.test(p));
  return parts.some((p) => p.includes('[')) ? null : '/' + parts.join('/');
}

/** New or re-dated URLs, compare pages last, capped. `next` keeps unsent ones as they were so the next deploy retries them. */
export function plan({ before, now, files, host, max = MAX_PER_HOST }) {
  const changed = new Set();
  if (before) for (const [url, lastmod] of Object.entries(now)) if (before[url] !== lastmod) changed.add(url);
  for (const f of files) {
    const p = fixedPagePath(f);
    if (!p) continue;
    const url = p === '/' ? `https://${host}` : `https://${host}${p}`;
    if (url in now) changed.add(url); // only public, indexable pages are in the sitemap
  }
  const list = [...changed].sort((a, b) => a.includes('/compare/') - b.includes('/compare/'));
  const send = list.slice(0, max), later = list.slice(max);
  const next = { ...now };
  for (const url of later) { if (before && url in before) next[url] = before[url]; else delete next[url]; }
  return { send, later, next };
}

/** A sitemap that lost over 20% of its pages is a failed database read, not a real change. */
export const looksBroken = (before, now) =>
  Object.keys(now).length === 0 || (!!before && Object.keys(now).length < Object.keys(before).length * 0.8);

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${url} answered HTTP ${res.status}`);
  return res.text();
}

async function readHost(host) {
  const urls = {};
  for (const path of HOSTS[host]) {
    const xml = await get(`https://${host}${path}`);
    const entries = parseSitemap(xml);
    const isIndex = xml.includes('<sitemapindex');
    const pages = isIndex ? (await Promise.all(entries.map((e) => get(e.loc)))).flatMap(parseSitemap) : entries;
    for (const p of pages) if (new URL(p.loc).hostname === host) urls[p.loc] = p.lastmod;
  }
  return urls;
}

async function submit(host, urlList) {
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host, key: KEY, keyLocation: `https://${host}/${KEY}.txt`, urlList }),
    signal: AbortSignal.timeout(60_000),
  });
  if (res.status !== 200 && res.status !== 202) throw new Error(`IndexNow answered HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.status;
}

async function main() {
  const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
  const dryRun = process.argv.includes('--dry-run');
  const file = arg('--snapshot');
  if (!file) throw new Error('--snapshot <file> is required');
  const snapshot = await readFile(file, 'utf8').then(JSON.parse).catch(() => ({}));
  const files = arg('--files') ? (await readFile(arg('--files'), 'utf8')).split('\n').filter(Boolean) : [];
  let failed = false;

  for (const host of Object.keys(HOSTS)) {
    try {
      const before = snapshot[host];
      const now = await readHost(host);
      if (looksBroken(before, now)) throw new Error(`sitemap has only ${Object.keys(now).length} pages; keeping the previous snapshot`);
      const { send, later, next } = plan({ before, now, files, host });
      console.log(`${host}: ${Object.keys(now).length} pages in the sitemaps, ${before ? '' : 'no earlier snapshot, '}${send.length} to send${later.length ? `, ${later.length} left for the next deploy` : ''}`);
      send.slice(0, 50).forEach((u) => console.log('  ' + u));
      if (send.length > 50) console.log(`  … and ${send.length - 50} more`);
      if (!dryRun) {
        if (send.length) console.log(`  IndexNow: HTTP ${await submit(host, send)}`);
        snapshot[host] = next;
      }
    } catch (e) {
      failed = true;
      console.log(`::warning::IndexNow, ${host}: ${e.message}`);
    }
  }
  if (!dryRun) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(snapshot));
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
