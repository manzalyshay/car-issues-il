/**
 * GET /api/ar/{uid}/check | /api/ar/{uid}/model.glb | /api/ar/{uid}/model.usdz
 *
 * On-demand AR files for a Sketchfab model in car_3d_models. Nothing is fetched until a
 * visitor taps "View in AR":
 *   - check: whether AR files exist for this model ({ glb, usdz }), from the model's public
 *     metadata (isDownloadable). It runs on every phone visit to a model page, so it must
 *     not use the Download API: that has a quota, and spending it on page views once left
 *     every model without AR. Failures are cached briefly so they do not multiply.
 *   - glb (Android Scene Viewer) / usdz (iOS Quick Look): asks the Sketchfab Download API
 *     for a short-lived link and returns the file from our own origin, so the AR viewers
 *     get a stable URL with the right content type. The file is rescaled on the way to
 *     the car's real length, upright and on the floor (src/lib/arScale.ts).
 * Files and check results are kept in the edge Cache API. Scaled files are also stored in
 * R2 (ar-models/ in the Worker's existing bucket), so after the first download a model is
 * served from R2 everywhere and never needs Sketchfab (or its download quota) again.
 * Needs the SKETCHFAB_TOKEN Worker secret (a Sketchfab API token).
 */
import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { dbFirst } from '@/lib/db';
import { carLengthForCategory, computeFit, fetchGlbJson, scaleGlbStream, scaleUsdz } from '@/lib/arScale';

export const dynamic = 'force-dynamic';

const UID_RE = /^[0-9a-f]{32}$/;
const CONTENT_TYPES = { glb: 'model/gltf-binary', usdz: 'model/vnd.usdz+zip' } as const;
type ArFormat = keyof typeof CONTENT_TYPES;
type DownloadLinks = Partial<Record<string, { url: string; size?: number }>>;

const FILE_TTL_S = 30 * 24 * 3600;
const CHECK_TTL_S = 7 * 24 * 3600;
const CHECK_FAIL_TTL_S = 10 * 60;
// While Sketchfab answers 429 (download quota used up) the button is hidden. Downloads are
// tested again at most once per QUOTA_TTL_S per edge location, so the check costs almost
// nothing from the quota.
const QUOTA_TTL_S = 15 * 60;
const QUOTA_KEY = new Request('https://ar-cache.carissues.internal/quota-v1');
const BROWSER_CHECK_TTL_S = 5 * 60;

// Minimal R2 types (the project does not pull in @cloudflare/workers-types).
interface R2Object { body: ReadableStream<Uint8Array>; size: number }
interface R2Bucket {
  get(key: string): Promise<R2Object | null>;
  head(key: string): Promise<unknown | null>;
  put(key: string, value: ArrayBuffer | Uint8Array, opts?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
}

function arBucket(): R2Bucket | null {
  try {
    return (getCloudflareContext().env as unknown as { NEXT_INC_CACHE_R2_BUCKET?: R2Bucket }).NEXT_INC_CACHE_R2_BUCKET ?? null;
  } catch { return null; }
}
const r2Key = (uid: string, f: ArFormat) => `ar-models/v2/${uid}.${f}`;

function edgeCache(): Cache | null {
  return typeof caches !== 'undefined' && 'default' in caches
    ? (caches as unknown as { default: Cache }).default
    : null;
}

function waitUntil(p: Promise<unknown>) {
  try { getCloudflareContext().ctx.waitUntil(p); } catch { /* next dev: let it run */ }
}

// Sketchfab's API and file storage sometimes fail a request that works a moment later
// (rate limits, timeouts, 5xx), so every call to them gets a few tries with backoff.
const ATTEMPTS = 3;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const backoff = (attempt: number) => 400 * 2 ** attempt; // 400 ms, 800 ms

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await fn(); } catch (err) {
      if (attempt >= ATTEMPTS - 1) throw err;
      await sleep(backoff(attempt));
    }
  }
}

// Last Download API failure, reported in the "try again" reply so it can be diagnosed
// from outside (status code only, nothing secret).
let lastDownloadError = '';
let lastDownloadStatus = 0;

/** Download links, {} when Sketchfab says the model is not downloadable, null when unknown. */
async function getDownloadLinks(uid: string, attempts = ATTEMPTS): Promise<DownloadLinks | null> {
  const token = process.env.SKETCHFAB_TOKEN;
  lastDownloadStatus = 0;
  if (!token) { lastDownloadError = 'no SKETCHFAB_TOKEN'; return null; }
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt) await sleep(backoff(attempt - 1));
    try {
      const res = await fetch(`https://api.sketchfab.com/v3/models/${uid}/download`, {
        headers: { Authorization: `Token ${token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      });
      if (res.status === 403 || res.status === 404) return {}; // a real "not downloadable"
      if (res.ok) return await res.json() as DownloadLinks;
      lastDownloadError = `Sketchfab download API ${res.status}${res.headers.get('Retry-After') ? `, Retry-After ${res.headers.get('Retry-After')}` : ''}`;
      lastDownloadStatus = res.status;
      console.warn(lastDownloadError, uid);
      if (res.status === 429) return null; // quota used up: retrying only spends more
      // 5xx: wait as asked (if short) and try again.
      const retryAfter = Number(res.headers.get('Retry-After'));
      if (retryAfter > 0 && retryAfter <= 3) await sleep(retryAfter * 1000);
    } catch (err) { lastDownloadError = `Sketchfab download API: ${(err as Error).name}`; }
  }
  return null; // still failing: unknown, not "not downloadable"
}

/** true/false from the model's public metadata (no token, no download quota), null when unknown. */
async function isDownloadable(uid: string): Promise<boolean | null> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (attempt) await sleep(backoff(attempt - 1));
    try {
      const res = await fetch(`https://api.sketchfab.com/v3/models/${uid}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      });
      if (res.status === 404) return false;
      if (res.ok) return !!(await res.json() as { isDownloadable?: boolean }).isDownloadable;
      console.warn('Sketchfab model API', uid, res.status);
    } catch { /* network error or timeout: try again */ }
  }
  return null;
}

async function setQuota(cache: Cache | null, state: 'blocked' | 'ok', ttl = QUOTA_TTL_S) {
  if (!cache) return;
  await cache.put(QUOTA_KEY, new Response(state, { headers: { 'Cache-Control': `public, max-age=${ttl}` } }));
}

/** Whether Sketchfab downloads are blocked by the quota; tests with one call when unknown. */
async function downloadsBlocked(cache: Cache | null, uid: string): Promise<boolean> {
  const hit = await cache?.match(QUOTA_KEY);
  if (hit) return (await hit.text()) === 'blocked';
  const links = await getDownloadLinks(uid, 1).catch(() => null);
  const blocked = links === null && lastDownloadStatus === 429;
  // A failure other than 429 does not hide the button; it is tested again sooner.
  waitUntil(setQuota(cache, blocked ? 'blocked' : 'ok', links === null && !blocked ? CHECK_FAIL_TTL_S : QUOTA_TTL_S));
  return blocked;
}

function tryAgain(message: string) {
  return NextResponse.json({ error: message }, { status: 503, headers: { 'Retry-After': '2', 'Cache-Control': 'no-store' } });
}

// The file part ends in .glb / .usdz because AR viewers (Quick Look in particular) go by it.
// stored: whether our R2 copy of the GLB exists, so the page can show the model from our
// own storage instead of the Sketchfab embed (an R2 HEAD; no Sketchfab call, no quota).
const FILE_FORMATS: Record<string, 'check' | 'stored' | ArFormat> = {
  check: 'check', stored: 'stored', 'model.glb': 'glb', 'model.usdz': 'usdz',
};

export async function GET(_req: NextRequest, { params }: { params: Promise<{ uid: string; file: string }> }) {
  const { uid, file } = await params;
  const format = Object.hasOwn(FILE_FORMATS, file) ? FILE_FORMATS[file] : null;
  if (!UID_RE.test(uid) || !format) {
    return NextResponse.json({ error: 'bad request' }, { status: 400 });
  }

  // Only serve models this site shows, so the route is not an open Sketchfab proxy. The
  // car's body type sets the real-world length the AR files are scaled to.
  let known: { category: string | null; author: string | null } | null;
  try {
    known = await withRetry(() => dbFirst<{ category: string | null; author: string | null }>(
      `SELECT m.category AS category, t.sketchfab_author AS author FROM car_3d_models t
       LEFT JOIN car_models m ON m.make_slug = t.make_slug AND m.slug = t.model_slug
       WHERE t.sketchfab_uid = ? AND t.hidden IS NOT 1 LIMIT 1`, uid,
    ));
  } catch {
    return tryAgain('database unavailable, try again');
  }
  if (!known) return NextResponse.json({ error: 'not found' }, { status: 404 });

  if (format === 'stored') {
    const head = await arBucket()?.head(r2Key(uid, 'glb')).catch(() => null);
    // The author is shown under the model: the models are CC Attribution.
    return NextResponse.json({ glb: !!head, author: known.author ?? null }, {
      headers: { 'Cache-Control': `public, max-age=${BROWSER_CHECK_TTL_S}` },
    });
  }

  const cache = edgeCache();

  if (format === 'check') {
    // Whether the model is downloadable comes from its metadata, cached for days (check-v3).
    // Sketchfab offers GLB and USDZ for downloadable models; the file routes answer 404 if
    // one is missing after all. An unknown answer is cached for minutes, not days.
    const checkKey = new Request(`https://ar-cache.carissues.internal/check-v3/${uid}`);
    let ok: boolean | null;
    const hit = await cache?.match(checkKey);
    if (hit) {
      ok = (await hit.json() as { glb: boolean }).glb;
    } else {
      ok = await isDownloadable(uid).catch(() => null);
      waitUntil(cache?.put(checkKey, new Response(JSON.stringify({ glb: !!ok, usdz: !!ok }), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${ok === null ? CHECK_FAIL_TTL_S : CHECK_TTL_S}` },
      })) ?? Promise.resolve());
    }
    // Files already cached here or stored in R2 are served without Sketchfab, so the quota
    // does not hide them.
    const bucket = arBucket();
    const isCached = async (f: ArFormat) =>
      !!(await cache?.match(new Request(`https://ar-cache.carissues.internal/v2/${uid}.${f}`))) ||
      !!(await bucket?.head(r2Key(uid, f)).catch(() => null));
    let glb = false, usdz = false;
    if (ok) {
      [glb, usdz] = await Promise.all([isCached('glb'), isCached('usdz')]);
      if (!glb || !usdz) {
        const canDownload = !(await downloadsBlocked(cache, uid));
        glb ||= canDownload; usdz ||= canDownload;
      }
    }
    return NextResponse.json({ glb, usdz }, {
      headers: { 'Cache-Control': `public, max-age=${BROWSER_CHECK_TTL_S}` },
    });
  }

  // v2: files are scaled to real size (v1 were Sketchfab's originals).
  const cacheKey = new Request(`https://ar-cache.carissues.internal/v2/${uid}.${format}`);
  const cached = await cache?.match(cacheKey);
  if (cached) return cached;

  const headers = new Headers({
    'Content-Type': CONTENT_TYPES[format],
    'Cache-Control': `public, max-age=${FILE_TTL_S}, immutable`,
    'Content-Disposition': `inline; filename="${uid}.${format}"`,
    'Access-Control-Allow-Origin': '*',
  });

  // Stored in R2 by an earlier download: serve it and warm this location's cache.
  const bucket = arBucket();
  const stored = await bucket?.get(r2Key(uid, format)).catch(() => null);
  if (stored) {
    const h = new Headers(headers);
    h.set('Content-Length', String(stored.size));
    const [toClient, toCache] = stored.body.tee();
    if (cache) waitUntil(cache.put(cacheKey, new Response(toCache, { headers: h })));
    return new Response(toClient, { headers: h });
  }

  const links = await getDownloadLinks(uid).catch(() => null);
  if (links === null && lastDownloadStatus === 429) waitUntil(setQuota(cache, 'blocked'));
  else if (links) waitUntil(setQuota(cache, 'ok'));

  if (!links) return tryAgain(`Sketchfab did not answer, try again (${lastDownloadError || 'unknown'})`);
  const link = links[format]?.url;
  if (!link) return NextResponse.json({ error: 'AR not available for this model' }, { status: 404 });

  let upstream: Response & { body: ReadableStream<Uint8Array> };
  try {
    upstream = await withRetry(async () => {
      const res = await fetch(link, { signal: AbortSignal.timeout(60000) });
      if (!res.ok || !res.body) throw new Error(`download ${res.status}`);
      return res as Response & { body: ReadableStream<Uint8Array> };
    });
  } catch {
    return tryAgain('download failed, try again');
  }

  const targetLength = carLengthForCategory(known.category);

  let body: ReadableStream<Uint8Array> | Uint8Array<ArrayBuffer>;
  try {
    if (format === 'glb') {
      const scaled = await scaleGlbStream(upstream.body, targetLength);
      body = scaled.stream;
      headers.set('Content-Length', String(scaled.length));
    } else {
      // The USDZ is measured from the GLB's JSON (two small Range reads, not the whole GLB):
      // below /scene/Meshes both files hold the same node tree.
      const glbLink = links?.glb?.url;
      if (!glbLink) throw new Error('no GLB to measure');
      const [usdz, gltf] = await Promise.all([
        upstream.arrayBuffer().then(b => new Uint8Array(b)),
        withRetry(() => fetchGlbJson(glbLink)),
      ]);
      const fit = computeFit(gltf, targetLength);
      if (!fit) throw new Error('could not measure model');
      body = scaleUsdz(usdz, fit);
      headers.set('Content-Length', String(body.length));
    }
  } catch (err) {
    console.error('AR scale failed', uid, format, err);
    return NextResponse.json({ error: 'could not prepare AR file' }, { status: 502 });
  }

  const store = (bytes: Uint8Array | ArrayBuffer) =>
    bucket?.put(r2Key(uid, format), bytes, { httpMetadata: { contentType: CONTENT_TYPES[format] } })
      .catch(err => console.error('AR R2 put failed', uid, format, err));
  if (body instanceof Uint8Array) {
    if (cache) waitUntil(cache.put(cacheKey, new Response(body, { headers })));
    if (bucket) waitUntil(store(body) ?? Promise.resolve());
    return new Response(body, { headers });
  }
  const [toClient, rest] = body.tee();
  const [toCache, toR2] = rest.tee();
  if (cache) waitUntil(cache.put(cacheKey, new Response(toCache, { headers })));
  else toCache.cancel().catch(() => {});
  if (bucket) waitUntil(new Response(toR2).arrayBuffer().then(store));
  else toR2.cancel().catch(() => {});
  return new Response(toClient, { headers });
}
