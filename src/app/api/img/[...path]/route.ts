/**
 * Serves outside images (Wikimedia Commons car photos, simpleicons make logos) from our own
 * copy. The first request for an image fetches it from the source and saves it in R2 under
 * img/<host>/<path>; every later request is served from R2, so the site keeps its images
 * even if the source deletes, renames or blocks them.
 *
 *   /api/img/upload.wikimedia.org/wikipedia/commons/thumb/a/ab/File.jpg/500px-File.jpg
 */
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { OWN_IMAGE_HOSTS } from '@/lib/imageSizing';

interface R2ObjectBody { body: ReadableStream<Uint8Array>; httpMetadata?: { contentType?: string } }
interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  put(key: string, value: ArrayBuffer, opts?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
}

const MAX_BYTES = 15 * 1024 * 1024;
// Images never run code, even an SVG logo opened directly.
const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=31536000, immutable',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  'X-Content-Type-Options': 'nosniff',
};

function env() {
  try { return getCloudflareContext(); } catch { return null; }
}

export async function GET(req: Request) {
  // Use the raw path (not the decoded params) so the source's own %-encoding is kept.
  const raw = new URL(req.url).pathname.replace(/^\/api\/img\//, '');
  const slash = raw.indexOf('/');
  const host = slash > 0 ? raw.slice(0, slash) : '';
  const path = slash > 0 ? raw.slice(slash + 1) : '';
  if (!OWN_IMAGE_HOSTS.includes(host) || !path || path.includes('..')) {
    return new Response('Not found', { status: 404 });
  }

  const ctx = env();
  const bucket = (ctx?.env as unknown as { NEXT_INC_CACHE_R2_BUCKET?: R2Bucket } | undefined)?.NEXT_INC_CACHE_R2_BUCKET ?? null;
  const edge = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  const cacheKey = new Request(new URL(req.url).origin + '/api/img/' + raw);
  const key = `img/${host}/${path}`;

  // 1. Edge cache, 2. our R2 copy
  const hit = await edge?.match(cacheKey).catch(() => undefined);
  if (hit) return hit;
  const stored = await bucket?.get(key).catch(() => null);
  if (stored) {
    const res = new Response(stored.body, {
      headers: { 'Content-Type': stored.httpMetadata?.contentType ?? 'image/jpeg', ...CACHE_HEADERS },
    });
    if (edge) ctx?.ctx.waitUntil(edge.put(cacheKey, res.clone()).catch(() => {}));
    return res;
  }

  // 3. First time: fetch from the source and keep a copy
  const source = `https://${host}/${path}`;
  let upstream: Response;
  try {
    upstream = await fetch(source, {
      headers: { 'User-Agent': 'CarIssuesImageCache/1.0 (https://carissues.co.il)' },
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    return Response.redirect(source, 302);
  }
  const type = upstream.headers.get('content-type') ?? '';
  if (!upstream.ok || !type.startsWith('image/')) {
    return new Response(null, { status: upstream.status === 200 ? 502 : upstream.status });
  }
  const bytes = await upstream.arrayBuffer();
  const res = new Response(bytes, { headers: { 'Content-Type': type, ...CACHE_HEADERS } });
  if (bytes.byteLength <= MAX_BYTES && ctx) {
    ctx.ctx.waitUntil(Promise.all([
      bucket?.put(key, bytes, { httpMetadata: { contentType: type } }),
      edge?.put(cacheKey, res.clone()),
    ]).catch(err => console.error('[img] save failed', key, err)));
  }
  return res;
}
