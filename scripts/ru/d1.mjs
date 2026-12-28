/** D1 access for the scripts in this folder (REST API, CLOUDFLARE_API_TOKEN). */
import { createHash } from 'node:crypto';

const URL_ = 'https://api.cloudflare.com/client/v4/accounts/da4220321e156152ca7f02ca93059557/d1/database/090762ad-b029-4883-b827-9376cdee1ed2/query';

export async function query(sql, params = []) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(URL_, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sql, params }),
    });
    const data = await res.json().catch(() => null);
    if (data?.success) return data.result[0].results;
    if (attempt >= 3 || (res.status < 500 && res.status !== 429)) throw new Error(data?.errors?.[0]?.message ?? `HTTP ${res.status}`);
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
  }
}

/** Same id as textId() in src/lib/r2Store.ts, over the trimmed text. */
export const hash = (s) => createHash('sha1').update(s.trim()).digest('hex');
