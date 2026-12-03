/**
 * GET /api/ar/{uid}/check | /api/ar/{uid}/model.glb | /api/ar/{uid}/model.usdz
 *
 * On-demand AR files for a Sketchfab model in car_3d_models. Nothing is fetched until a
 * visitor taps "View in AR":
 *   - check: which AR formats Sketchfab offers for this model ({ glb, usdz }). Only
 *     downloadable models have them. Asks for links but does not download any file.
 *   - glb (Android Scene Viewer) / usdz (iOS Quick Look): asks the Sketchfab Download API
 *     for a short-lived link and streams the file back from our own origin, so the AR
 *     viewers get a stable URL with the right content type.
 * Files and check results are kept in the edge Cache API, so a model is pulled from
 * Sketchfab at most once per edge location while the cache holds it.
 * Needs the SKETCHFAB_TOKEN Worker secret (a Sketchfab API token).
 */
import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { dbFirst } from '@/lib/db';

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

/** Download links, {} when Sketchfab says the model is not downloadable, null when unknown. */
async function getDownloadLinks(uid: string): Promise<DownloadLinks | null> {
  const token = process.env.SKETCHFAB_TOKEN;
  if (!token) return null;
  const res = await fetch(`https://api.sketchfab.com/v3/models/${uid}/download`, {
    headers: { Authorization: `Token ${token}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (res.status === 403 || res.status === 404) return {}; // a real "not downloadable"
  if (!res.ok) return null; // rate limit / outage: unknown
  return res.json() as Promise<DownloadLinks>;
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

  // Only serve models this site shows, so the route is not an open Sketchfab proxy.
  const known = await dbFirst<{ ok: number }>(
    'SELECT 1 AS ok FROM car_3d_models WHERE sketchfab_uid = ? AND hidden IS NOT 1 LIMIT 1', uid,
  ).catch(() => null);
  if (!known) return NextResponse.json({ error: 'not found' }, { status: 404 });

  const cache = edgeCache();
  const cacheKey = new Request(`https://ar-cache.carissues.internal/v1/${uid}.${format}`);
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

  const link = links?.[format]?.url;
  if (!link) return NextResponse.json({ error: 'AR not available for this model' }, { status: 404 });

  const upstream = await fetch(link, { signal: AbortSignal.timeout(60000) });
  if (!upstream.ok || !upstream.body) {
    return NextResponse.json({ error: 'download failed' }, { status: 502 });
  }

  const headers = new Headers({
    'Content-Type': CONTENT_TYPES[format],
    'Cache-Control': `public, max-age=${FILE_TTL_S}, immutable`,
    'Content-Disposition': `inline; filename="${uid}.${format}"`,
    'Access-Control-Allow-Origin': '*',
  });
  const len = upstream.headers.get('Content-Length');
  if (len) headers.set('Content-Length', len);

  if (!cache) return new Response(upstream.body, { headers });
  const [toClient, toCache] = upstream.body.tee();
  waitUntil(cache.put(cacheKey, new Response(toCache, { headers })));
  return new Response(toClient, { headers });
}
