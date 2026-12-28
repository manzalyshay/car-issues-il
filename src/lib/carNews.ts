/**
 * Car news scraper + AI rewriter.
 * Fetches RSS feeds from global automotive news sources,
 * rewrites articles in Hebrew (Gemini, with Cloudflare Workers AI as the fallback),
 * and stores in D1.
 */
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { dbRun, dbAll } from '@/lib/db';
import { getTranslations } from './textTranslations';
import { parseNewsSegment } from './newsSlug';
import { findNewsImage } from './newsImage';
import { USABLE_IMAGE_SQL } from './newsImageUrl';
import {
  callGemini, callWorkersAi, translateHebrew, recordOutcome, newRunState, WORKERS_AI_MODEL,
  type TranslationStats, type RunState, type AiRun,
} from './newsTranslate';

export interface CarNewsItem {
  /** Russian pages: the English title behind the URL slug, set when title_en/body_en hold Russian. */
  slug_title?: string | null;
  id: string;
  source: string;
  original_url: string;
  title_he: string | null;
  body_he: string | null;
  title_en: string | null;
  body_en: string | null;
  image_url: string | null;
  published_at: string | null;
  created_at: string;
  image_author?: string | null;
  image_license?: string | null;
  image_source_url?: string | null;
}

/** RSS source definitions */
const SOURCES = [
  { key: 'motor1',       url: 'https://www.motor1.com/rss/news/all/',    name: 'Motor1' },
  { key: 'caranddriver', url: 'https://www.caranddriver.com/rss/all.xml/', name: 'Car and Driver' },
];

/** Simple SHA-1 hex using Web Crypto (available in Workers) */
async function urlHash(url: string): Promise<string> {
  const enc = new TextEncoder().encode(url);
  const buf = await crypto.subtle.digest('SHA-1', enc);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

interface RssItem {
  title: string;
  link: string;
  description: string;
  pubDate: string;
  imageUrl: string | null;
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&nbsp;/g, ' ').trim();
}

function parseRss(xml: string): RssItem[] {
  const items: RssItem[] = [];
  const itemBlocks = xml.split(/<item[\s>]/i).slice(1);
  for (const block of itemBlocks) {
    const get = (tag: string) => {
      const m = block.match(new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${tag}>`, 'i'))
        || block.match(new RegExp(`<${tag}[^>]*>([^<]*)<\\/${tag}>`, 'i'));
      return m ? m[1].trim() : '';
    };
    const title = stripHtml(get('title'));
    const link = get('link') || block.match(/https?:\/\/[^\s<>"]+/)?.[0] || '';
    const description = stripHtml(get('description'));
    const pubDate = get('pubDate');
    // Try enclosure or media:content for image
    const imgM = block.match(/enclosure[^>]+url="([^"]+)"/i)
      || block.match(/media:content[^>]+url="([^"]+)"/i)
      || block.match(/media:thumbnail[^>]+url="([^"]+)"/i);
    const imageUrl = imgM ? imgM[1] : null;

    if (title && link) items.push({ title, link: link.trim(), description, pubDate, imageUrl });
  }
  return items;
}

/** Fetches a feed. A failed fetch is reported as an error, not as an empty feed. */
async function fetchRss(url: string): Promise<{ items: RssItem[]; error: string | null }> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CarIssues/1.0)' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { items: [], error: `HTTP ${res.status}` };
    const xml = await res.text();
    return { items: parseRss(xml), error: null };
  } catch (err) {
    return { items: [], error: err instanceof Error ? `${err.name}: ${err.message}` : String(err) };
  }
}

/**
 * Fetch the full article body from the original URL.
 * Extracts <p> paragraphs from the main article container.
 * Returns null on failure so callers can fall back to the RSS description.
 */
async function fetchArticleBody(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return null;

    // Read only the first 200KB to avoid memory issues on long pages
    const reader = res.body?.getReader();
    if (!reader) return null;
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (total < 200_000) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      total += value.length;
    }
    reader.cancel();
    const html = new TextDecoder().decode(
      chunks.reduce((acc, c) => { const n = new Uint8Array(acc.length + c.length); n.set(acc); n.set(c, acc.length); return n; }, new Uint8Array(0))
    );

    return extractArticleText(html);
  } catch {
    return null;
  }
}

/**
 * Extract clean article text from HTML.
 * Tries common article containers, then falls back to all <p> tags.
 */
function extractArticleText(html: string): string | null {
  // Remove script, style, nav, header, footer, aside, figure blocks entirely
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<header[\s\S]*?<\/header>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<aside[\s\S]*?<\/aside>/gi, '')
    .replace(/<figure[\s\S]*?<\/figure>/gi, '');

  // Try to isolate the article body using common class/id patterns
  const articlePatterns = [
    /(<article[^>]*>[\s\S]*?<\/article>)/i,
    /(<div[^>]+class="[^"]*(?:article-body|article__body|story-body|post-body|entry-content|article-content|content-body|single-article|article-text)[^"]*"[^>]*>[\s\S]*?<\/div>)/i,
    /(<div[^>]+id="[^"]*(?:article-body|story-body|post-body|article-content)[^"]*"[^>]*>[\s\S]*?<\/div>)/i,
  ];

  let articleHtml = cleaned;
  for (const pat of articlePatterns) {
    const m = cleaned.match(pat);
    if (m) { articleHtml = m[1]; break; }
  }

  // Extract text from <p> tags
  const paragraphs: string[] = [];
  const pRegex = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let match;
  while ((match = pRegex.exec(articleHtml)) !== null) {
    const text = stripHtml(match[1]).replace(/\s+/g, ' ').trim();
    if (text.length > 40) paragraphs.push(text); // skip very short fragments
  }

  if (!paragraphs.length) return null;

  // Return up to ~3000 chars of article body
  let body = '';
  for (const p of paragraphs) {
    if (body.length + p.length > 3000) break;
    body += p + '\n\n';
  }
  return body.trim() || null;
}

function buildHebrewPrompt(titleEn: string, bodyEn: string): string {
  const source = bodyEn.slice(0, 3000);
  return `You are an Israeli automotive journalist writing for carissues.co.il.

Your job: rewrite the source material below as a proper Hebrew news article in your own words.

Rules:
- Every specific claim (numbers, specs, prices, quotes, names, dates) must come from the source — do not invent them.
- You MAY add well-known, undisputed background context about the car model, brand, or technology to fill out the article (e.g. "Toyota is known for reliability", "the model is in its third generation"). Only add context you are 100% certain is accurate.
- Do NOT speculate about Israeli pricing, local availability, or future plans unless the source says so.
- Brand and model names stay as in the source (Latin letters OK).
- Natural Israeli Hebrew, news tone, no marketing phrases.

Length: 2–4 paragraphs, 200–350 words.

Return ONLY a JSON object (no markdown fences):
{"title": "<Hebrew headline>", "body": "<Hebrew article, paragraphs separated by \\n\\n>"}

Source title: ${titleEn}
Source content: ${source}`;
}

/** env.AI.run from the Workers AI binding (same lookup as src/lib/workersAi.ts), or undefined. */
async function getAiRun(): Promise<AiRun | undefined> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    const ai = (ctx.env as Record<string, unknown>).AI as
      | { run: (model: string, input: unknown) => Promise<unknown> }
      | undefined;
    return ai ? (model, input) => ai.run(model, input) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Rewrite in Hebrew: Gemini first, Workers AI if Gemini fails. Every outcome is
 * recorded in `stats` with its failure reasons. `state` carries the per-run
 * circuit breaker (Gemini skipped after its first 429).
 */
async function rewriteInHebrew(
  titleEn: string,
  bodyEn: string,
  stats?: TranslationStats,
  state?: RunState,
): Promise<{ titleHe: string; bodyHe: string } | null> {
  const prompt = buildHebrewPrompt(titleEn, bodyEn);
  const outcome = await translateHebrew(
    () => callGemini(prompt, { apiKey: process.env.GEMINI_API_KEY }),
    async () => callWorkersAi(prompt, { run: await getAiRun(), model: WORKERS_AI_MODEL }),
    state,
  );
  if (stats) recordOutcome(stats, outcome);
  if (!outcome.ok) console.warn('[carNews] Hebrew rewrite failed', outcome.failures);
  return outcome.ok ? outcome.article : null;
}

export async function ensureNewsTable(): Promise<void> {
  await dbRun(`CREATE TABLE IF NOT EXISTS car_news (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    original_url TEXT NOT NULL UNIQUE,
    title_he TEXT,
    body_he TEXT,
    title_en TEXT,
    body_en TEXT,
    image_url TEXT,
    published_at TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    hidden INTEGER DEFAULT 0
  )`);
  // Index won't fail if already exists (SQLite CREATE INDEX IF NOT EXISTS)
  await dbRun(`CREATE INDEX IF NOT EXISTS car_news_published_at ON car_news(published_at DESC)`).catch(() => {});
  // Add hidden column if table already existed without it
  await dbRun(`ALTER TABLE car_news ADD COLUMN hidden INTEGER DEFAULT 0`).catch(() => {});
  for (const col of ['image_author', 'image_license', 'image_source_url']) {
    await dbRun(`ALTER TABLE car_news ADD COLUMN ${col} TEXT`).catch(() => {});
  }
}

/**
 * Fetch new articles from all sources, rewrite in Hebrew, save to D1.
 * @param maxPerRun Max articles to process (to control AI cost)
 * @returns Number of new articles saved
 */
/** Per-source counts from one refresh run, for the cron run ledger. */
export interface NewsRefreshStats {
  saved: number;
  /** Hebrew rewrite outcomes for the articles saved in this run. */
  translation?: TranslationStats;
  sources: Record<string, { fetched: number; alreadyStored: number; unseen: number; picked: number; error: string | null }>;
}

export async function refreshCarNews(maxPerRun = 15, stats?: NewsRefreshStats, state: RunState = newRunState()): Promise<number> {
  await ensureNewsTable();

  // Load existing IDs to skip already-stored articles
  const existing = await dbAll<{ id: string }>('SELECT id FROM car_news');
  const existingIds = new Set(existing.map(r => r.id));

  // Unseen items per source, in feed order (newest first).
  const perSource: Array<Array<{ source: string; item: RssItem }>> = [];
  for (const source of SOURCES) {
    const { items, error } = await fetchRss(source.url);
    const unseen: Array<{ source: string; item: RssItem }> = [];
    for (const item of items) {
      const id = await urlHash(item.link);
      if (!existingIds.has(id)) unseen.push({ source: source.key, item });
    }
    perSource.push(unseen);
    if (stats) stats.sources[source.key] = { fetched: items.length, alreadyStored: items.length - unseen.length, unseen: unseen.length, picked: 0, error };
  }

  // Alternate between sources (round-robin) so one busy feed can't fill the
  // whole per-run cap and starve the others.
  const toProcess: Array<{ source: string; item: RssItem }> = [];
  for (let i = 0; perSource.some(list => i < list.length); i++) {
    for (const list of perSource) if (i < list.length) toProcess.push(list[i]);
  }

  if (toProcess.length === 0) return 0;

  // Limit per run to control cost
  const batch = toProcess.slice(0, maxPerRun);
  if (stats) for (const { source } of batch) stats.sources[source].picked++;
  let saved = 0;

  for (const { source, item } of batch) {
    const id = await urlHash(item.link);

    // Try to fetch the full article; fall back to RSS description if it fails
    const fullBody = await fetchArticleBody(item.link);
    const articleBody = fullBody ?? item.description;

    const rewritten = await rewriteInHebrew(item.title, articleBody, stats?.translation, state);
    // Source-site photos can't be republished; use a freely licensed Commons photo instead.
    const image = await findNewsImage(item.title).catch(() => null);

    await dbRun(
      `INSERT OR IGNORE INTO car_news (id, source, original_url, title_he, body_he, title_en, body_en, image_url, published_at, image_author, image_license, image_source_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      source,
      item.link,
      rewritten?.titleHe ?? null,
      rewritten?.bodyHe ?? null,
      item.title,
      // Store the full body_en so retranslation also benefits from it
      (articleBody).slice(0, 3000),
      image?.url ?? null,
      item.pubDate ? new Date(item.pubDate).toISOString() : null,
      image?.author ?? null,
      image?.license ?? null,
      image?.sourceUrl ?? null,
    );
    saved++;
  }

  if (stats) stats.saved = saved;
  return saved;
}

/**
 * Attach a licensed photo (Commons, else the catalogue's photo of the same model)
 * to articles that have none or only a source-site photo.
 * @param max Max articles to process per call
 */
export async function fillMissingNewsImages(max = 10): Promise<number> {
  const rows = await dbAll<{ id: string; title_en: string | null }>(
    `SELECT id, title_en FROM car_news
     WHERE (hidden IS NULL OR hidden != 1) AND title_en IS NOT NULL
       AND NOT ${USABLE_IMAGE_SQL}
     ORDER BY published_at DESC LIMIT ?`,
    max,
  );
  let filled = 0;
  for (const row of rows) {
    const image = await findNewsImage(row.title_en).catch(() => null);
    if (!image) continue;
    await dbRun(
      'UPDATE car_news SET image_url = ?, image_author = ?, image_license = ?, image_source_url = ? WHERE id = ?',
      image.url, image.author, image.license, image.sourceUrl, row.id,
    );
    filled++;
  }
  return filled;
}

/** Untranslated articles older than this are left alone: only the latest news gets retried. */
export const RETRY_MAX_AGE_DAYS = 3;

/**
 * Retry translation for recent articles that previously failed (title_he IS NULL),
 * newest first, one call at a time. Only articles stored in the last `maxAgeDays`
 * days are retried, so the old untranslated backlog is not worked through.
 * @param maxRetry Max articles to retry per call
 */
export async function retranslateUntranslated(
  maxRetry = 10, stats?: TranslationStats, state: RunState = newRunState(), maxAgeDays = RETRY_MAX_AGE_DAYS,
): Promise<number> {
  const rows = await dbAll<{ id: string; title_en: string | null; body_en: string | null }>(
    `SELECT id, title_en, body_en FROM car_news
     WHERE (title_he IS NULL OR body_he IS NULL) AND title_en IS NOT NULL AND body_en IS NOT NULL
       AND created_at >= datetime('now', ?)
     ORDER BY published_at DESC LIMIT ?`,
    `-${maxAgeDays} days`, maxRetry,
  );
  let fixed = 0;
  for (const row of rows) {
    if (!row.title_en || !row.body_en) continue;
    const result = await rewriteInHebrew(row.title_en, row.body_en, stats, state);
    if (result) {
      await dbRun(`UPDATE car_news SET title_he=?, body_he=? WHERE id=?`, result.titleHe, result.bodyHe, row.id);
      fixed++;
    }
  }
  return fixed;
}

/**
 * Latest visible articles. Articles without a usable photo are left out unless
 * `includeWithoutImage` is set: they are not listed anywhere on the site.
 */
export async function getLatestNews(
  limit = 20, offset = 0, locale?: string, { includeWithoutImage = false }: { includeWithoutImage?: boolean } = {},
): Promise<CarNewsItem[]> {
  const conditions = ['(hidden IS NULL OR hidden = 0)'];
  if (!includeWithoutImage) conditions.push(USABLE_IMAGE_SQL);
  if (locale === 'he') conditions.push('title_he IS NOT NULL AND body_he IS NOT NULL');
  else if (locale === 'en') conditions.push('title_en IS NOT NULL AND body_en IS NOT NULL');
  const where = `WHERE ${conditions.join(' AND ')}`;
  // Russian pages list only the articles that have a Russian translation.
  if (locale === 'ru') {
    const rows = await localizeNews(await dbAll<CarNewsItem>(
      `SELECT * FROM car_news ${where} AND title_en IS NOT NULL AND body_en IS NOT NULL ORDER BY published_at DESC LIMIT 300`,
    ), 'ru');
    return rows.filter((r) => r.slug_title).slice(offset, offset + limit);
  }
  return dbAll<CarNewsItem>(
    `SELECT * FROM car_news ${where} ORDER BY published_at DESC LIMIT ? OFFSET ?`,
    limit, offset,
  );
}

/**
 * Russian pages read title_en/body_en, so those carry the Russian text; slug_title keeps the
 * English title the article's URL is built from. Untranslated articles are returned as they are.
 */
export async function localizeNews(rows: CarNewsItem[], locale: string): Promise<CarNewsItem[]> {
  if (locale !== 'ru') return rows;
  const ru = await getTranslations('ru', rows.flatMap((r) => [r.title_en, r.body_en]));
  return rows.map((r) => {
    const title = ru.get(r.title_en ?? ''), body = ru.get(r.body_en ?? '');
    return title && body ? { ...r, slug_title: r.title_en, title_en: title, body_en: body } : r;
  });
}

export async function getNewsArticle(id: string): Promise<CarNewsItem | null> {
  const rows = await dbAll<CarNewsItem>(`SELECT * FROM car_news WHERE id = ? AND (hidden IS NULL OR hidden = 0) LIMIT 1`, id);
  return rows[0] ?? null;
}

/** Resolve a /news/[id] URL segment (legacy 40-hex hash or `slug-shortid`) to an article. */
export async function getNewsArticleBySegment(segment: string): Promise<CarNewsItem | null> {
  const parsed = parseNewsSegment(segment);
  if (!parsed) return null;
  if ('fullId' in parsed) return getNewsArticle(parsed.fullId);
  // idPrefix is validated hex, so it's safe inside LIKE
  const rows = await dbAll<CarNewsItem>(
    `SELECT * FROM car_news WHERE id LIKE ? AND (hidden IS NULL OR hidden = 0) ORDER BY published_at DESC LIMIT 1`,
    `${parsed.idPrefix}%`,
  );
  return rows[0] ?? null;
}

export async function deleteNewsArticle(id: string): Promise<void> {
  await dbRun(`DELETE FROM car_news WHERE id = ?`, id);
}

export async function hideNewsArticle(id: string): Promise<void> {
  await dbRun(`UPDATE car_news SET hidden = 1 WHERE id = ?`, id);
}
