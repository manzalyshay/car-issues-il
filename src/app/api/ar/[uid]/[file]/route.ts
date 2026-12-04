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
 * Cloudinary (raw, ar-models/v2/), so after the first download a model is served from there
 * everywhere and never needs Sketchfab (or its download quota) again. Needs the
 * CLOUDINARY_URL Worker secret (cloudinary://key:secret@cloud); without it nothing is
 * stored. Files over Cloudinary's raw size limit (10 MB on the free plan) are not stored.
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

// ── Cloudinary storage for scaled AR files ─────────────────────────────────
const CLD_MAX_BYTES = 10 * 1024 * 1024; // raw file limit on the free plan
interface Cld { cloud: string; key: string; secret: string }
function cloudinary(): Cld | null {
  const m = /^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/.exec(process.env.CLOUDINARY_URL ?? '');
  return m ? { key: m[1], secret: m[2], cloud: m[3] } : null;
}
const cldPublicId = (uid: string, f: ArFormat) => `ar-models/v2/${uid}.${f}`;
const cldUrl = (c: Cld, uid: string, f: ArFormat) =>
  `https://res.cloudinary.com/${c.cloud}/raw/upload/${cldPublicId(uid, f)}`;

async function sha1Hex(text: string) {
  const d = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function cldUpload(c: Cld, uid: string, f: ArFormat, bytes: Uint8Array) {
  if (bytes.byteLength > CLD_MAX_BYTES) return;
  const params: Record<string, string> = {
    overwrite: 'true', public_id: cldPublicId(uid, f), timestamp: String(Math.floor(Date.now() / 1000)),
  };
  const toSign = Object.keys(params).sort().map(k => `${k}=${params[k]}`).join('&');
  const form = new FormData();
  for (const [k, v] of Object.entries(params)) form.append(k, v);
  form.append('api_key', c.key);
  form.append('signature', await sha1Hex(toSign + c.secret));
  form.append('file', new Blob([bytes as Uint8Array<ArrayBuffer>], { type: CONTENT_TYPES[f] }), `${uid}.${f}`);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${c.cloud}/raw/upload`, { method: 'POST', body: form });
  if (!res.ok) console.error('AR Cloudinary upload failed', uid, f, res.status, (await res.text()).slice(0, 200));
}

/** Whether Cloudinary holds this file; a yes is remembered at the edge for 30 days. */
async function cldHas(c: Cld, cache: Cache | null, uid: string, f: ArFormat) {
  const key = new Request(`https://ar-cache.carissues.internal/cld-v1/${uid}.${f}`);
  if (await cache?.match(key)) return true;
  const res = await fetch(cldUrl(c, uid, f), { method: 'HEAD' }).catch(() => null);
  const has = !!res?.ok;
  if (has && cache) waitUntil(cache.put(key, new Response('1', { headers: { 'Cache-Control': `public, max-age=${FILE_TTL_S}` } })));
  return has;
}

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
const FILE_FORMATS: Record<string, 'check' | ArFormat> = {
  check: 'check', 'model.glb': 'glb', 'model.usdz': 'usdz',
};

export async function GET(_req: NextRequest, { params }: { params: Promise<{ uid: string; file: string }> }) {
  const { uid, file } = await params;
  const format = Object.hasOwn(FILE_FORMATS, file) ? FILE_FORMATS[file] : null;
  if (!UID_RE.test(uid) || !format) {
    return NextResponse.json({ error: 'bad request' }, { status: 400 });
  }

  // Only serve models this site shows, so the route is not an open Sketchfab proxy. The
  // car's body type sets the real-world length the AR files are scaled to.
  let known: { category: string | null } | null;
  try {
    known = await withRetry(() => dbFirst<{ category: string | null }>(
      `SELECT m.category AS category FROM car_3d_models t
       LEFT JOIN car_models m ON m.make_slug = t.make_slug AND m.slug = t.model_slug
       WHERE t.sketchfab_uid = ? AND t.hidden IS NOT 1 LIMIT 1`, uid,
    ));
  } catch {
    return tryAgain('database unavailable, try again');
  }
  if (!known) return NextResponse.json({ error: 'not found' }, { status: 404 });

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
    // Files already cached here or stored in Cloudinary are served without Sketchfab, so the
    // quota does not hide them. Cloudinary is asked only while downloads are blocked.
    const cld = cloudinary();
    const edgeHas = async (f: ArFormat) =>
      !!(await cache?.match(new Request(`https://ar-cache.carissues.internal/v2/${uid}.${f}`)));
    let glb = false, usdz = false;
    if (ok) {
      [glb, usdz] = await Promise.all([edgeHas('glb'), edgeHas('usdz')]);
      if (!glb || !usdz) {
        if (!(await downloadsBlocked(cache, uid))) {
          glb = usdz = true;
        } else if (cld) {
          [glb, usdz] = await Promise.all([
            glb || cldHas(cld, cache, uid, 'glb'), usdz || cldHas(cld, cache, uid, 'usdz'),
          ]);
        }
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

  // Stored in Cloudinary by an earlier download: serve it and warm this location's cache.
  const cld = cloudinary();
  const stored = cld ? await fetch(cldUrl(cld, uid, format)).catch(() => null) : null;
  if (stored?.ok && stored.body) {
    const h = new Headers(headers);
    const len = stored.headers.get('Content-Length');
    if (len) h.set('Content-Length', len);
    const [toClient, toCache] = stored.body.tee();
    if (cache) waitUntil(cache.put(cacheKey, new Response(toCache, { headers: h })));
    else toCache.cancel().catch(() => {});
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

  const store = (bytes: Uint8Array) => cld
    ? cldUpload(cld, uid, format, bytes).catch(err => console.error('AR Cloudinary upload failed', uid, format, err))
    : Promise.resolve();
  if (body instanceof Uint8Array) {
    if (cache) waitUntil(cache.put(cacheKey, new Response(body, { headers })));
    waitUntil(store(body));
    return new Response(body, { headers });
  }
  const [toClient, rest] = body.tee();
  const [toCache, toStore] = rest.tee();
  if (cache) waitUntil(cache.put(cacheKey, new Response(toCache, { headers })));
  else toCache.cancel().catch(() => {});
  if (cld) waitUntil(new Response(toStore).arrayBuffer().then(b => store(new Uint8Array(b))));
  else toStore.cancel().catch(() => {});
  return new Response(toClient, { headers });
}
