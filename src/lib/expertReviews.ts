import { randomUUID as _uuid } from 'crypto';
/**
 * User Review Aggregator
 *
 * Pulls REAL USER reviews from Reddit and Israeli car forums (not corporate articles).
 * Uses Google Gemini (free tier) to write an original Hebrew summary - never copies text.
 * Every summary links back to the original source thread.
 *
 * Sources:
 *  - Reddit JSON API  (free, no key needed)
 *  - Tapuz.co.il forum search (public HTML)
 *  - One.co.il forum search (public HTML)
 *
 * Legal:
 *  - Only read post titles + first ~300 chars of public forum posts
 *  - Gemini rewrites everything in new text
 *  - Full source attribution with link is always shown
 */

import { cache } from 'react';
import { dbAll, dbFirst, dbRun } from './db';
import { getRuMap } from './textTranslations';
import { kmPerL, litresPer100ToKmPerLitreHe } from './specSummary';
import { getMakeBySlug, getModelBySlug } from '@/lib/carsDb';
import { getCloudflareContext } from '@opennextjs/cloudflare';

const MISTRAL_URL = 'https://api.mistral.ai/v1/chat/completions';

export interface SourceBreakdown {
  source: string;       // e.g. "KBB Consumer Reviews"
  flag: string;         // "🇮🇱" | "🌍"
  postCount: number;
  score: number | null;
  summary: string;
}

export interface ExpertReview {
  id: string;
  makeSlug: string;
  modelSlug: string;
  year: number | null;         // null = general model summary
  sourceName: string;
  sourceUrl: string;
  originalTitle: string;
  summaryHe: string;           // legacy / fallback summary
  localSummaryHe: string | null;
  globalSummaryHe: string | null;
  localScore: number | null;
  globalScore: number | null;
  topScore: number | null;
  pros: string[];
  cons: string[];
  prosEn: string[];
  consEn: string[];
  /** Russian pros/cons (pros_ru/cons_ru); empty when not translated yet */
  prosRu?: string[];
  consRu?: string[];
  localSummaryEn: string | null;
  globalSummaryEn: string | null;
  summaryEn: string | null;
  localPostCount: number;
  globalPostCount: number;
  sourcesBreakdown: SourceBreakdown[];
  scrapedAt: string;
  // New fields from batch data
  sourcesList: { title: string; url: string }[];
  safetyHe: string | null;
  techComfortHe: string | null;
  whoForHe: string | null;
  recallsIlCount: number | null;
  recallsNhtsaCount: number | null;
  priceFromIls: number | null;
  recallsIlText: string | null;
  recallsNhtsaText: string | null;
  chipsJson: ReviewChips | null;
  /** English translation of chipsJson (same keys); null until translated. */
  chipsJsonEn?: ReviewChips | null;
  prosConsNote: string | null;
  curatedModelData: CuratedModelData | null;
}

export interface ReviewChips {
  who_for_chip: string | null;
  safety_chip: string | null;
  main_strength_chip: string | null;
  main_weakness_chip: string | null;
}

export interface CuratedModelData {
  summary_short?: string | null;
  summary_integrated?: string | null;
  consumption?: { text?: string | null; figures?: { value: number; unit: string }[] } | null;
  trunk?: string | null;
  price_note?: string | null;
  on_sale_il?: boolean;
  price_from_ils?: number;
  price_year?: number;
  status_note?: string | null;
  sources?: { name: string; url: string }[];
  [key: string]: unknown;
}

export interface UserPost {
  title: string;
  url: string;
  sourceName: string;
  snippet: string;     // First ~300 chars only - never full post
  score?: number;      // Upvotes / relevance
  reviewYear?: number; // Year the review/complaint was written
}



// ── Tapuz.co.il - XenForo cars forum (node 451, forum "מכוניות") ──────────────
// Strategy:
//   1. POST XenForo search with CSRF (requires fresh session token)
//   2. Fallback: scan RSS feed and filter by title keyword
//   For matched thread URLs, fetch and extract div.bbWrapper text from posts.

async function fetchTapuzThreadPosts(threadUrl: string, maxPosts = 5): Promise<string[]> {
  try {
    const res = await fetch(threadUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept-Language': 'he-IL,he;q=0.9' },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const snippets: string[] = [];
    // Each post body: <div class="bbWrapper">...</div>
    const re = /<div class="bbWrapper">([\s\S]*?)<\/div>\s*(?:\s*<div|<\/article)/gi;
    let m;
    while ((m = re.exec(html)) !== null && snippets.length < maxPosts) {
      const text = m[1]
        .replace(/<blockquote[\s\S]*?<\/blockquote>/gi, '') // strip quotes
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&#\d+;/g, '')
        .replace(/\s+/g, ' ').trim();
      if (text.length > 30) snippets.push(text.slice(0, 400));
    }
    return snippets;
  } catch { return []; }
}

async function searchTapuz(makeHe: string, modelHe: string, year?: number): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  const keyword = year ? `${makeHe} ${modelHe} ${year}` : `${makeHe} ${modelHe}`;
  const modelKeywords = [makeHe, modelHe, ...(year ? [String(year)] : [])];

  const threadUrls: { title: string; url: string }[] = [];

  // ── Step 1: XenForo POST search (get CSRF from search page first) ────────────
  try {
    const formRes = await fetch('https://www.tapuz.co.il/search/', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept-Language': 'he-IL,he;q=0.9' },
      signal: AbortSignal.timeout(10000),
    });
    if (formRes.ok) {
      const formHtml = await formRes.text();
      const csrfMatch = formHtml.match(/name="_xfToken"\s+value="([^"]+)"/);
      const cookies = formRes.headers.get('set-cookie') ?? '';
      if (csrfMatch) {
        const csrf = csrfMatch[1];
        const body = new URLSearchParams({
          keywords: keyword,
          'c[node][]': '451',
          'c[title_only]': '1',
          order: 'date',
          _xfToken: csrf,
        });
        const searchRes = await fetch('https://www.tapuz.co.il/search/search', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
            'Accept-Language': 'he-IL,he;q=0.9',
            'Referer': 'https://www.tapuz.co.il/search/',
            'Cookie': cookies,
          },
          body: body.toString(),
          signal: AbortSignal.timeout(12000),
        });
        if (searchRes.ok) {
          const html = await searchRes.text();
          // XenForo search results: <a href="/threads/..."><em>...</em> title text</a>
          const re = /href="(\/threads\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
          let m;
          while ((m = re.exec(html)) !== null && threadUrls.length < 6) {
            const title = m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#\d+;/g, '').replace(/\s+/g, ' ').trim();
            if (title.length < 5) continue;
            threadUrls.push({ title, url: `https://www.tapuz.co.il${m[1]}` });
          }
        }
      }
    }
  } catch { /* fall through to RSS */ }

  // ── Step 2: RSS fallback - scan recent threads, filter by keyword ────────────
  if (threadUrls.length === 0) {
    try {
      const rssRes = await fetch('https://www.tapuz.co.il/forums/%D7%9E%D7%9B%D7%95%D7%A0%D7%99%D7%95%D7%AA.451/index.rss', {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept-Language': 'he-IL,he;q=0.9' },
        signal: AbortSignal.timeout(10000),
      });
      if (rssRes.ok) {
        const xml = await rssRes.text();
        const itemRe = /<item>([\s\S]*?)<\/item>/gi;
        let im;
        while ((im = itemRe.exec(xml)) !== null && threadUrls.length < 8) {
          const item = im[1];
          const titleM = item.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
          const linkM  = item.match(/<link>(https?[^<]+)<\/link>/i);
          if (!titleM || !linkM) continue;
          const title = titleM[1].trim();
          // Only keep threads whose title mentions the model/make
          if (modelKeywords.some(kw => title.includes(kw))) {
            threadUrls.push({ title, url: linkM[1].trim() });
          }
        }
      }
    } catch { /* ignore */ }
  }

  // ── Step 3: Fetch thread content for matched threads ─────────────────────────
  const fetched = await Promise.all(
    threadUrls.slice(0, 4).map(async ({ title, url }) => ({ title, url, snippets: await fetchTapuzThreadPosts(url, 4) }))
  );

  for (const { title, url, snippets } of fetched) {
    if (snippets.length === 0) continue;
    posts.push({
      title,
      url,
      sourceName: 'פורום טפוז מכוניות',
      snippet: snippets.join(' | ').slice(0, 400),
    });
  }

  return posts;
}

// ── drive.co.il (Israeli car magazine - test drives & reviews) ────────────────
async function searchDrive(makeHe: string, modelHe: string, year?: number): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  try {
    const query = encodeURIComponent(year ? `${makeHe} ${modelHe} ${year}` : `${makeHe} ${modelHe}`);
    const res = await fetch(
      `https://www.drive.co.il/?s=${query}`,
      {
        headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'he-IL,he;q=0.9' },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) return posts;
    const html = await res.text();

    // Extract article links and titles from search results
    const articleRe = /<a[^>]+href="(https:\/\/www\.drive\.co\.il\/[^"]+)"[^>]*>\s*<h[23][^>]*>([^<]{10,200})<\/h[23]>/gi;
    const snippetRe = /<p[^>]*>([^<]{40,400})<\/p>/gi;
    const snippets: string[] = [];
    let sm;
    while ((sm = snippetRe.exec(html)) !== null && snippets.length < 6) {
      snippets.push(sm[1].replace(/&[a-z#\d]+;/g, '').trim());
    }

    let m;
    let idx = 0;
    while ((m = articleRe.exec(html)) !== null && posts.length < 5) {
      const title = m[2].replace(/&[a-z#\d]+;/g, '').trim();
      if (!title || title.length < 8) continue;
      posts.push({
        title,
        url: m[1],
        sourceName: 'Drive.co.il מגזין רכב',
        snippet: snippets[idx++] ?? '',
      });
    }
  } catch { /* ignore */ }
  return posts;
}


// ── Facebook public posts (via DuckDuckGo search + og:description) ──────────────
// Finds public Israeli Facebook posts about car models.
// We can't read comments without authentication, but og:description gives the
// post body (first ~200 chars) which is usually an owner sharing their experience.
async function searchFacebook(makeHe: string, modelHe: string, year?: number): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  try {
    const q = year
      ? `facebook.com "${makeHe} ${modelHe}" ${year} חוות דעת`
      : `facebook.com "${makeHe} ${modelHe}" חוות דעת`;
    const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}&kl=il-he`;
    const ddgRes = await fetch(ddgUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 'Accept-Language': 'he-IL,he;q=0.9' },
      signal: AbortSignal.timeout(10000),
    });
    if (!ddgRes.ok) return posts;
    const ddgHtml = await ddgRes.text();

    // Extract Facebook URLs from DDG results (may be URL-encoded)
    const fbUrls: string[] = [];
    const urlRe = /facebook\.com(?:\/|%2F)groups(?:\/|%2F)([0-9]+)(?:\/|%2F)(?:posts|permalink|permalink)(?:\/|%2F)([0-9]+)/gi;
    let m;
    while ((m = urlRe.exec(ddgHtml)) !== null && fbUrls.length < 5) {
      const url = `https://www.facebook.com/groups/${m[1]}/permalink/${m[2]}/`;
      if (!fbUrls.includes(url)) fbUrls.push(url);
    }
    if (fbUrls.length === 0) return posts;

    // Fetch og:description from each Facebook post URL
    const results = await Promise.all(fbUrls.slice(0, 4).map(async (url) => {
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 'Accept-Language': 'he-IL,he;q=0.9' },
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) return null;
        const html = await res.text();
        // Extract og:description - contains the post body (first ~200 chars)
        const descM = html.match(/<meta[^>]+property="og:description"[^>]+content="([^"]{30,500})"/i)
          ?? html.match(/<meta[^>]+content="([^"]{30,500})"[^>]+property="og:description"/i);
        const titleM = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]{5,200})"/i)
          ?? html.match(/<meta[^>]+content="([^"]{5,200})"[^>]+property="og:title"/i);
        if (!descM) return null;
        const snippet = descM[1]
          .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
          .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
          .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
        const title = (titleM?.[1] ?? 'פוסט פייסבוק')
          .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
          .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
          .replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
        // Only keep if contains Hebrew and is relevant
        if (!/[\u05d0-\u05ea]{20}/.test(snippet)) return null;
        return { title: title.slice(0, 120), url, snippet: snippet.slice(0, 350) };
      } catch { return null; }
    }));

    for (const r of results) {
      if (r) posts.push({ ...r, sourceName: 'פייסבוק' });
    }
  } catch { /* ignore */ }
  return posts;
}



// ── icar.co.il (Ynet car reviews - has search + real review text) ─────────────
async function searchIcar(makeHe: string, modelHe: string, year?: number): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  try {
    const query = encodeURIComponent(year ? `${makeHe} ${modelHe} ${year}` : `${makeHe} ${modelHe}`);
    const res = await fetch(
      `https://www.icar.co.il/search/?q=${query}`,
      {
        headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'he-IL,he;q=0.9' },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) return posts;
    const html = await res.text();

    // Each result: <a href="/test_drive/..."><h3>title</h3><p>snippet</p></a>
    // We only want test drive reviews, not news
    const cardRe = /<a[^>]+href="(\/test_drive\/[^"]+)"[^>]*>[\s\S]*?<h[23][^>]*>([^<]{8,200})<\/h[23]>[\s\S]*?<p[^>]*>([^<]{10,400})<\/p>/gi;
    let m;
    while ((m = cardRe.exec(html)) !== null && posts.length < 5) {
      const path   = m[1];
      const title  = m[2].replace(/&[a-z#\d]+;/g, '').trim();
      const snippet = m[3].replace(/&[a-z#\d]+;/g, '').trim();
      if (!title || title.length < 8) continue;
      posts.push({
        title,
        url: `https://www.icar.co.il${path}`,
        sourceName: 'iCar מבחני רכב',
        snippet: snippet.slice(0, 300),
      });
    }
  } catch { /* ignore */ }
  return posts;
}

// ── carzone.co.il (Israeli car site - real driver reviews) ────────────────────
// URL format: /Make/Model/ or /Make/Model/Year/ (capital first letter, English)
async function searchCarzone(makeHe: string, modelHe: string, makeEn: string, modelEn: string, year?: number): Promise<UserPost[]> {
  void makeHe; void modelHe; // Hebrew names not used for URL construction
  const posts: UserPost[] = [];
  // carzone uses Title-Case English: /Toyota/Corolla/2021/
  const makeSlug = makeEn.charAt(0).toUpperCase() + makeEn.slice(1).toLowerCase();
  // Handle multi-word models: "Mercedes-Benz" → "Mercedes-Benz"
  const modelSlug = modelEn.replace(/\s+/g, '-');

  const urls = year
    ? [`https://www.carzone.co.il/${makeSlug}/${modelSlug}/${year}/`, `https://www.carzone.co.il/${makeSlug}/${modelSlug}/`]
    : [`https://www.carzone.co.il/${makeSlug}/${modelSlug}/`];

  const seen = new Set<string>();
  for (const slugUrl of urls) {
    try {
      const res = await fetch(slugUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'he-IL,he;q=0.9' },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) continue;
      const html = await res.text();

      // Extract all reviewBody + datePublished pairs from JSON-LD
      const bodyRe = /"reviewBody":"((?:[^"\\]|\\.)*)"/g;
      const dateRe = /"datePublished":"([^"]+)"/g;
      const bodies: string[] = [];
      const dates: string[] = [];
      let rm;
      while ((rm = bodyRe.exec(html)) !== null) bodies.push(rm[1].replace(/\\n/g, ' ').replace(/\\"/g, '"').replace(/\\u[\da-f]{4}/gi, '').trim());
      while ((rm = dateRe.exec(html)) !== null) dates.push(rm[1]);

      for (let i = 0; i < bodies.length; i++) {
        const body = bodies[i];
        if (!body || body.length < 20) continue;
        const key = body.slice(0, 60);
        if (seen.has(key)) continue;
        seen.add(key);
        const dateStr = dates[i] ?? '';
        const yearMatch = dateStr.match(/\b(20\d{2})\b/);
        const reviewYear = yearMatch ? parseInt(yearMatch[1]) : undefined;
        posts.push({
          title: 'ביקורת גולש ישראלי',
          url: slugUrl,
          sourceName: 'CarZone ביקורות גולשים',
          snippet: body.slice(0, 350),
          reviewYear,
        });
      }
    } catch { /* ignore */ }
  }
  return posts;
}

// ── CarComplaints.com (US car problems database - great for issues site) ──────
// Overview page has complaint links → fetch individual pages for actual text
async function searchCarComplaints(makeEn: string, modelEn: string): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  try {
    const headers   = { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en-US,en;q=0.9' };
    const makeSlug  = makeEn.replace(/\s+/g, '_');
    const modelSlug = modelEn.replace(/\s+/g, '_');
    const baseUrl   = `https://www.carcomplaints.com`;
    const listUrl   = `${baseUrl}/${makeSlug}/${modelSlug}/`;

    const listRes = await fetch(listUrl, { headers, signal: AbortSignal.timeout(10000) });
    if (!listRes.ok) return posts;
    const listHtml = await listRes.text();

    // Extract individual complaint page links (e.g. /Honda/HR-V/2024/engine/stalls.shtml)
    const linkRe = new RegExp(`href="(/${makeSlug}/${modelSlug}/[^"]+\\.shtml)"`, 'gi');
    const links: string[] = [];
    let m;
    while ((m = linkRe.exec(listHtml)) !== null && links.length < 5) {
      const href = m[1];
      if (!links.includes(href)) links.push(href);
    }
    if (links.length === 0) return posts;

    // Fetch complaint pages in parallel and extract text paragraphs
    const pages = await Promise.all(links.map(async (href) => {
      try {
        const res = await fetch(`${baseUrl}${href}`, { headers, signal: AbortSignal.timeout(8000) });
        if (!res.ok) return null;
        return { href, html: await res.text() };
      } catch { return null; }
    }));

    for (const page of pages) {
      if (!page) continue;
      const paras = [...page.html.matchAll(/<p[^>]*>([^<]{80,600})<\/p>/g)]
        .map(p => p[1].trim())
        .filter(p => !p.includes('cookie') && !p.includes('CarComplaints'));
      if (paras.length === 0) continue;
      const snippet = paras.slice(0, 3).join(' ').slice(0, 500);
      const titleMatch = page.href.match(/\/([^/]+)\.shtml$/);
      const title = titleMatch ? titleMatch[1].replace(/_/g, ' ') : `${makeEn} ${modelEn} complaint`;
      const yearMatch = page.href.match(/\/(20\d{2})\//);
      const reviewYear = yearMatch ? parseInt(yearMatch[1]) : undefined;
      posts.push({ title: `${makeEn} ${modelEn}: ${title}`, url: `${baseUrl}${page.href}`, sourceName: 'CarComplaints.com', snippet, reviewYear });
    }
  } catch { /* ignore */ }
  return posts;
}

// ── Scraper proxy (bypasses bot protection on sites like Edmunds) ─────────────
// Set SCRAPER_API_KEY in .env.local to enable (ScraperAPI free tier: 1000 req/month)
// https://www.scraperapi.com/
function scraperUrl(targetUrl: string): string {
  const key = process.env.SCRAPER_API_KEY;
  if (!key) return targetUrl;
  return `https://api.scraperapi.com/?api_key=${key}&url=${encodeURIComponent(targetUrl)}&render=false`;
}

// ── Edmunds consumer reviews ───────────────────────────────────────────────────
async function fetchEdmundsPage(url: string, makeEn: string, modelEn: string, posts: UserPost[]): Promise<void> {
  try {
    const res = await fetch(scraperUrl(url), {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 'Accept-Language': 'en-US,en;q=0.9', 'Accept': 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return;
    const html = await res.text();

    const reviewBodyRe = /"reviewBody"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
    const authorRe     = /"author"\s*:\s*\{[^}]*"name"\s*:\s*"([^"]+)"/g;
    const titleRe      = /"name"\s*:\s*"([^"]{10,120})"/g;
    const dateRe       = /"datePublished"\s*:\s*"([^"]+)"/g;

    const bodies: string[]  = [];
    const authors: string[] = [];
    const titles: string[]  = [];
    const dates: string[]   = [];
    let m;
    while ((m = reviewBodyRe.exec(html)) !== null) bodies.push(m[1].replace(/\\n/g, ' ').replace(/\\"/g, '"').replace(/\\u[\dA-Fa-f]{4}/g, '').trim());
    while ((m = authorRe.exec(html))     !== null) authors.push(m[1]);
    while ((m = titleRe.exec(html))      !== null && titles.length < bodies.length) titles.push(m[1]);
    while ((m = dateRe.exec(html))       !== null) dates.push(m[1]);

    for (let i = 0; i < Math.min(bodies.length, 10); i++) {
      const body = bodies[i];
      if (body.length < 40) continue;
      const author = authors[i] ?? `Reviewer ${i + 1}`;
      const title  = titles[i]  ?? `${makeEn} ${modelEn} - ${author}`;
      const yearMatch = (dates[i] ?? '').match(/\b(20\d{2})\b/);
      const reviewYear = yearMatch ? parseInt(yearMatch[1]) : undefined;
      posts.push({ title, url, sourceName: 'Edmunds Consumer Reviews', snippet: body.slice(0, 500), reviewYear });
    }
  } catch { /* ignore */ }
}

async function searchEdmunds(makeEn: string, modelEn: string, year?: number): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  const makeSlug  = makeEn.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  const modelSlug = modelEn.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  const base = `https://www.edmunds.com/${makeSlug}/${modelSlug}`;

  const currentYear = new Date().getFullYear();
  const targetYear  = year ?? currentYear;
  const years = [...new Set([targetYear, targetYear - 1, targetYear + 1, currentYear])].filter(y => y >= 2015 && y <= currentYear + 1);
  const urls  = [...years.map(y => `${base}/${y}/consumer-reviews/`), `${base}/consumer-reviews/`];

  await Promise.all(urls.map(url => fetchEdmundsPage(url, makeEn, modelEn, posts)));

  const seen = new Set<string>();
  return posts.filter(p => { const k = p.snippet.slice(0, 80); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 15);
}

// ── NHTSA complaints API (US gov - free, no key, no blocking) ─────────────────
// https://api.nhtsa.gov/complaints/complaintsByVehicle?make=honda&model=hr-v&modelYear=2026
async function searchNHTSA(makeEn: string, modelEn: string, year?: number): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  const make  = encodeURIComponent(makeEn);
  // NHTSA uses various model name formats - try with and without hyphens/spaces
  const modelVariants = [...new Set([
    modelEn,
    modelEn.replace(/-/g, ' '),
    modelEn.replace(/-/g, ''),
    modelEn.replace(/\s+/g, '-'),
  ])];

  const currentYear = new Date().getFullYear();
  const years = year
    ? [year, year - 1, year - 2]
    : [currentYear, currentYear - 1, currentYear - 2];

  const results = await Promise.all(
    years.flatMap(y =>
      modelVariants.map(async (mv) => {
        try {
          const url = `https://api.nhtsa.gov/complaints/complaintsByVehicle?make=${make}&model=${encodeURIComponent(mv)}&modelYear=${y}`;
          const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
          if (!res.ok) return [];
          const json = await res.json() as any;
          return (json?.results ?? []) as any[];
        } catch { return []; }
      })
    )
  );

  const seen = new Set<string>();
  for (const batch of results) {
    for (const c of batch) {
      const text = (c.cdescr ?? '').trim();
      if (text.length < 30) continue;
      const key = text.slice(0, 60);
      if (seen.has(key)) continue;
      seen.add(key);
      const component = c.components ? ` [${c.components}]` : '';
      const yearStr   = c.modelYear ? ` ${c.modelYear}` : '';
      posts.push({
        title: `NHTSA complaint${component}: ${makeEn} ${modelEn}${yearStr}`,
        url:   `https://www.nhtsa.gov/vehicle/${encodeURIComponent(makeEn)}/${encodeURIComponent(c.model ?? modelEn)}/${c.modelYear ?? year}/NG`,
        sourceName: 'NHTSA Complaints',
        snippet: text.slice(0, 500),
        reviewYear: c.modelYear ? Number(c.modelYear) : undefined,
      });
      if (posts.length >= 10) break;
    }
    if (posts.length >= 10) break;
  }
  return posts;
}

// ── cars.com consumer reviews ─────────────────────────────────────────────────
async function searchCarsCom(makeEn: string, modelEn: string, year?: number): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  try {
    const makeSlug  = makeEn.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const modelSlug = modelEn.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const yearPart  = year ? `-${year}` : '';
    const url = `https://www.cars.com/research/${makeSlug}-${modelSlug}${yearPart}/consumer-reviews/`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en-US,en;q=0.9' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return posts;
    const html = await res.text();

    // JSON-LD reviewBody + datePublished
    const reviewRe = /"reviewBody"\s*:\s*"([^"]{40,600})"/g;
    const dateRe   = /"datePublished"\s*:\s*"([^"]+)"/g;
    const bodies: string[] = [];
    const dates: string[]  = [];
    let m;
    while ((m = reviewRe.exec(html)) !== null) bodies.push(m[1].replace(/\\n/g, ' ').replace(/\\"/g, '"').trim());
    while ((m = dateRe.exec(html))   !== null) dates.push(m[1]);
    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i];
      if (body.length < 40) continue;
      const yearMatch = (dates[i] ?? '').match(/\b(20\d{2})\b/);
      const reviewYear = yearMatch ? parseInt(yearMatch[1]) : undefined;
      posts.push({ title: `Consumer review: ${makeEn} ${modelEn}`, url, sourceName: 'Cars.com Reviews', snippet: body.slice(0, 300), reviewYear });
    }

    // Fallback: inline review text blocks
    if (posts.length === 0) {
      const blockRe = /class="[^"]*review-content[^"]*"[^>]*>([\s\S]{40,600}?)<\/div>/gi;
      while ((m = blockRe.exec(html)) !== null && posts.length < 3) {
        const text = m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (text.length > 40) posts.push({ title: `Owner review: ${makeEn} ${modelEn}`, url, sourceName: 'Cars.com Reviews', snippet: text.slice(0, 300) });
      }
    }
  } catch { /* ignore */ }
  return posts;
}

// ── AutoExpress.co.uk (UK car magazine with long-term reviews) ─────────────────
async function searchAutoExpress(makeEn: string, modelEn: string): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  try {
    const query = encodeURIComponent(`${makeEn} ${modelEn} review`);
    const res = await fetch(
      `https://www.autoexpress.co.uk/search?q=${query}`,
      {
        headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en-GB,en;q=0.9' },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) return posts;
    const html = await res.text();

    // Extract article links + snippets
    const cardRe = /<a[^>]+href="(https:\/\/www\.autoexpress\.co\.uk\/[^"]+review[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = cardRe.exec(html)) !== null && posts.length < 4) {
      const inner = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (inner.length < 15) continue;
      const titleMatch = /([A-Z][^.!?]{10,120})/.exec(inner);
      const title = titleMatch ? titleMatch[1].trim() : `Review: ${makeEn} ${modelEn}`;
      posts.push({ title, url: m[1], sourceName: 'Auto Express', snippet: inner.slice(0, 300) });
    }
  } catch { /* ignore */ }
  return posts;
}

// ── WhatCar.com (UK buyer reviews) ────────────────────────────────────────────
async function searchWhatCar(makeEn: string, modelEn: string): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  try {
    const makeSlug  = makeEn.toLowerCase().replace(/\s+/g, '-');
    const modelSlug = modelEn.toLowerCase().replace(/\s+/g, '-');
    const url = `https://www.whatcar.com/${makeSlug}/${modelSlug}/review/`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en-GB,en;q=0.9' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return posts;
    const html = await res.text();

    // Extract verdict/summary paragraphs
    const verdictRe = /class="[^"]*(?:verdict|summary|review-body)[^"]*"[^>]*>([\s\S]{40,600}?)<\/(?:div|p)>/gi;
    let m;
    while ((m = verdictRe.exec(html)) !== null && posts.length < 3) {
      const text = m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (text.length > 40) posts.push({ title: `What Car verdict: ${makeEn} ${modelEn}`, url, sourceName: 'What Car?', snippet: text.slice(0, 300) });
    }

    // JSON-LD review body as fallback
    if (posts.length === 0) {
      const reviewRe = /"reviewBody"\s*:\s*"([^"]{40,600})"/g;
      while ((m = reviewRe.exec(html)) !== null && posts.length < 2) {
        const body = m[1].replace(/\\n/g, ' ').trim();
        if (body.length > 40) posts.push({ title: `Buyer review: ${makeEn} ${modelEn}`, url, sourceName: 'What Car?', snippet: body.slice(0, 300) });
      }
    }
  } catch { /* ignore */ }
  return posts;
}

// ── KBB.com consumer reviews (__NEXT_DATA__ JSON - no bot block, clean structure) ─
// URL: kbb.com/{make}/{model}/{year}/consumer-reviews/
// Full review objects are in __NEXT_DATA__ - no JS rendering needed.
async function searchKbb(makeEn: string, modelEn: string, year?: number): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  try {
    const makeSlug  = makeEn.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const modelSlug = modelEn.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const currentYear = new Date().getFullYear();
    const targetYear  = year ?? currentYear;
    // Try target year first, then one year back as fallback
    const years = [...new Set([targetYear, targetYear - 1])];

    for (const y of years) {
      const url = `https://www.kbb.com/${makeSlug}/${modelSlug}/${y}/consumer-reviews/`;
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 'Accept-Language': 'en-US,en;q=0.9' },
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) continue;
        const html = await res.text();

        // Extract __NEXT_DATA__ JSON blob
        const ndMatch = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
        if (!ndMatch) continue;
        const nd = JSON.parse(ndMatch[1]) as any;

        // Reviews live at various nested paths - walk to find the reviews array
        const findReviews = (obj: any, depth = 0): any[] => {
          if (depth > 8 || !obj || typeof obj !== 'object') return [];
          if (Array.isArray(obj)) {
            if (obj.length > 0 && obj[0]?.reviewText) return obj;
            for (const item of obj) { const r = findReviews(item, depth + 1); if (r.length) return r; }
          } else {
            for (const val of Object.values(obj)) { const r = findReviews(val, depth + 1); if (r.length) return r; }
          }
          return [];
        };
        const reviews = findReviews(nd);
        if (reviews.length === 0) continue;

        const seen = new Set<string>();
        for (const r of reviews.slice(0, 10)) {
          const text = (r.reviewText ?? '').trim();
          if (text.length < 30) continue;
          const key = text.slice(0, 60);
          if (seen.has(key)) continue;
          seen.add(key);
          const dateStr = r.submissionDate ?? r.date ?? '';
          const reviewYear = dateStr.match(/\b(20\d{2})\b/)?.[1] ? parseInt(dateStr.match(/\b(20\d{2})\b/)![1]) : undefined;
          posts.push({
            title: r.title ?? `${makeEn} ${modelEn} owner review`,
            url,
            sourceName: 'KBB Consumer Reviews',
            snippet: text.slice(0, 400),
            score: r.ratingOverall ?? r.ratingValue,
            reviewYear,
          });
        }
        if (posts.length > 0) break; // found reviews for this year, stop
      } catch { continue; }
    }
  } catch { /* ignore */ }
  return posts;
}

// ── ZigWheels (Asian market owner reviews - JSON-LD, no blocking) ─────────────
// List page links to individual review pages; each individual page embeds all
// recent reviews in JSON-LD itemReviewed.review[] - so we only need one fetch.
async function searchZigWheels(makeEn: string, modelEn: string): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  try {
    const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept-Language': 'en-US,en;q=0.9' };
    const makeSlug  = makeEn.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const modelSlug = modelEn.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const listUrl   = `https://www.zigwheels.my/new-cars/${makeSlug}/${modelSlug}/user-reviews/`;

    // Step 1: get list page, find first individual review URL
    const listRes = await fetch(listUrl, { headers, signal: AbortSignal.timeout(10000) });
    if (!listRes.ok) return posts;
    const listHtml = await listRes.text();

    const linkRe  = new RegExp(`href="(https://www\\.zigwheels\\.my/new-cars/${makeSlug}/${modelSlug}/user-reviews/[a-z0-9-]+)"`, 'g');
    const reviewUrls: string[] = [];
    let m;
    while ((m = linkRe.exec(listHtml)) !== null && reviewUrls.length < 1) reviewUrls.push(m[1]);
    if (reviewUrls.length === 0) return posts;

    // Step 2: fetch first review page - its JSON-LD has itemReviewed.review[] with all recent reviews
    const revRes = await fetch(reviewUrls[0], { headers, signal: AbortSignal.timeout(10000) });
    if (!revRes.ok) return posts;
    const revHtml = await revRes.text();

    const ldBlocks = [...revHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    for (const [, block] of ldBlocks) {
      try {
        const obj = JSON.parse(block);
        if (obj['@type'] !== 'Review') continue;
        const reviews: any[] = obj?.itemReviewed?.review ?? [];
        for (const r of reviews.slice(0, 12)) {
          const body = (r.reviewBody ?? r.description ?? '').trim();
          if (body.length < 30) continue;
          const title  = r.name ?? `${makeEn} ${modelEn} owner review`;
          const author = r.author?.name ?? 'Owner';
          const date   = r.datePublished ? ` (${r.datePublished})` : '';
          // Give each review a unique URL using its title slug
          const slug   = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          posts.push({
            title:      `${title} - ${author}${date}`,
            url:        `${listUrl}${slug}`,
            sourceName: 'ZigWheels Owner Reviews',
            snippet:    body.slice(0, 500),
            score:      r.reviewRating?.ratingValue ?? undefined,
          });
        }
        break;
      } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
  return posts;
}

async function searchCarExpertAu(makeEn: string, modelEn: string): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  try {
    const q = encodeURIComponent(`${makeEn} ${modelEn} review`);
    const url = `https://www.carexpert.com.au/?s=${q}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en-AU,en;q=0.9' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return posts;
    const html = await res.text();
    const snippetRe = /<(?:p|div)[^>]*class="[^"]*(?:excerpt|summary|entry-summary)[^"]*"[^>]*>([\s\S]{40,500}?)<\/(?:p|div)>/gi;
    let m;
    while ((m = snippetRe.exec(html)) !== null && posts.length < 3) {
      const text = m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (text.length > 40) posts.push({ title: `CarExpert review: ${makeEn} ${modelEn}`, url, sourceName: 'CarExpert AU', snippet: text.slice(0, 300) });
    }
  } catch { /* ignore */ }
  return posts;
}

async function searchCarSalesAu(makeEn: string, modelEn: string): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  try {
    const makeSlug  = makeEn.toLowerCase().replace(/\s+/g, '-');
    const modelSlug = modelEn.toLowerCase().replace(/\s+/g, '-');
    const url = `https://www.carsales.com.au/editorial/search/?q=${encodeURIComponent(`${makeEn} ${modelEn}`)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept-Language': 'en-AU,en;q=0.9' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return posts;
    const html = await res.text();
    const snippetRe = /<(?:p|div)[^>]*class="[^"]*(?:description|summary|excerpt|body)[^"]*"[^>]*>([\s\S]{40,500}?)<\/(?:p|div)>/gi;
    let m;
    while ((m = snippetRe.exec(html)) !== null && posts.length < 3) {
      const text = m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (text.length > 40) posts.push({ title: `Carsales review: ${makeEn} ${modelEn}`, url, sourceName: 'carsales.com.au', snippet: text.slice(0, 300) });
    }
    void makeSlug; void modelSlug; // used in URL construction above
  } catch { /* ignore */ }
  return posts;
}

// ── "No real data" detection ──────────────────────────────────────────────────
// Any of these phrases mean the LLM had nothing real to say - discard the output.
const NO_DATA_PHRASES = [
  'אין מספיק', 'לא הביעו דעות', 'לא ניתן להסיק', 'אין מידע',
  'לא נמצא', 'מידע מוגבל', 'מוגבל ולא', 'אין ביקורות',
  'לא נמצאו', 'לא קיים מידע', 'לא ניתן', 'אין תוצאות',
  'לא נאספו', 'לא ידוע', 'לא נסקר', 'אין די',
  'אזכור כללי', 'ללא פרטים ספציפיים', 'אין ביקורות ספציפיות',
  // Off-topic / irrelevant-post indicators - scraper found unrelated content
  'לא קשורה לרכב', 'לא קשורים לרכב', 'לא מתייחסים לרכב', 'לא מתייחסים לחוויה',
  'סוטים לנושאים', 'נושאים אחרים', 'לא נוגעים לביקורת', 'לא נוגעים לרכב',
  'בצורה הומוריסטית', 'באופן הומוריסטי', 'לא רלוונטי לרכב',
  'אינם מתייחסים', 'אינם דנים ברכב', 'הדיון אינו',
];

function isEmptySummary(s: string | null | undefined): boolean {
  if (!s || s.trim().length < 40) return true;
  return NO_DATA_PHRASES.some((p) => s.includes(p));
}

// Phrases that indicate meta-commentary about reviews/videos rather than actual car traits
const META_PHRASES = [
  'סרטוני ביקורת', 'סרטון ביקורת', 'בסרטון', 'טיפים כלליים', 'ביקורת וידאו',
  'ביקורות וידאו', 'צפייה בסרטון', 'ערוץ יוטיוב', 'יוטיוב', 'ביקורת כללית',
  'תוכן הסרטון', 'מצגת', 'מידע כללי', 'מידע נוסף זמין', 'ראה סרטון',
];

// Wrong Hebrew word usage - "קליטה" (reception) used for AC, lights, etc.
// "קליטה טובה" means radio/cellular reception, not AC performance.
const BAD_HEBREW_PHRASES = [
  'קליטה טובה של מזגן', 'קליטה של מזגן', 'קליטה טובה במזגן',
  'קליטה טובה של תאורה', 'קליטה של תאורה',
];

function filterListItems(items: string[]): string[] {
  return items.filter((item) => {
    const t = item.trim();
    if (t.length < 4) return false;
    if (NO_DATA_PHRASES.some(p => t.includes(p))) return false;
    if (META_PHRASES.some(p => t.includes(p))) return false;
    if (BAD_HEBREW_PHRASES.some(p => t.includes(p))) return false;
    return true;
  });
}

// ── LLM caller - Mistral primary (60 RPM, free, no daily quota), Gemini fallback ──
interface SummarizeOutput {
  summary_he: string;
  score: number;   // 1–10
  pros: string[];
  cons: string[];
}

async function callLlm(prompt: string, temperature: number, defaultScore: number): Promise<SummarizeOutput | null> {
  function parse(text: string): SummarizeOutput | null {
    try {
      const clean = text.replace(/^```[a-z]*\n?/i, '').replace(/```$/i, '').trim();
      const p = JSON.parse(clean) as SummarizeOutput;
      p.score = Math.min(10, Math.max(1, Number(p.score) || defaultScore));
      p.pros = filterListItems(p.pros ?? []);
      p.cons = filterListItems(p.cons ?? []);
      if (!p.summary_he || p.summary_he.trim().length < 20) return null;
      if (isEmptySummary(p.summary_he)) return null;
      // Reject exact repeated consecutive words of 4+ chars (e.g. "שירות שירות")
      if (/(?<!\S)(\p{L}{4,})\s+\1(?!\S)/u.test(p.summary_he)) return null;
      // Reject summaries missing driver-report framing
      const driverPhrases = ['מדווחים', 'מציינים', 'נהגים', 'בעלי הרכב', 'תלונה', 'בעלים', 'משתמשים מציינים', 'לקוחות'];
      if (!driverPhrases.some(ph => p.summary_he.includes(ph))) return null;
      return p;
    } catch { return null; }
  }

  // Primary: Mistral (free, 60 RPM, no daily quota)
  const mistralKey = process.env.MISTRAL_API_KEY;
  if (mistralKey) {
    try {
      const res = await fetch(MISTRAL_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${mistralKey}` },
        body: JSON.stringify({
          model: 'mistral-small-latest',
          messages: [{ role: 'user', content: prompt }],
          temperature,
          max_tokens: 600,
        }),
        signal: AbortSignal.timeout(20000),
      });
      const json = await res.json() as any;
      if (!json?.error && json?.object !== 'error') {
        const result = parse((json?.choices?.[0]?.message?.content ?? '').trim());
        if (result) return result;
      }
    } catch { /* fall through to Gemini */ }
  }

  // Fallback: Gemini (free, 15 RPM, daily quota)
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature, maxOutputTokens: 600 },
        }),
        signal: AbortSignal.timeout(20000),
      });
      const json = await res.json() as any;
      if (!json.error) {
        const result = parse((json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '').trim());
        if (result) return result;
      }
    } catch { /* ignore */ }
  }

  // Last resort: Cloudflare Workers AI (no external key needed)
  try {
    const ctx = await getCloudflareContext({ async: true });
    const ai = (ctx.env as Record<string, unknown>).AI as {
      run: (model: string, opts: unknown) => Promise<Record<string, unknown>>;
    } | undefined;
    if (ai) {
      const result = await ai.run('@cf/meta/llama-4-scout-17b-16e-instruct', {
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 600,
        temperature,
      });
      const raw = typeof result?.response === 'string' ? result.response :
        (result?.choices as Array<{ message?: { content?: string } }>)?.[0]?.message?.content ?? '';
      const parsed = parse(raw.trim());
      if (parsed) return parsed;
    }
  } catch { /* ignore */ }

  return null;
}

// ── Real performance context for prompt enrichment ────────────────────────────
async function buildPerfContext(makeSlug: string, modelSlug: string): Promise<string> {
  try {
    const modelRow = await dbFirst(
      'SELECT category FROM car_models WHERE make_slug = ? AND slug = ?',
      makeSlug, modelSlug,
    ) as { category: string | null } | null;
    const category = modelRow?.category ?? null;

    const m = await dbFirst(`
      SELECT
        AVG(acceleration_0_100) AS accel,
        AVG(top_speed_kmh)      AS speed,
        AVG(fuel_consumption)   AS fuel,
        AVG(torque_nm)          AS torque,
        AVG(curb_weight_kg)     AS weight
      FROM car_trims
      WHERE make_slug = ? AND model_slug = ?
        AND acceleration_0_100 IS NOT NULL
    `, makeSlug, modelSlug) as { accel: number | null; speed: number | null; fuel: number | null; torque: number | null; weight: number | null } | null;

    if (!m || (!m.accel && !m.speed && !m.fuel)) return '';

    let seg: { accel: number | null; speed: number | null; fuel: number | null } | null = null;
    if (category) {
      seg = await dbFirst(`
        SELECT
          AVG(t.acceleration_0_100) AS accel,
          AVG(t.top_speed_kmh)      AS speed,
          AVG(t.fuel_consumption)   AS fuel
        FROM car_trims t
        JOIN car_models cm ON t.make_slug = cm.make_slug AND t.model_slug = cm.slug
        WHERE cm.category = ?
          AND t.acceleration_0_100 IS NOT NULL
          AND NOT (t.make_slug = ? AND t.model_slug = ?)
      `, category, makeSlug, modelSlug) as { accel: number | null; speed: number | null; fuel: number | null } | null;
    }

    const parts: string[] = [];

    if (m.accel) {
      let tag = '';
      if (seg?.accel) {
        const delta = (seg.accel - m.accel) / seg.accel;
        tag = delta > 0.10 ? ' - מהיר מהממוצע בקטגוריה' : delta < -0.10 ? ' - איטי מהממוצע בקטגוריה' : ' - ממוצע לקטגוריה';
      }
      parts.push(`האצה 0-100: ${m.accel.toFixed(1)}s${seg?.accel ? ` (ממוצע קטגוריה: ${seg.accel.toFixed(1)}s${tag})` : tag}`);
    }
    if (m.speed) {
      parts.push(`מהירות מקסימלית: ${Math.round(m.speed)} קמ"ש`);
    }
    if (m.fuel) {
      let tag = '';
      if (seg?.fuel) {
        const delta = (m.fuel - seg.fuel) / seg.fuel;
        tag = delta < -0.10 ? ' - חסכוני מהממוצע' : delta > 0.10 ? ' - גבוה מהממוצע' : ' - ממוצע לקטגוריה';
      }
      parts.push(`צריכת דלק: ${kmPerL(m.fuel)} ק"מ לליטר${seg?.fuel ? ` (ממוצע: ${kmPerL(seg.fuel)}${tag})` : tag}`);
    }
    if (m.torque) parts.push(`מומנט: ${Math.round(m.torque)} Nm`);
    if (m.weight) parts.push(`משקל: ${Math.round(m.weight)} ק"ג`);

    return parts.length > 0 ? `נתוני ביצועים מאומתים (ממוצע מכל הגרסאות): ${parts.join(' | ')}.` : '';
  } catch { return ''; }
}

async function summarizeGroup(
  posts: UserPost[],
  makeNameHe: string,
  modelNameHe: string,
  scope: 'local' | 'global',
  perfContext = '',
): Promise<SummarizeOutput | null> {
  if (posts.length === 0) return null;

  const postList = posts
    .slice(0, 20)
    .map((p, i) => {
      const yearNote = p.reviewYear ? `, ${p.reviewYear}` : '';
      return `[${i + 1}] "${p.title}" (${p.sourceName}${yearNote})${p.snippet ? `\nפרט: ${p.snippet}` : ''}`;
    })
    .join('\n\n');

  const scopeNote = scope === 'local'
    ? 'הפוסטים הם מפורומים ישראליים - סכם מנקודת מבט של נהגים ישראלים.'
    : 'הפוסטים הם מפורומים בינלאומיים (Reddit ואחרים) - סכם מנקודת מבט של בעלים בפועל.';

  const perfNote = perfContext
    ? `\n${perfContext}\nאם הביצועים רלוונטיים לפוסטים (מהירות, תאוצה, צריכת דלק) - אפשר להזכיר אותם בהקשר.\n`
    : '';

  const prompt = `אתה עוזר לאתר ביקורות רכב ישראלי. תפקידך לסכם מה בעלי הרכב אומרים.

${scopeNote}
${perfNote}
הנה ${Math.min(posts.length, 20)} פוסטים מפורומי משתמשים על ${makeNameHe} ${modelNameHe} (כולל שנת הביקורת כשידוע):

${postList}

משימה: כתוב 2-3 משפטים בעברית שמשקפים את החוויה האמיתית של בעלי הרכב מהפוסטים האלה.

כללים:
- כתוב בגוף שלישי: "בעלי הרכב מדווחים ש...", "נהגים מציינים...", "תלונה נפוצה היא..."
- כתוב רק על מה שמוזכר בפוסטים - אל תמציא מידע
- התמקד בחוויה יומיומית: תקלות, עלויות, נוחות, מה שאוהבים/שונאים
- אל תכתוב תיאור כללי של הרכב - כתוב מה הנהגים אומרים
- שפה ברורה: במקום "יושבת טוב" כתוב "הרכב יציב בפניות"
- אל תשתמש ב"סלון" - השתמש בסדאן / האצ'בק / SUV
- דקדוק: לפני שם מותג לועזי יש לכתוב "מ-" עם מקף (למשל "מ-BYD"), לא "מ " עם רווח
- ציון: 1=גרוע מאוד, 5=ממוצע, 10=מעולה - לפי הרושם הכולל
- יתרונות/חסרונות: רק מה שמוזכר - אם אין, החזר []
- אם אין מספיק מידע - כתוב "אין מספיק ביקורות משתמשים כרגע" וציון 5
- יתרונות וחסרונות חייבים להיות על הרכב עצמו - לא על הסרטון, לא על המקור, לא טיפי קנייה כלליים
- עברית תקינה בלבד: אסור להשתמש ב"קליטה" לגבי מזגן/תאורה/חלונות (קליטה = אנטנה/קליטת רדיו). למזגן: "מיזוג יעיל" / "קירור מהיר". לחלונות: "חלונות אטומים". לרדיו/ניווט: "קליטה טובה"

החזר JSON בלבד (ללא \`\`\` ולא markdown):
{"summary_he":"2-3 משפטים","score":7,"pros":["יתרון 1","יתרון 2"],"cons":["חיסרון 1","חיסרון 2"]}`;

  return callLlm(prompt, 0.4, 5);
}

// ── Scrape scheduling ─────────────────────────────────────────────────────────

const CURRENT_YEAR = new Date().getFullYear();

/**
 * Returns next_scrape_at timestamp based on row type:
 * - AI-knowledge-only (no real posts): 7 days - replace with real scrape ASAP
 * - Year-specific, recent (≤3 years old): 14 days - active discussions
 * - General model review: 30 days
 * - Year-specific, older (4+ years): 90 days - discussions rarely change
 */
function computeNextScrapeAt(year: number | null | undefined, isKnowledgeOnly: boolean): string {
  const now = new Date();
  let days: number;
  if (isKnowledgeOnly) {
    days = 7;
  } else if (year == null) {
    days = 30;
  } else if (CURRENT_YEAR - year <= 3) {
    days = 14;
  } else {
    days = 90;
  }
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

// ── Public API ────────────────────────────────────────────────────────────────

function normalizeVisiblePunctuation<T>(value: T, key = ''): T {
  if (typeof value === 'string') {
    if (key === 'sourceUrl' || key === 'url' || key === 'sourcesList') return value;
    // Only normalize actual em/en dashes (site rule: no em dashes) - the ASCII
    // hyphen "-" must survive untouched (plug-in, rear-wheel, four-door, etc.).
    // Fuel figures in litres/100 km are shown as km per litre (the Israeli norm) - before
    // the dash rule, which would otherwise split a "5.5–6.5" range.
    return litresPer100ToKmPerLitreHe(value).replace(/\s*[—–]\s*/g, ', ') as T;
  }
  if (Array.isArray(value)) {
    return value.map(item => normalizeVisiblePunctuation(item)) as T;
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([childKey, child]) => [
        childKey,
        childKey === 'sourcesList' ? child : normalizeVisiblePunctuation(child, childKey),
      ]),
    ) as T;
  }
  return value;
}

/**
 * Russian pages read the "En" fields, so for them those fields are filled with the Russian
 * text of the Hebrew original (English where a text has no Russian yet).
 */
async function localizeRow(r: any, locale?: string): Promise<any> {
  const list = (v: unknown): string[] => { try { const a = Array.isArray(v) ? v : JSON.parse(String(v || '[]')); return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []; } catch { return []; } };
  // A few rows have only the English list or chips; the Russian is keyed by that text then.
  const pros = list(r.pros).length ? list(r.pros) : list(r.pros_en), cons = list(r.cons).length ? list(r.cons) : list(r.cons_en);
  const obj = (v: unknown): Record<string, string | null> => { try { return ((typeof v === 'string' ? JSON.parse(v) : v) ?? {}) as Record<string, string | null>; } catch { return {}; } };
  const chips = Object.keys(obj(r.chips_json)).length ? obj(r.chips_json) : obj(r.chips_json_en);
  const ru = await getRuMap(() => [...pros, ...cons, ...Object.values(chips), r.local_summary_he, r.global_summary_he, r.summary_he, r.safety_he, r.tech_comfort_he, r.who_for_he, r.pros_cons_note], locale);
  if (!ru) return r;
  // A list is Russian only when every item is: half a translated list reads as a mistake.
  const all = (items: string[], ready: string[], en: unknown) => (ready.length ? ready : items.length && items.every((x) => ru.has(x)) ? items.map((x) => ru.get(x)!) : en);
  const chipValues = Object.values(chips).filter(Boolean) as string[];
  const ruSummary = ru.get(r.summary_he) ?? null;
  return {
    ...r,
    pros_en: all(pros, list(r.pros_ru), r.pros_en),
    cons_en: all(cons, list(r.cons_ru), r.cons_en),
    // Many models have only the short main summary in Russian; the older English owner
    // summaries are dropped then, so the page does not mix languages.
    local_summary_en: ru.get(r.local_summary_he) ?? (ruSummary ? null : r.local_summary_en),
    global_summary_en: ru.get(r.global_summary_he) ?? (ruSummary ? null : r.global_summary_en),
    summary_en: ruSummary ?? r.summary_en,
    // These exist in Hebrew only: Russian text or nothing.
    safety_he: ru.get(r.safety_he) ?? null,
    tech_comfort_he: ru.get(r.tech_comfort_he) ?? null,
    who_for_he: ru.get(r.who_for_he) ?? null,
    pros_cons_note: ru.get(r.pros_cons_note) ?? null,
    chips_json_en: chipValues.length && chipValues.every((x) => ru.has(x))
      ? Object.fromEntries(Object.entries(chips).map(([k, v]) => [k, v ? ru.get(v)! : null]))
      : r.chips_json_en,
  };
}

function mapRow(r: any): ExpertReview {
  const review: ExpertReview = {
    id: r.id,
    makeSlug: r.make_slug,
    modelSlug: r.model_slug,
    year: r.year ?? null,
    sourceName: r.source_name ?? '',
    sourceUrl: r.source_url ?? '',
    originalTitle: r.original_title ?? '',
    summaryHe: r.summary_he ?? '',
    localSummaryHe: r.local_summary_he ?? null,
    globalSummaryHe: r.global_summary_he ?? null,
    localScore: r.local_score != null ? parseFloat(r.local_score) : null,
    globalScore: r.global_score != null ? parseFloat(r.global_score) : null,
    topScore: r.top_score != null ? parseFloat(r.top_score) : null,
    pros: (() => { try { return Array.isArray(r.pros) ? r.pros : JSON.parse(String(r.pros || '[]')); } catch { return []; } })(),
    cons: (() => { try { return Array.isArray(r.cons) ? r.cons : JSON.parse(String(r.cons || '[]')); } catch { return []; } })(),
    prosEn: (() => { try { const arr = Array.isArray(r.pros_en) ? r.pros_en : JSON.parse(String(r.pros_en || '[]')); return arr; } catch { return []; } })(),
    consEn: (() => { try { const arr = Array.isArray(r.cons_en) ? r.cons_en : JSON.parse(String(r.cons_en || '[]')); return arr; } catch { return []; } })(),
    prosRu: (() => { try { const arr = Array.isArray(r.pros_ru) ? r.pros_ru : JSON.parse(String(r.pros_ru || '[]')); return Array.isArray(arr) ? arr.filter((x: unknown) => typeof x === 'string' && x) : []; } catch { return []; } })(),
    consRu: (() => { try { const arr = Array.isArray(r.cons_ru) ? r.cons_ru : JSON.parse(String(r.cons_ru || '[]')); return Array.isArray(arr) ? arr.filter((x: unknown) => typeof x === 'string' && x) : []; } catch { return []; } })(),
    localSummaryEn: r.local_summary_en || null,
    globalSummaryEn: r.global_summary_en || null,
    summaryEn: r.summary_en || null,
    localPostCount: r.local_post_count ?? 0,
    globalPostCount: r.global_post_count ?? 0,
    sourcesBreakdown: (() => { try { return Array.isArray(r.sources_breakdown) ? r.sources_breakdown : JSON.parse(String(r.sources_breakdown || '[]')); } catch { return []; } })(),
    scrapedAt: r.scraped_at,
    sourcesList: (() => { try { return Array.isArray(r.sources_list) ? r.sources_list : JSON.parse(String(r.sources_list || '[]')); } catch { return []; } })(),
    safetyHe: r.safety_he ?? null,
    techComfortHe: r.tech_comfort_he ?? null,
    whoForHe: r.who_for_he ?? null,
    recallsIlCount: r.recalls_il_count ?? null,
    recallsNhtsaCount: r.recalls_nhtsa_count ?? null,
    priceFromIls: r.price_from_ils ?? null,
    recallsIlText: r.recalls_il_text ?? null,
    recallsNhtsaText: r.recalls_nhtsa_text ?? null,
    chipsJson: (() => { try { const v = r.chips_json; if (!v) return null; return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; } })(),
    chipsJsonEn: (() => { try { const v = r.chips_json_en; if (!v) return null; return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; } })(),
    prosConsNote: r.pros_cons_note ?? null,
    curatedModelData: (() => { try { return r.model_data_json ? JSON.parse(String(r.model_data_json)) as CuratedModelData : null; } catch { return null; } })(),
  };
  return normalizeVisiblePunctuation(review);
}

/**
 * General model summary (year = null). Auto-generates from LLM if DB is empty.
 * Cached per-request - generateMetadata and the page component both call this for
 * the same model, so this avoids issuing the same D1 query twice per render.
 */
export const getExpertReviews = cache(async (makeSlug: string, modelSlug: string, locale?: string): Promise<ExpertReview[]> => {
  try {
    const data = await dbAll(
      'SELECT * FROM expert_reviews WHERE make_slug = ? AND model_slug = ? AND year IS NULL ORDER BY scraped_at DESC LIMIT 1',
      makeSlug, modelSlug,
    );
    if (data.length > 0) return (await Promise.all(data.map((r) => localizeRow(r, locale)))).map(mapRow);

    // No DB row - return empty (admin scrape populates this)
    return [];
  } catch {
    return [];
  }
});

/** Year-specific summary - falls back to general if not found */
export async function getExpertReviewsForYear(
  makeSlug: string,
  modelSlug: string,
  year: number,
): Promise<{ review: ExpertReview | null; isYearSpecific: boolean }> {
  try {
    // Try year-specific first
    const yearData = await dbAll(
      'SELECT * FROM expert_reviews WHERE make_slug = ? AND model_slug = ? AND year = ? ORDER BY scraped_at DESC LIMIT 1',
      makeSlug, modelSlug, year,
    );

    if (yearData.length > 0) {
      return { review: mapRow(await localizeRow(yearData[0])), isYearSpecific: true };
    }

    // No DB row - fall back to general model summary
    const generalData = await dbAll(
      'SELECT * FROM expert_reviews WHERE make_slug = ? AND model_slug = ? AND year IS NULL ORDER BY scraped_at DESC LIMIT 1',
      makeSlug, modelSlug,
    );
    if (generalData.length > 0) {
      return { review: mapRow(await localizeRow(generalData[0])), isYearSpecific: false };
    }

    return { review: null, isYearSpecific: false };
  } catch {
    return { review: null, isYearSpecific: false };
  }
}

// ── Knowledge-based fallback (guaranteed summary from LLM training data) ──────
async function generateKnowledgeSummary(
  makeNameHe: string,
  modelNameHe: string,
  makeNameEn: string,
  modelNameEn: string,
  year?: number,
  perfContext = '',
): Promise<SummarizeOutput | null> {
  const yearNote = year ? ` ${year}` : '';
  const yearInstr = year
    ? `\nהתמקד על ${year} ספציפית - מה השתנה, תקלות ידועות לאותה שנה, מה בעלים אומרים על אותה גרסה.`
    : '';
  const perfNote = perfContext
    ? `\n${perfContext}\nאפשר להזכיר את הביצועים האלה בסיכום (האצה, מהירות, צריכת דלק) - לפי הרלוונטיות.\n`
    : '';
  const techRule = perfContext
    ? '- מותר להזכיר נתוני ביצועים שסופקו למעלה - אסור להמציא מספרים אחרים'
    : '- אסור לציין גדלי מנוע, מספרים טכניים ספציפיים, או פרטים שאתה לא בטוח לגביהם - שמור על רמה כללית';
  const prompt = `אתה עוזר לאתר ביקורות רכב ישראלי. הצג את המידע מנקודת מבט של בעלי רכב בפועל.
${perfNote}
כתוב 2-3 משפטים בעברית שמשקפים מה בעלי ${makeNameHe} ${modelNameHe}${yearNote} (${makeNameEn} ${modelNameEn}${year ? ` ${year}` : ''}) בדרך כלל מדווחים.${yearInstr}

חוקים:
- כתוב בגוף שלישי: "בעלי הרכב מדווחים ש...", "נהגים מציינים...", "תלונה נפוצה היא..."
- התמקד בחוויית נהיגה יומיומית, תקלות שחוזרות, עלויות תחזוקה, מה אוהבים ומה לא
- אל תכתוב תיאור כללי של הרכב (מנוע, גודל, עיצוב) - כתוב מה הנהגים אומרים
- אל תשתמש במילה "סלון" - השתמש בסדאן/SUV/האצ'בק
- דקדוק: לפני שם מותג לועזי יש לכתוב "מ-" עם מקף (למשל "מ-BYD"), לא "מ " עם רווח
${techRule}
- ציון: 9-10 רכב שבעלים ממליצים בחום, 7-8 שביעות רצון כללית, 5-6 מעורב, 3-4 תלונות רבות
- יתרונות/חסרונות: רק מה שבעלים בפועל מציינים - תכונות ספציפיות של הרכב, לא כלליות
- אסור לכתוב יתרון/חיסרון על סרטונים, טיפים לקנייה, מקורות מידע - רק על הרכב עצמו
- עברית תקינה: אסור "קליטה טובה" עבור מזגן/תאורה. למזגן: "מיזוג יעיל" / "קירור מהיר". "קליטה" שמורה לאנטנה/GPS/רדיו

החזר JSON בלבד:
{"summary_he":"...","score":8,"pros":["...","..."],"cons":["...","..."]}`;

  return callLlm(prompt, 0.6, 6);
}

// ── Persist a knowledge-generated row to DB (non-blocking helper) ─────────────
async function saveKnowledgeReview(
  makeSlug: string,
  modelSlug: string,
  year: number | null,
  out: SummarizeOutput,
  localOut?: SummarizeOutput,
): Promise<void> {
  try {
    if (year) {
      await dbRun('DELETE FROM expert_reviews WHERE make_slug = ? AND model_slug = ? AND year = ?', makeSlug, modelSlug, year);
    } else {
      await dbRun('DELETE FROM expert_reviews WHERE make_slug = ? AND model_slug = ? AND year IS NULL', makeSlug, modelSlug);
    }
    const topScore = localOut?.score != null ? (localOut.score + out.score) / 2 : out.score;
    const pros = JSON.stringify([...(localOut?.pros ?? []), ...(out.pros ?? [])].slice(0, 4));
    const cons = JSON.stringify([...(localOut?.cons ?? []), ...(out.cons ?? [])].slice(0, 4));
    const id = _uuid();
    await dbRun(
      `INSERT INTO expert_reviews (id,make_slug,model_slug,year,source_name,source_url,original_title,summary_he,local_summary_he,global_summary_he,local_score,global_score,top_score,pros,cons,local_post_count,global_post_count,sources_breakdown,scraped_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, makeSlug, modelSlug, year ?? null, 'AI Knowledge', '', '',
      localOut?.summary_he ?? out.summary_he,
      localOut?.summary_he ?? null, out.summary_he,
      localOut?.score ?? null, out.score, topScore,
      pros, cons, 0, 0, '[]', new Date().toISOString(),
    );
  } catch { /* non-critical */ }
}

// ── Local knowledge-based summary (neutral framing - no country/location mentions in output) ──
async function generateIsraeliKnowledgeSummary(
  makeNameHe: string,
  modelNameHe: string,
  makeNameEn: string,
  modelNameEn: string,
  year?: number,
  perfContext = '',
): Promise<SummarizeOutput | null> {
  const yearNote = year ? ` ${year}` : '';
  const yearInstr = year
    ? `\nהתמקד על ${year} ספציפית - תקלות ידועות, מה שבעלים מציינים לאותה שנה.`
    : '';
  const perfNote = perfContext
    ? `\n${perfContext}\nאפשר להזכיר את הביצועים בסיכום אם רלוונטיים.\n`
    : '';
  const techRule = perfContext
    ? '- מותר להזכיר נתוני ביצועים שסופקו למעלה - אסור להמציא מספרים אחרים'
    : '- אסור לציין גדלי מנוע או נתונים טכניים ספציפיים - שמור על רמה כללית';
  const prompt = `אתה עוזר לאתר ביקורות רכב. כתוב סיכום מנקודת מבט של בעלי רכב בפועל.
${perfNote}
כתוב 2-3 משפטים בעברית שמשקפים מה בעלי ${makeNameHe} ${modelNameHe}${yearNote} (${makeNameEn} ${modelNameEn}) בדרך כלל מדווחים - חוויית נהיגה יומיומית, אמינות, תחזוקה, שירות.${yearInstr}

חוקים:
- כתוב בגוף שלישי: "בעלי הרכב מדווחים ש...", "נהגים מציינים...", "תלונה נפוצה היא..."
- אסור לציין מדינה, עיר, מקום, או שוק ספציפי - הסיכום כללי לבעלי הרכב
- התמקד בחוויית נהיגה יומיומית ועירונית, תקלות שחוזרות, עלויות תחזוקה, מה אוהבים ומה לא
- אל תכתוב תיאור כללי של הרכב (מנוע, גודל, עיצוב) - כתוב מה הנהגים אומרים
- אל תשתמש במילה "סלון" - השתמש בסדאן/SUV/האצ'בק
- דקדוק: לפני שם מותג לועזי יש לכתוב "מ-" עם מקף (למשל "מ-BYD"), לא "מ " עם רווח
${techRule}
- ציון: 9-10 ממליצים בחום, 7-8 שביעות רצון כללית, 5-6 מעורב, 3-4 תלונות רבות

החזר JSON בלבד:
{"summary_he":"...","score":8,"pros":["...","..."],"cons":["...","..."]}`;

  return callLlm(prompt, 0.6, 6);
}

export interface RawPost {
  id: string;          // derived from url (used for selection)
  title: string;
  url: string;
  sourceName: string;
  snippet: string;
  scope: 'local' | 'global';
  score?: number;
  reviewYear?: number; // Year the review was written (from datePublished or source metadata)
}

// ── Motor1.com (international expert reviews) ─────────────────────────────────
async function searchMotor1(makeEn: string, modelEn: string): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  try {
    const query = encodeURIComponent(`${makeEn} ${modelEn} review`);
    const res = await fetch(
      `https://www.motor1.com/search/?q=${query}`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(12000),
      }
    );
    if (!res.ok) return posts;
    const html = await res.text();

    // Motor1 search cards: article links with headline + teaser
    const cardRe = /href="(https:\/\/www\.motor1\.com\/reviews\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = cardRe.exec(html)) !== null && posts.length < 3) {
      const inner = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (inner.length < 15) continue;
      const titleM = /([A-Z][^.!?\n]{10,120})/.exec(inner);
      const title = titleM ? titleM[1].trim() : `Motor1 Review: ${makeEn} ${modelEn}`;
      posts.push({ title, url: m[1], sourceName: 'Motor1', snippet: inner.slice(0, 350) });
    }

    // JSON description fallback (metadata snippets in page JSON blobs)
    if (posts.length === 0) {
      const descRe = /"description"\s*:\s*"([^"]{50,400})"/g;
      while ((m = descRe.exec(html)) !== null && posts.length < 2) {
        const text = m[1].replace(/\\n/g, ' ').replace(/\\"/g, '"').trim();
        if (text.length > 40) {
          posts.push({
            title: `Motor1 Review: ${makeEn} ${modelEn}`,
            url: `https://www.motor1.com/search/?q=${query}`,
            sourceName: 'Motor1',
            snippet: text.slice(0, 350),
          });
        }
      }
    }
  } catch { /* ignore */ }
  return posts;
}

// ── TopGear.com (BBC - expert road tests) ─────────────────────────────────────
async function searchTopGear(makeEn: string, modelEn: string): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  try {
    const makeSlug  = makeEn.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const modelSlug = modelEn.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const url = `https://www.topgear.com/car-reviews/${makeSlug}/${modelSlug}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124',
        'Accept-Language': 'en-GB,en;q=0.9',
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return posts;
    const html = await res.text();

    // Verdict / standfirst / lead paragraph
    const verdictRe = /class="[^"]*(?:verdict|standfirst|lead-body|article__standfirst|review-summary)[^"]*"[^>]*>([\s\S]{40,800}?)<\/(?:div|p|section)>/gi;
    let m;
    while ((m = verdictRe.exec(html)) !== null && posts.length < 2) {
      const text = m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (text.length > 40) posts.push({ title: `Top Gear: ${makeEn} ${modelEn}`, url, sourceName: 'Top Gear', snippet: text.slice(0, 400) });
    }

    // JSON-LD reviewBody
    if (posts.length === 0) {
      const reviewRe = /"reviewBody"\s*:\s*"([^"]{40,600})"/g;
      while ((m = reviewRe.exec(html)) !== null && posts.length < 2) {
        const body = m[1].replace(/\\n/g, ' ').trim();
        if (body.length > 40) posts.push({ title: `Top Gear: ${makeEn} ${modelEn}`, url, sourceName: 'Top Gear', snippet: body.slice(0, 400) });
      }
    }

    // Meta description as final fallback
    if (posts.length === 0) {
      const descM = html.match(/<meta[^>]+name="description"[^>]+content="([^"]{40,400})"/i)
                 ?? html.match(/<meta[^>]+content="([^"]{40,400})"[^>]+name="description"/i);
      if (descM) posts.push({ title: `Top Gear: ${makeEn} ${modelEn}`, url, sourceName: 'Top Gear', snippet: descM[1].trim() });
    }
  } catch { /* ignore */ }
  return posts;
}

// ── Autocar.co.uk (UK expert reviews - star ratings & verdicts) ───────────────
async function searchAutocar(makeEn: string, modelEn: string): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  try {
    const makeSlug  = makeEn.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const modelSlug = modelEn.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const url = `https://www.autocar.co.uk/car-review/${makeSlug}/${modelSlug}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept-Language': 'en-GB,en;q=0.9',
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return posts;
    const html = await res.text();

    // Verdict / intro / standfirst paragraphs
    const verdictRe = /class="[^"]*(?:verdict|review-verdict|article-intro|standfirst|intro-text)[^"]*"[^>]*>([\s\S]{40,800}?)<\/(?:div|p|section)>/gi;
    let m;
    while ((m = verdictRe.exec(html)) !== null && posts.length < 2) {
      const text = m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (text.length > 40) posts.push({ title: `Autocar review: ${makeEn} ${modelEn}`, url, sourceName: 'Autocar', snippet: text.slice(0, 400) });
    }

    // JSON-LD reviewBody
    if (posts.length === 0) {
      const reviewRe = /"reviewBody"\s*:\s*"([^"]{40,600})"/g;
      while ((m = reviewRe.exec(html)) !== null && posts.length < 2) {
        const body = m[1].replace(/\\n/g, ' ').trim();
        if (body.length > 40) posts.push({ title: `Autocar: ${makeEn} ${modelEn}`, url, sourceName: 'Autocar', snippet: body.slice(0, 400) });
      }
    }

    // Meta description
    if (posts.length === 0) {
      const descM = html.match(/<meta[^>]+name="description"[^>]+content="([^"]{40,400})"/i)
                 ?? html.match(/<meta[^>]+content="([^"]{40,400})"[^>]+name="description"/i);
      if (descM) posts.push({ title: `Autocar: ${makeEn} ${modelEn}`, url, sourceName: 'Autocar', snippet: descM[1].trim() });
    }
  } catch { /* ignore */ }
  return posts;
}

// ── autocar.co.il (Israeli expert reviews - Hebrew) ───────────────────────────
async function searchAutocarIL(makeHe: string, modelHe: string, makeEn: string, modelEn: string): Promise<UserPost[]> {
  const posts: UserPost[] = [];
  try {
    const query = encodeURIComponent(`${makeEn} ${modelEn}`);
    const res = await fetch(
      `https://www.autocar.co.il/?s=${query}`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          'Accept-Language': 'he-IL,he;q=0.9,en;q=0.8',
        },
        signal: AbortSignal.timeout(12000),
      }
    );
    if (!res.ok) return posts;
    const html = await res.text();

    // Search result article cards: <h2 class="entry-title"><a href="...">title</a></h2> + excerpt
    const cardRe = /<h[23][^>]*class="[^"]*(?:entry-title|post-title)[^"]*"[^>]*>\s*<a[^>]+href="(https:\/\/www\.autocar\.co\.il\/[^"]+)"[^>]*>([^<]{5,200})<\/a>/gi;
    let m;
    const seen = new Set<string>();
    while ((m = cardRe.exec(html)) !== null && posts.length < 4) {
      const url2 = m[1];
      const title = m[2].replace(/&[a-z#\d]+;/g, ' ').replace(/\s+/g, ' ').trim();
      if (!title || seen.has(url2)) continue;
      seen.add(url2);
      // Look for the excerpt text near this card position
      const excerptM = html.slice(m.index, m.index + 800).match(/<p[^>]*class="[^"]*excerpt[^"]*"[^>]*>([^<]{30,300})<\/p>/i)
                    ?? html.slice(m.index, m.index + 800).match(/<p[^>]*>([^<]{30,300})<\/p>/i);
      const snippet = excerptM ? excerptM[1].replace(/&[a-z#\d]+;/g, '').trim() : title;
      posts.push({ title, url: url2, sourceName: 'Autocar ישראל', snippet: snippet.slice(0, 350) });
    }

    // Fallback: plain paragraph text from search results page
    if (posts.length === 0) {
      const snippetRe = /<p[^>]*>([^<]{60,400})<\/p>/gi;
      while ((m = snippetRe.exec(html)) !== null && posts.length < 2) {
        const text = m[1].replace(/&[a-z#\d]+;/g, '').replace(/\s+/g, ' ').trim();
        if (text.length > 50 && (text.includes(makeEn) || text.includes(modelEn) || text.includes(makeHe) || text.includes(modelHe))) {
          posts.push({ title: `Autocar ישראל: ${makeEn} ${modelEn}`, url: `https://www.autocar.co.il/?s=${query}`, sourceName: 'Autocar ישראל', snippet: text.slice(0, 350) });
        }
      }
    }
  } catch { /* ignore */ }
  return posts;
}

async function gatherUserPosts(
  makeNameHe: string, modelNameHe: string,
  makeNameEn: string, modelNameEn: string,
  year?: number,
): Promise<{ local: UserPost[]; global: UserPost[]; primary?: UserPost }> {
  const [
    tapuzPosts, icarPosts, carzonePosts,
    carComplaintsPosts, nhtsaPosts, edmundsPosts, zigWheelsPosts, kbbPosts, drivePosts,
    carsComPosts, autoExpressPosts, whatCarPosts, carExpertPosts, carSalesPosts,
    facebookPosts, motor1Posts, topGearPosts, autocarPosts, autocarILPosts,
  ] = await Promise.all([
    searchTapuz(makeNameHe, modelNameHe, year),
    searchIcar(makeNameHe, modelNameHe, year),
    searchCarzone(makeNameHe, modelNameHe, makeNameEn, modelNameEn, year),
    searchCarComplaints(makeNameEn, modelNameEn),
    searchNHTSA(makeNameEn, modelNameEn, year),
    searchEdmunds(makeNameEn, modelNameEn, year),
    searchZigWheels(makeNameEn, modelNameEn),
    searchKbb(makeNameEn, modelNameEn, year),
    searchDrive(makeNameHe, modelNameHe, year),
    searchCarsCom(makeNameEn, modelNameEn, year),
    searchAutoExpress(makeNameEn, modelNameEn),
    searchWhatCar(makeNameEn, modelNameEn),
    searchCarExpertAu(makeNameEn, modelNameEn),
    searchCarSalesAu(makeNameEn, modelNameEn),
    searchFacebook(makeNameHe, modelNameHe, year),
    searchMotor1(makeNameEn, modelNameEn),
    searchTopGear(makeNameEn, modelNameEn),
    searchAutocar(makeNameEn, modelNameEn),
    searchAutocarIL(makeNameHe, modelNameHe, makeNameEn, modelNameEn),
  ]);
  return {
    local:   [...icarPosts, ...drivePosts, ...carzonePosts, ...tapuzPosts, ...autocarILPosts, ...facebookPosts],
    global:  [...kbbPosts, ...zigWheelsPosts, ...edmundsPosts, ...nhtsaPosts, ...carComplaintsPosts, ...carsComPosts, ...autoExpressPosts, ...whatCarPosts, ...carExpertPosts, ...carSalesPosts, ...motor1Posts, ...topGearPosts, ...autocarPosts],
    primary: tapuzPosts[0] ?? autocarILPosts[0] ?? kbbPosts[0] ?? zigWheelsPosts[0] ?? nhtsaPosts[0],
  };
}

export async function scrapeRawPosts(
  makeNameHe: string, modelNameHe: string,
  makeNameEn: string, modelNameEn: string,
  year?: number,
  blockedSources: string[] = [],
): Promise<{ local: RawPost[]; global: RawPost[] }> {
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('scrape timeout')), 35000),
  );
  const { local, global: globalPosts } = await Promise.race([
    gatherUserPosts(makeNameHe, modelNameHe, makeNameEn, modelNameEn, year),
    timeout,
  ]);
  const toRaw = (posts: UserPost[], scope: 'local' | 'global'): RawPost[] => {
    const seen = new Set<string>();
    return posts
      .filter((p) => { if (seen.has(p.url)) return false; seen.add(p.url); return true; })
      .filter((p) => blockedSources.length === 0 || !blockedSources.includes(p.sourceName))
      .map((p) => ({ id: p.url, title: p.title, url: p.url, sourceName: p.sourceName, snippet: p.snippet, scope, score: p.score, reviewYear: p.reviewYear }));
  };
  return { local: toRaw(local, 'local'), global: toRaw(globalPosts, 'global') };
}

export async function summarizeFromPosts(
  makeSlug: string, modelSlug: string,
  makeNameHe: string, modelNameHe: string,
  makeNameEn: string, modelNameEn: string,
  localPosts: RawPost[], globalPosts: RawPost[],
): Promise<number> {
  // Convert RawPost back to UserPost for summarizeGroup
  const toUserPost = (p: RawPost): UserPost => ({ title: p.title, url: p.url, sourceName: p.sourceName, snippet: p.snippet, score: p.score });

  const perfContext = await buildPerfContext(makeSlug, modelSlug);

  let [localOut, globalOut] = await Promise.all([
    localPosts.length  > 0 ? summarizeGroup(localPosts.map(toUserPost),  makeNameHe, modelNameHe, 'local',  perfContext) : null,
    globalPosts.length > 0 ? summarizeGroup(globalPosts.map(toUserPost), makeNameHe, modelNameHe, 'global', perfContext) : null,
  ]);

  if (!globalOut) {
    globalOut = await generateKnowledgeSummary(makeNameHe, modelNameHe, makeNameEn, modelNameEn, undefined, perfContext);
    if (!globalOut) return 0;
  }
  if (!localOut) {
    localOut = await generateIsraeliKnowledgeSummary(makeNameHe, modelNameHe, makeNameEn, modelNameEn, undefined, perfContext);
  }

  const scores: number[] = [];
  if (localOut?.score  != null) scores.push(localOut.score);
  if (globalOut?.score != null) scores.push(globalOut.score);
  const topScore = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : null;

  const allPros = [...(localOut?.pros ?? []), ...(globalOut?.pros ?? [])].slice(0, 4);
  const allCons = [...(localOut?.cons ?? []), ...(globalOut?.cons ?? [])].slice(0, 4);

  const allPostsForBreakdown = [...localPosts.map(toUserPost), ...globalPosts.map(toUserPost)];
  let sourcesBreakdown = allPostsForBreakdown.length > 0
    ? await summarizePerSource(allPostsForBreakdown, makeNameHe, modelNameHe)
    : [];

  // Fallback: if no real scraped posts, generate knowledge-based per-source summaries
  if (sourcesBreakdown.length === 0) {
    sourcesBreakdown = await generateKnowledgeSourcesBreakdown(makeNameHe, modelNameHe, makeNameEn, modelNameEn);
  }

  await dbRun('DELETE FROM expert_reviews WHERE make_slug = ? AND model_slug = ? AND year IS NULL', makeSlug, modelSlug);
  const _id1 = _uuid();
  const { error: _e1 } = await (async () => {
    try {
      await dbRun(
        `INSERT INTO expert_reviews (id,make_slug,model_slug,year,source_name,source_url,original_title,summary_he,local_summary_he,global_summary_he,local_score,global_score,top_score,pros,cons,local_post_count,global_post_count,sources_breakdown,scraped_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        _id1, makeSlug, modelSlug, null,
        localPosts[0]?.sourceName ?? globalPosts[0]?.sourceName ?? '',
        localPosts[0]?.url ?? globalPosts[0]?.url ?? '',
        localPosts[0]?.title ?? globalPosts[0]?.title ?? '',
        localOut?.summary_he ?? globalOut?.summary_he ?? '',
        localOut?.summary_he ?? null, globalOut?.summary_he ?? null,
        localOut?.score ?? null, globalOut?.score ?? null, topScore,
        JSON.stringify(allPros), JSON.stringify(allCons),
        localPosts.length, globalPosts.length,
        JSON.stringify(sourcesBreakdown), new Date().toISOString(),
      );
      return { error: null };
    } catch (e) { return { error: e }; }
  })();
  return _e1 ? 0 : 1;
}

const IL_KEYWORDS = ['ישראל', 'טפוז', 'carzone', 'drive.co.il', 'icar', 'פייסבוק'];
function isLocalSource(name: string): boolean {
  const lower = name.toLowerCase();
  return IL_KEYWORDS.some(k => lower.includes(k));
}

async function summarizePerSource(
  allPosts: UserPost[],
  makeNameHe: string,
  modelNameHe: string,
): Promise<SourceBreakdown[]> {
  // Group by source name, keep sources with ≥1 post
  const groups = new Map<string, UserPost[]>();
  for (const p of allPosts) {
    const arr = groups.get(p.sourceName) ?? [];
    arr.push(p);
    groups.set(p.sourceName, arr);
  }

  const eligible = [...groups.entries()].filter(([, posts]) => posts.length >= 1);
  if (eligible.length === 0) return [];

  const snippets = eligible.map(([source, posts]) => {
    const lines = posts.slice(0, 6).map((p, i) => `  ${i + 1}. "${p.title}"${p.snippet ? ` - ${p.snippet.slice(0, 200)}` : ''}`).join('\n');
    return `### ${source} (${posts.length} פוסטים)\n${lines}`;
  }).join('\n\n');

  const prompt = `אתה עוזר לאתר ביקורות רכב. סכם ביקורות על ${makeNameHe} ${modelNameHe} לפי מקור.

${snippets}

עבור כל מקור, כתוב משפט-שניים קצרים על מה הנהגים אומרים על הרכב עצמו. ציון 1-10.

חוקים חשובים:
- כתוב רק על תכונות הרכב - נהיגה, תחזוקה, אמינות, נוחות, עלויות
- אל תזכיר את הסרטון, הביקורת, המקור, טיפי קנייה - רק מה שהנהגים חושבים על הרכב
- אל תמציא מידע שאינו בפוסטים

החזר JSON בלבד - מערך של אובייקטים:
[{"source":"שם המקור","summary":"...","score":7,"postCount":5}, ...]

רק מקורות שיש להם מספיק מידע. אל תמציא.`;

  try {
    const apiKey = process.env.MISTRAL_API_KEY;
    if (!apiKey) return [];
    const res = await fetch(MISTRAL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: 'mistral-small-latest',
        temperature: 0.3,
        max_tokens: 1200,
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const text: string = json.choices?.[0]?.message?.content ?? '';
    const parsed = JSON.parse(text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item: any): SourceBreakdown => ({
      source:    String(item.source ?? ''),
      flag:      isLocalSource(String(item.source ?? '')) ? '🇮🇱' : '🌍',
      postCount: Number(item.postCount ?? 0),
      score:     item.score != null ? Number(item.score) : null,
      summary:   String(item.summary ?? ''),
    })).filter(b => b.source && b.summary.length > 20 && !NO_DATA_PHRASES.some(p => b.summary.includes(p)));
  } catch { return []; }
}

/** Generate per-source summaries from AI knowledge when no real posts were scraped */
async function generateKnowledgeSourcesBreakdown(
  makeNameHe: string, modelNameHe: string,
  makeNameEn: string, modelNameEn: string,
): Promise<SourceBreakdown[]> {
  const apiKey = process.env.MISTRAL_API_KEY;
  if (!apiKey) return [];

  const prompt = `אתה מומחה לביקורות רכב. עבור ${makeNameHe} ${modelNameHe} (${makeNameEn} ${modelNameEn}), כתוב סיכום קצר (2-3 משפטים) של מה שבעלי הרכב אומרים בכל אחד מהמקורות הבאים, בהתבסס על הידע שלך.

המקורות:
- CarZone ביקורות גולשים (ישראל)
- פורום טפוז מכוניות (ישראל)
- KBB - Kelley Blue Book (בינלאומי)
- Edmunds Owner Reviews (בינלאומי)
- ZigWheels Owner Reviews (בינלאומי)

לכל מקור: סיכום קצר בעברית, ציון 1-10.
אם אין לך מידע ספציפי על מקור מסוים - דלג עליו.

החזר JSON בלבד:
[{"source":"שם המקור","summary":"...","score":7}, ...]`;

  try {
    const res = await fetch(MISTRAL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: 'mistral-small-latest',
        temperature: 0.3,
        max_tokens: 1000,
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const text: string = json.choices?.[0]?.message?.content ?? '';
    const parsed = JSON.parse(text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item: any): SourceBreakdown => ({
      source:    String(item.source ?? ''),
      flag:      isLocalSource(String(item.source ?? '')) ? '🇮🇱' : '🌍',
      postCount: 0, // 0 = knowledge-based, not real scraped posts
      score:     item.score != null ? Number(item.score) : null,
      summary:   String(item.summary ?? ''),
    })).filter(b => b.source && b.summary.length > 20 && !NO_DATA_PHRASES.some(p => b.summary.includes(p)));
  } catch { return []; }
}

export async function scrapeExpertReviews(
  makeSlug: string,
  modelSlug: string,
  makeNameHe: string,
  modelNameHe: string,
  makeNameEn: string,
  modelNameEn: string,
  year?: number,
): Promise<number> {
  const [{ local: rawLocal, global: rawGlobal, primary }, perfContext] = await Promise.all([
    gatherUserPosts(makeNameHe, modelNameHe, makeNameEn, modelNameEn, year),
    buildPerfContext(makeSlug, modelSlug),
  ]);

  // When generating a year-specific review, only use posts that explicitly
  // mention the target year in their title or snippet.
  let localPosts = rawLocal;
  let globalPosts = rawGlobal;
  if (year) {
    const yearStr = String(year);
    const mentionsYear = (p: UserPost) =>
      p.title.includes(yearStr) || p.snippet.includes(yearStr);
    localPosts  = rawLocal.filter(mentionsYear);
    globalPosts = rawGlobal.filter(mentionsYear);
  }

  let [localOut, globalOut] = await Promise.all([
    localPosts.length  > 0 ? summarizeGroup(localPosts,  makeNameHe, modelNameHe, 'local',  perfContext) : null,
    globalPosts.length > 0 ? summarizeGroup(globalPosts, makeNameHe, modelNameHe, 'global', perfContext) : null,
  ]);

  if (!globalOut) {
    globalOut = await generateKnowledgeSummary(makeNameHe, modelNameHe, makeNameEn, modelNameEn, year, perfContext);
    if (!globalOut) return 0;
  }
  if (!localOut) {
    localOut = await generateIsraeliKnowledgeSummary(makeNameHe, modelNameHe, makeNameEn, modelNameEn, year, perfContext);
  }

  const scores = [localOut?.score, globalOut?.score].filter((s): s is number => s != null);
  const topScore = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : null;

  const allPros = [...(localOut?.pros ?? []), ...(globalOut?.pros ?? [])].slice(0, 4);
  const allCons = [...(localOut?.cons ?? []), ...(globalOut?.cons ?? [])].slice(0, 4);

  const allPosts = [...localPosts, ...globalPosts];
  let sourcesBreakdown = allPosts.length > 0 ? await summarizePerSource(allPosts, makeNameHe, modelNameHe) : [];

  // Fallback: if no real posts produced a breakdown, generate from AI knowledge
  if (sourcesBreakdown.length === 0) {
    sourcesBreakdown = await generateKnowledgeSourcesBreakdown(makeNameHe, modelNameHe, makeNameEn, modelNameEn);
  }

  if (year) {
    await dbRun('DELETE FROM expert_reviews WHERE make_slug = ? AND model_slug = ? AND year = ?', makeSlug, modelSlug, year);
  } else {
    await dbRun('DELETE FROM expert_reviews WHERE make_slug = ? AND model_slug = ? AND year IS NULL', makeSlug, modelSlug);
  }
  const _id2 = _uuid();
  const { error: _e2 } = await (async () => {
    try {
      await dbRun(
        `INSERT INTO expert_reviews (id,make_slug,model_slug,year,source_name,source_url,original_title,summary_he,local_summary_he,global_summary_he,local_score,global_score,top_score,pros,cons,local_post_count,global_post_count,sources_breakdown,scraped_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        _id2, makeSlug, modelSlug, year ?? null,
        primary?.sourceName ?? '', primary?.url ?? '', primary?.title ?? '',
        localOut?.summary_he ?? globalOut?.summary_he ?? '',
        localOut?.summary_he ?? null, globalOut?.summary_he ?? null,
        localOut?.score ?? null, globalOut?.score ?? null, topScore,
        JSON.stringify(allPros), JSON.stringify(allCons),
        localPosts.length, globalPosts.length,
        JSON.stringify(sourcesBreakdown), new Date().toISOString(),
      );
      return { error: null };
    } catch (e) { return { error: e }; }
  })();
  return _e2 ? 0 : 1;
}
