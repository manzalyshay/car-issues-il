/**
 * Serves outside images from our own copy, so the site keeps them even if the source
 * deletes, renames or blocks them.
 *
 *   /api/img/upload.wikimedia.org/wikipedia/commons/thumb/a/ab/File.jpg/500px-File.jpg
 *
 * - Wikimedia car photos: stored once in Cloudinary (a compressed 1280px copy), then the
 *   request is redirected to a Cloudinary URL resized and compressed for the asked width
 *   (q_auto, f_auto: WebP/AVIF). We download the photo and send the file itself, because
 *   Wikimedia rate-limits Cloudinary's fetcher. Only two widths are made per photo, to stay inside the
 *   free plan's transformation credits.
 * - Make logos (simpleicons SVG): small, so we keep them in R2 and serve them directly.
 */
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { OWN_IMAGE_HOSTS } from '@/lib/imageSizing';
import { dbFirst } from '@/lib/db';

interface R2ObjectBody { body: ReadableStream<Uint8Array>; httpMetadata?: { contentType?: string } }
interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  head(key: string): Promise<unknown | null>;
  put(key: string, value: ArrayBuffer | string, opts?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
}

const CLOUD = 'leash';
const PRESET = 'leash_upload';     // unsigned preset (also used by review photo uploads)
const PRESET_PREFIX = 'leash/';    // the preset puts every upload under this folder
const STORED_WIDTH = 1280;         // the copy we keep in Cloudinary
const SMALL_WIDTH = 480;           // the only other size we deliver (cards, thumbnails)
// Free plan: 31 credits a month, 1 credit = 1,000 transformations. Each new photo makes up to
// two (one per size), so 400 new photos a day is about 24 credits a month. Photos over the
// day's quota load from Wikimedia as before and are stored on a later day.
const DAILY_NEW_PHOTOS = 400;
const UA = 'CarIssuesImageCache/1.0 (https://carissues.co.il)';
const YEAR = 'public, max-age=31536000, immutable';
// Images never run code, even an SVG logo opened directly.
const IMG_HEADERS = {
  'Cache-Control': YEAR,
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  'X-Content-Type-Options': 'nosniff',
};

function cf() {
  try { return getCloudflareContext(); } catch { return null; }
}

async function sha1(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function safeDecode(s: string) {
  try { return decodeURIComponent(s); } catch { return s; }
}

/** wikipedia/<repo>/[thumb/]<h1>/<h2>/<file>[/<n>px-<file>] -> its parts */
function parseCommons(path: string) {
  const m = path.match(/^wikipedia\/([^/]+)\/(?:thumb\/)?([0-9a-f])\/([0-9a-f]{2})\/([^/]+)(?:\/(\d+)px-[^/]+)?$/);
  if (!m) return null;
  const [, repo, h1, h2, file, px] = m;
  const base = `https://upload.wikimedia.org/wikipedia/${repo}`;
  // Commons renders SVG thumbnails as PNG
  const thumbName = /\.svg$/i.test(file) ? `${file}.png` : file;
  return {
    // One id per file however the URL was encoded ("(1)" vs "%281%29")
    id: `${repo}/${h1}/${h2}/${safeDecode(file)}`,
    width: px ? parseInt(px) : STORED_WIDTH,
    thumb: `${base}/thumb/${h1}/${h2}/${file}/${STORED_WIDTH}px-${thumbName}`,
    original: `${base}/${h1}/${h2}/${file}`,
  };
}

/** Takes one of today's new-photo slots; false when the day's quota is used up. */
async function claimDailySlot(): Promise<boolean> {
  const key = `img-cld-new-${new Date().toISOString().slice(0, 10)}`;
  const row = await dbFirst<{ value: string }>(
    `INSERT INTO cron_state (key, value, updated_at) VALUES (?, '1', datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = CAST(value AS INTEGER) + 1, updated_at = datetime('now')
       WHERE CAST(cron_state.value AS INTEGER) < ?
     RETURNING value`,
    key, DAILY_NEW_PHOTOS,
  ).catch(() => null);
  return !!row;
}

/** Wikimedia rate-limits Cloudinary's own fetcher (429), so we download the photo ourselves. */
async function download(url: string): Promise<Blob | null> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !type.startsWith('image/')) return null;
    const blob = await res.blob();
    return blob.size > 0 && blob.size <= 10 * 1024 * 1024 ? blob : null;  // free plan: 10MB max
  } catch {
    return null;
  }
}

async function uploadToCloudinary(file: Blob, publicId: string): Promise<boolean> {
  const form = new FormData();
  form.append('file', file, 'image');
  form.append('upload_preset', PRESET);
  form.append('public_id', publicId);
  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, {
      method: 'POST', body: form, signal: AbortSignal.timeout(20000),
    });
    // An existing public_id is not overwritten; Cloudinary answers with the stored asset.
    return res.ok;
  } catch {
    return false;
  }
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

  const ctx = cf();
  const bucket = (ctx?.env as unknown as { NEXT_INC_CACHE_R2_BUCKET?: R2Bucket } | undefined)?.NEXT_INC_CACHE_R2_BUCKET ?? null;
  const edge = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  const cacheKey = new Request(new URL(req.url).origin + '/api/img/' + raw);
  const later = (p: Promise<unknown>) => { try { ctx?.ctx.waitUntil(p.catch(() => {})); } catch { /* dev */ } };

  const hit = await edge?.match(cacheKey).catch(() => undefined);
  if (hit) return hit;

  // ---- Wikimedia photo -> Cloudinary ----
  const commons = host.endsWith('wikimedia.org') ? parseCommons(path) : null;
  if (commons) {
    const publicId = `carissues/wm/${await sha1(commons.id)}`;
    const size = commons.width <= SMALL_WIDTH ? SMALL_WIDTH : STORED_WIDTH;
    const target = `https://res.cloudinary.com/${CLOUD}/image/upload/c_limit,w_${size},q_auto,f_auto/${PRESET_PREFIX}${publicId}`;
    const marker = `img-cld/${publicId}`;

    let stored = !!(await bucket?.head(marker).catch(() => null));
    if (!stored) {
      const file = await download(commons.thumb) ?? await download(commons.original);
      // A slot is only taken for a photo we actually have in hand
      if (file && await claimDailySlot()) {
        stored = await uploadToCloudinary(file, publicId);
        if (stored) later(bucket?.put(marker, '1') ?? Promise.resolve());
      }
    }
    if (!stored) {
      // Day's quota used, or Cloudinary unavailable: the source for now (not cached).
      return new Response(null, { status: 302, headers: { Location: `https://${host}/${path}`, 'Cache-Control': 'no-store' } });
    }
    const res = new Response(null, { status: 301, headers: { Location: target, 'Cache-Control': YEAR } });
    if (edge) later(edge.put(cacheKey, res.clone()));
    return res;
  }

  // ---- Logos and anything else: our own copy in R2 ----
  const key = `img/${host}/${path}`;
  const saved = await bucket?.get(key).catch(() => null);
  if (saved) {
    const res = new Response(saved.body, {
      headers: { 'Content-Type': saved.httpMetadata?.contentType ?? 'image/svg+xml', ...IMG_HEADERS },
    });
    if (edge) later(edge.put(cacheKey, res.clone()));
    return res;
  }
  const source = `https://${host}/${path}`;
  let upstream: Response;
  try {
    upstream = await fetch(source, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
  } catch {
    return new Response(null, { status: 302, headers: { Location: source, 'Cache-Control': 'no-store' } });
  }
  const type = upstream.headers.get('content-type') ?? '';
  if (!upstream.ok || !type.startsWith('image/')) {
    return new Response(null, { status: upstream.ok ? 502 : upstream.status });
  }
  const bytes = await upstream.arrayBuffer();
  const res = new Response(bytes, { headers: { 'Content-Type': type, ...IMG_HEADERS } });
  if (bytes.byteLength <= 2 * 1024 * 1024) {
    later(Promise.all([
      bucket?.put(key, bytes, { httpMetadata: { contentType: type } }),
      edge?.put(cacheKey, res.clone()),
    ]));
  }
  return res;
}
