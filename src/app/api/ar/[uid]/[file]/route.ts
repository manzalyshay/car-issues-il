/**
 * GET /api/ar/{uid}/check | /api/ar/{uid}/model.glb | /api/ar/{uid}/model.usdz
 *
 * On-demand AR files for a Sketchfab model in car_3d_models. Nothing is fetched until a
 * visitor taps "View in AR":
 *   - check: which AR formats Sketchfab offers for this model ({ glb, usdz }). Only
 *     downloadable models have them. Asks for links but does not download any file.
 *   - glb (Android Scene Viewer) / usdz (iOS Quick Look): asks the Sketchfab Download API
 *     for a short-lived link and returns the file from our own origin, so the AR viewers
 *     get a stable URL with the right content type. The file is rescaled on the way to
 *     the car's real length, upright and on the floor (src/lib/arScale.ts).
 * Files and check results are kept in the edge Cache API, so a model is pulled from
 * Sketchfab at most once per edge location while the cache holds it.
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

/** Download links, {} when Sketchfab says the model is not downloadable, null when unknown. */
async function getDownloadLinks(uid: string): Promise<DownloadLinks | null> {
  const token = process.env.SKETCHFAB_TOKEN;
  if (!token) return null;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (attempt) await sleep(backoff(attempt - 1));
    try {
      const res = await fetch(`https://api.sketchfab.com/v3/models/${uid}/download`, {
        headers: { Authorization: `Token ${token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      });
      if (res.status === 403 || res.status === 404) return {}; // a real "not downloadable"
      if (res.ok) return await res.json() as DownloadLinks;
      // 429 / 5xx: wait as asked (if short) and try again.
      const retryAfter = Number(res.headers.get('Retry-After'));
      if (retryAfter > 0 && retryAfter <= 3) await sleep(retryAfter * 1000);
    } catch { /* network error or timeout: try again */ }
  }
  return null; // still failing: unknown, not "not downloadable"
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
  // v2: files are scaled to real size (v1 were Sketchfab's originals).
  const cacheKey = new Request(`https://ar-cache.carissues.internal/v2/${uid}.${format}`);
  const cached = await cache?.match(cacheKey);
  if (cached) return cached;

  const links = await getDownloadLinks(uid).catch(() => null);

  if (format === 'check') {
    const body = JSON.stringify({ glb: !!links?.glb?.url, usdz: !!links?.usdz?.url });
    // A missing token or a Sketchfab hiccup is not cached, only real answers.
    const res = new Response(body, {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': links ? `public, max-age=${CHECK_TTL_S}` : 'no-store',
      },
    });
    if (cache && links) waitUntil(cache.put(cacheKey, res.clone()));
    return res;
  }

  if (!links) return tryAgain('Sketchfab did not answer, try again');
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
  const headers = new Headers({
    'Content-Type': CONTENT_TYPES[format],
    'Cache-Control': `public, max-age=${FILE_TTL_S}, immutable`,
    'Content-Disposition': `inline; filename="${uid}.${format}"`,
    'Access-Control-Allow-Origin': '*',
  });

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

  if (!cache) return new Response(body, { headers });
  if (body instanceof Uint8Array) {
    waitUntil(cache.put(cacheKey, new Response(body, { headers })));
    return new Response(body, { headers });
  }
  const [toClient, toCache] = body.tee();
  waitUntil(cache.put(cacheKey, new Response(toCache, { headers })));
  return new Response(toClient, { headers });
}
