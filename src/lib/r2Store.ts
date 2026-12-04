/**
 * Our own copy of data that comes from outside sources (data.gov.il, NHTSA, AI translation),
 * kept as JSON in the Worker's R2 bucket under store/. Each live answer is saved; when a
 * source fails later, the saved copy is served instead, so the site keeps working without it.
 */
import { getCloudflareContext } from '@opennextjs/cloudflare';

// Minimal R2 types (the project does not pull in @cloudflare/workers-types).
interface R2ObjectBody { text(): Promise<string> }
interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  put(key: string, value: string, opts?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
}

function bucket(): R2Bucket | null {
  try {
    return (getCloudflareContext().env as unknown as { NEXT_INC_CACHE_R2_BUCKET?: R2Bucket }).NEXT_INC_CACHE_R2_BUCKET ?? null;
  } catch {
    return null;
  }
}

/** Keys are made from outside input (plates, model names), so keep only safe characters. */
export function storeKey(...parts: (string | number)[]): string {
  return 'store/' + parts.map(p => String(p).toLowerCase().replace(/[^a-z0-9._-]+/g, '-')).join('/') + '.json';
}

export async function readStored<T>(key: string): Promise<T | null> {
  try {
    const obj = await bucket()?.get(key);
    return obj ? JSON.parse(await obj.text()) as T : null;
  } catch {
    return null;
  }
}

export async function writeStored(key: string, value: unknown): Promise<void> {
  try {
    await bucket()?.put(key, JSON.stringify(value), { httpMetadata: { contentType: 'application/json' } });
  } catch (err) {
    console.error('[store] write failed', key, err);
  }
}

/** Save without making the visitor wait for it. */
export function writeStoredLater(key: string, value: unknown): void {
  const p = writeStored(key, value);
  try { getCloudflareContext().ctx.waitUntil(p); } catch { /* next dev: let it run */ }
}

/** Short stable id for a text key (e.g. a title to translate). */
export async function textId(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
