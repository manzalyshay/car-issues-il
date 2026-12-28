import { NextRequest, NextResponse } from 'next/server';
import { getAllMakes } from './lib/carsDb';
import { hasRuPage } from './lib/i18n';
import { legacyHostRedirect, EN_HOST } from './lib/legacyHost';
import { crawlerCleanSearch } from './lib/crawlerUrl';

const HE_HOST = 'carissues.co.il';
// Cookie name set when user explicitly toggles language - prevents geo-redirect loop
const PREF_COOKIE = 'clang';
// One year in seconds
const ONE_YEAR = 60 * 60 * 24 * 365;

// Crawlers, AI agents and SEO tools must always get the page they asked for - never a
// geo/cookie redirect. Named agents first, then generic patterns as a catch-all.
const BOT_UA = new RegExp(
  [
    'googlebot', 'google-extended', 'google-inspectiontool', 'storebot-google', 'adsbot-google',
    'bingbot', 'bingpreview', 'slurp', 'duckduckbot', 'baiduspider', 'yandex', 'applebot',
    'gptbot', 'oai-searchbot', 'chatgpt-user', 'claudebot', 'claude-user', 'claude-searchbot',
    'anthropic-ai', 'perplexitybot', 'perplexity-user', 'ccbot', 'bytespider', 'amazonbot',
    'meta-externalagent', 'facebookexternalhit', 'twitterbot', 'linkedinbot', 'petalbot',
    'bot', 'crawler', 'spider', 'crawl', 'headless', 'lighthouse',
  ].join('|'),
  'i',
);

function notFoundHtml(isEnHost: boolean): string {
  return isEnHost
    ? `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Page Not Found | CarIssues</title><meta name="robots" content="noindex"></head><body style="font-family:Arial,sans-serif;text-align:center;padding:80px 20px;color:#1c2733"><div style="font-size:4rem;margin-bottom:16px">🚗</div><h1 style="font-size:1.8rem;font-weight:900;margin-bottom:12px">404 - Page Not Found</h1><p style="color:#6b7a8c;margin-bottom:24px">The page you're looking for doesn't exist.</p><a href="/" style="color:#1b4f8a;font-weight:700;text-decoration:none">Back to Home</a></body></html>`
    : `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>דף לא נמצא | CarIssues</title><meta name="robots" content="noindex"></head><body style="font-family:Heebo,Arial,sans-serif;text-align:center;padding:80px 20px;color:#1c2733"><div style="font-size:4rem;margin-bottom:16px">🚗</div><h1 style="font-size:1.8rem;font-weight:900;margin-bottom:12px">404 - הדף לא נמצא</h1><p style="color:#6b7a8c;margin-bottom:24px">הדף שחיפשת לא קיים באתר.</p><a href="/" style="color:#1b4f8a;font-weight:700;text-decoration:none">חזרה לדף הבית</a></body></html>`;
}

/** Real 404 for unknown /ru paths, in Russian (rendered here, not by the app, so crawlers get the text). */
function ruNotFoundResponse(): NextResponse {
  const html = `<!DOCTYPE html><html lang="ru" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Страница не найдена | CarIssues</title><meta name="robots" content="noindex"></head><body style="font-family:Rubik,Arial,sans-serif;text-align:center;padding:80px 20px;color:#1c2733"><div style="font-size:4rem;margin-bottom:16px">🚗</div><h1 style="font-size:1.8rem;font-weight:800;margin-bottom:12px">404 - страница не найдена</h1><p style="color:#6b7a8c;margin-bottom:24px">Такой страницы на сайте нет.</p><p><a href="/ru" style="color:#1b4f8a;font-weight:700;text-decoration:none;margin:0 10px">На главную</a><a href="/ru/vehicle-lookup" style="color:#1b4f8a;font-weight:700;text-decoration:none;margin:0 10px">Проверка авто по номеру</a></p></body></html>`;
  return new NextResponse(html, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

/** The same for /ar paths other than the plate check. */
function arNotFoundResponse(): NextResponse {
  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>الصفحة غير موجودة | CarIssues</title><meta name="robots" content="noindex"></head><body style="font-family:Rubik,Arial,sans-serif;text-align:center;padding:80px 20px;color:#1c2733"><div style="font-size:4rem;margin-bottom:16px">🚗</div><h1 style="font-size:1.8rem;font-weight:800;margin-bottom:12px">404 - الصفحة غير موجودة</h1><p style="color:#6b7a8c;margin-bottom:24px">يتوفر بالعربية حاليًا فحص السيارة حسب الرقم فقط.</p><a href="/ar/vehicle-lookup" style="color:#1b4f8a;font-weight:700;text-decoration:none">فحص سيارة حسب الرقم</a></body></html>`;
  return new NextResponse(html, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

function notFoundResponse(isEnHost: boolean): NextResponse {
  return new NextResponse(notFoundHtml(isEnHost), {
    status: 404,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}

// Retired trim pages on carissues.co.il, answered 410 Gone. Each one's D1 car_trims row
// no longer exists, so the trim page called notFound(), which is streamed with HTTP 200
// (see the model check below). Add a path only with a note on why it was retired.
// - giulietta/trim/veloce: an undated hand-entered "Veloce" row (1742 cc, 150 hp, wrong
//   for the 1750 TBi) that the auto.co.il sync replaced with dated rows. The Ministry of
//   Transport catalogue (data.gov.il) lists the Israeli Giulietta Veloce only for 2018-2019
//   (940FXR11, 1742 cc, 240 hp) and has no 2020 Israeli Giulietta, so it is not restored.
const RETIRED_HE_PATHS = new Set([
  '/cars/alfa-romeo/giulietta/trim/veloce',
]);

function goneResponse(): NextResponse {
  const html = `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>הדף הוסר | CarIssues</title><meta name="robots" content="noindex"></head><body style="font-family:Heebo,Arial,sans-serif;text-align:center;padding:80px 20px;color:#1c2733"><div style="font-size:4rem;margin-bottom:16px">🚗</div><h1 style="font-size:1.8rem;font-weight:900;margin-bottom:12px">410 - הדף הוסר</h1><p style="color:#6b7a8c;margin-bottom:24px">הדף שחיפשת הוסר מהאתר.</p><a href="/" style="color:#1b4f8a;font-weight:700;text-decoration:none">חזרה לדף הבית</a></body></html>`;
  return new NextResponse(html, { status: 410, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

type Makes = Awaited<ReturnType<typeof getAllMakes>>;

/** Resolve a make/model slug pair against the catalog. Hyphen-insensitive fallback for guessed slugs. */
function resolveModelSlug(makes: Makes, makeSlug: string, modelSlug: string):
  | { ok: true; guessedSlug: string | null }
  | { ok: false } {
  const make = makes.find((m) => m.slug === makeSlug);
  if (!make) return { ok: false };
  if (make.models.some((m) => m.slug === modelSlug)) return { ok: true, guessedSlug: null };
  const norm = (s: string) => s.replace(/-/g, '');
  const guessed = make.models.find((m) => norm(m.slug) === norm(modelSlug));
  return guessed ? { ok: true, guessedSlug: guessed.slug } : { ok: false };
}

/**
 * Real 404s and redirects for catalogue URLs. `pathname` is the site path without a language
 * prefix; `prefix` ('' or '/ru') is put back on redirects.
 */
async function catalogueCheck(
  req: NextRequest, pathname: string, prefix: '' | '/ru', notFound: () => NextResponse,
): Promise<NextResponse | null> {
  const { searchParams } = req.nextUrl;
  // ── Model existence check ───────────────────────────────────────────────────
  // Next's notFound()/permanentRedirect() return HTTP 200 on this route because a
  // loading.tsx higher up the /cars tree wraps it in a streamed Suspense boundary
  // (the 200 is flushed before the page component even runs). Validate here instead,
  // where we can set a real status code. Fails open on any error so a D1 hiccup
  // never breaks car pages - it just falls back to the old (soft-404) behaviour.
  const modelMatch = pathname.match(/^\/cars\/([^/]+)\/([^/]+)$/);
  if (modelMatch) {
    const [, makeSlug, modelSlug] = modelMatch;
    const RESERVED_MAKE_SLUGS = new Set(['category', 'compare']);
    const RESERVED_MODEL_SLUGS = new Set(['problems']);
    if (!RESERVED_MAKE_SLUGS.has(makeSlug) && !RESERVED_MODEL_SLUGS.has(modelSlug)) {
      try {
        const makes = await getAllMakes();
        const resolved = resolveModelSlug(makes, makeSlug, modelSlug);
        if (!resolved.ok) return notFound();
        if (resolved.guessedSlug) {
          const url = req.nextUrl.clone();
          url.pathname = `${prefix}/cars/${makeSlug}/${resolved.guessedSlug}`;
          return NextResponse.redirect(url, { status: 301 });
        }
      } catch { /* fail open - fall through to existing (soft-404) page rendering */ }
    }
  }

  // ── Make existence check ────────────────────────────────────────────────────
  // Same streaming/200-status issue: /cars/loading.tsx wraps the make page, so its
  // notFound() rendered the 404 UI with HTTP 200 and two conflicting robots tags.
  const makeMatch = pathname.match(/^\/cars\/([^/]+)$/);
  if (makeMatch && !['category', 'compare'].includes(makeMatch[1])) {
    try {
      const makes = await getAllMakes();
      if (!makes.some((m) => m.slug === makeMatch[1])) return notFound();
    } catch { /* fail open */ }
  }

  // ── Model-year existence check ──────────────────────────────────────────────
  // Same issue for /cars/[make]/[model]/[year]. Only the year segment is checked here;
  // the sibling static routes (issues, trim) are left alone.
  const yearMatch = pathname.match(/^\/cars\/([^/]+)\/([^/]+)\/([^/]+)$/);
  if (yearMatch && yearMatch[1] !== 'compare' && yearMatch[1] !== 'category'
      && !['issues', 'trim'].includes(yearMatch[3])) {
    const [, makeSlug, modelSlug, yearSeg] = yearMatch;
    try {
      const makes = await getAllMakes();
      const model = makes.find((m) => m.slug === makeSlug)?.models.find((m) => m.slug === modelSlug);
      const yearNum = Number(yearSeg);
      if (!model || !/^\d{4}$/.test(yearSeg) || !model.years.includes(yearNum)) {
        return notFound();
      }
    } catch { /* fail open */ }
  }

  // ── Compare pair existence check ────────────────────────────────────────────
  // Same streaming/200-status issue as the model page (a parent loading.tsx wraps
  // this route too). Validate both sides here; fail open on any error.
  const comparePairMatch = pathname.match(/^\/cars\/compare\/([^/]+)\/([^/]+)\/([^/]+)\/([^/]+)$/);
  if (comparePairMatch) {
    const [, make1, model1, make2, model2] = comparePairMatch;
    try {
      const makes = await getAllMakes();
      const side1 = resolveModelSlug(makes, make1, model1);
      const side2 = resolveModelSlug(makes, make2, model2);
      if (!side1.ok || !side2.ok) return notFound();
      if (side1.guessedSlug || side2.guessedSlug) {
        const url = req.nextUrl.clone();
        url.pathname = `${prefix}/cars/compare/${make1}/${side1.guessedSlug ?? model1}/${make2}/${side2.guessedSlug ?? model2}`;
        return NextResponse.redirect(url, { status: 301 });
      }
    } catch { /* fail open - fall through to existing (soft-404) page rendering */ }
  }

  // ── Compare canonical redirect ──────────────────────────────────────────────
  if (pathname === '/cars/compare') {
    const car1 = searchParams.get('car1');
    const car2 = searchParams.get('car2');
    if (car1 && car2) {
      const [s1, s2] = [car1, car2].sort();
      const url = req.nextUrl.clone();
      url.pathname = `${prefix}/cars/compare/${s1}/${s2}`;
      url.search = '';
      return NextResponse.redirect(url, { status: 301 });
    }
  }

  // Normalize reversed comparison pairs before rendering so crawlers receive a real HTTP 308.
  const comparePath = pathname.match(/^\/cars\/compare\/([^/]+)\/([^/]+)\/([^/]+)\/([^/]+)$/);
  if (comparePath) {
    const pairA = `${comparePath[1]}/${comparePath[2]}`;
    const pairB = `${comparePath[3]}/${comparePath[4]}`;
    if (pairA !== pairB && pairA > pairB) {
      const url = req.nextUrl.clone();
      url.pathname = `${prefix}/cars/compare/${pairB}/${pairA}`;
      return NextResponse.redirect(url, { status: 308 });
    }
  }
  return null;
}

export async function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const host = req.headers.get('host') ?? '';
  const isHeHost = host === HE_HOST || host === `www.${HE_HOST}`;
  const isEnHost = host === EN_HOST;

  // ── Legacy English host: carissues.net -> en.carissues.co.il (same path) ──
  // Runs first so every path, /embed and /api included, moves in one hop.
  const legacyTarget = legacyHostRedirect(host, pathname, req.nextUrl.search);
  if (legacyTarget) return NextResponse.redirect(legacyTarget, { status: 301 });

  // The embed tool is an English-only utility for the English host.
  if (pathname.startsWith('/embed')) {
    if (isHeHost) return NextResponse.redirect(`https://${EN_HOST}${pathname}${req.nextUrl.search}`, { status: 308 });
    const res = NextResponse.next();
    res.headers.set('x-is-embed', '1');
    return res;
  }

  // ── Canonicalization: HTTPS + non-www ───────────────────────────────────────
  const isLocalhost = host === 'localhost' || host.startsWith('localhost:') || host.startsWith('127.0.0.1');
  const proto = req.headers.get('x-forwarded-proto') ?? 'https';
  const hasWww = host.startsWith('www.');
  const canonicalHost = hasWww ? host.slice(4) : host;
  if (!isLocalhost && (proto !== 'https' || hasWww)) {
    return NextResponse.redirect(
      `https://${canonicalHost}${pathname}${req.nextUrl.search}`,
      { status: 301 }
    );
  }

  if (isHeHost && RETIRED_HE_PATHS.has(pathname)) return goneResponse();

  // A mistyped Russian address: "ru" was read as a licence plate and rendered an empty result.
  if (/^\/vehicle-lookup\/ru\/?$/.test(pathname)) {
    const url = isLocalhost ? new URL('/ru/vehicle-lookup', req.url) : `https://${HE_HOST}/ru/vehicle-lookup`;
    return NextResponse.redirect(url, { status: 301 });
  }

  // ── Russian site (/ru) ──────────────────────────────────────────────────────
  // Path-based third language on carissues.co.il only. Every public page exists under /ru:
  // /ru/<path> is served by the page at /<path>, and the x-locale request header makes it
  // render in Russian (getHostLocale, the root layout). The home page, the plate check and
  // the comparisons have route files of their own in src/app/ru. No cookie or geo redirects
  // apply under /ru.
  if (pathname === '/ru' || pathname.startsWith('/ru/')) {
    if (isEnHost) {
      return NextResponse.redirect(`https://${HE_HOST}${pathname}${req.nextUrl.search}`, { status: 301 });
    }
    const path = pathname.slice(3).replace(/\/+$/, '') || '/';
    if (!hasRuPage(path)) return ruNotFoundResponse();
    const stop = await catalogueCheck(req, path, '/ru', ruNotFoundResponse);
    if (stop) return stop;
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set('x-locale', 'ru');
    if (path === '/' || /^\/vehicle-lookup(\/|$)/.test(path) || /^\/cars\/compare\/./.test(path)) {
      return NextResponse.next({ request: { headers: requestHeaders } });
    }
    const target = req.nextUrl.clone();
    target.pathname = path;
    return NextResponse.rewrite(target, { request: { headers: requestHeaders } });
  }

  // ── Arabic pilot (/ar) ──────────────────────────────────────────────────────
  // Only the plate check exists in Arabic, on carissues.co.il. Same x-locale mechanism as /ru.
  if (pathname === '/ar' || pathname.startsWith('/ar/')) {
    if (isEnHost) return NextResponse.redirect(`https://${HE_HOST}${pathname}${req.nextUrl.search}`, { status: 301 });
    if (/^\/ar\/?$/.test(pathname)) {
      const url = req.nextUrl.clone();
      url.pathname = '/ar/vehicle-lookup';
      return NextResponse.redirect(url, { status: 302 }); // temporary: a home page may come later
    }
    if (!/^\/ar\/vehicle-lookup(\/[^/]+)?\/?$/.test(pathname)) return arNotFoundResponse();
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set('x-locale', 'ar');
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const stop = await catalogueCheck(req, pathname, '', () => notFoundResponse(isEnHost));
  if (stop) return stop;

  // ── Language routing - only on production domains ───────────────────────────
  if (!isHeHost && !isEnHost) return NextResponse.next();

  // Never redirect crawlers / AI agents / SEO tools - they see the page they requested
  const ua = req.headers.get('user-agent') ?? '';
  if (!ua || BOT_UA.test(ua)) {
    // ?clang= and ?tab= duplicates: send crawlers to the clean URL so they fold into the canonical page.
    const cleanSearch = crawlerCleanSearch(pathname, req.nextUrl.search);
    if (cleanSearch !== null) {
      const clean = req.nextUrl.clone();
      clean.search = cleanSearch;
      return NextResponse.redirect(clean, { status: 301 });
    }
    return NextResponse.next();
  }

  // If user explicitly toggled language (?clang=1), set a preference cookie and
  // serve the page directly (no redirect). Client-side JS cleans up the param.
  // NOTE: We intentionally do NOT redirect here because Set-Cookie headers on
  // redirect responses can be stripped by Cloudflare before reaching the browser.
  if (searchParams.get('clang') === '1') {
    const res = NextResponse.next();
    res.cookies.set(PREF_COOKIE, isEnHost ? 'en' : 'he', {
      maxAge: ONE_YEAR,
      path: '/',
      sameSite: 'lax',
      secure: true,
    });
    return res;
  }

  // Respect an explicit preference cookie (set only by the user's own toggle)
  const pref = req.cookies.get(PREF_COOKIE)?.value;
  if (pref === 'en' && isEnHost) return NextResponse.next();
  if (pref === 'he' && isHeHost) return NextResponse.next();
  if (pref === 'en' && isHeHost) {
    return NextResponse.redirect(`https://${EN_HOST}${pathname}${req.nextUrl.search}`, { status: 302 });
  }
  if (pref === 'he' && isEnHost) {
    return NextResponse.redirect(`https://${HE_HOST}${pathname}${req.nextUrl.search}`, { status: 302 });
  }

  // No geo redirects: carissues.co.il shows non-Israeli visitors a dismissible "English
  // version" banner (EnglishVersionBanner), and en.carissues.co.il always serves English,
  // also to visitors in Israel who asked for it (e.g. by typing carissues.net).

  return NextResponse.next();
}

export const config = {
  matcher: [
    // All paths except Next.js internals, API routes and static files. Root .txt/.xml files
    // (robots.txt, llms.txt, sitemap*.xml, IndexNow keys) must never be redirected.
    '/((?!api/|_next/static|_next/image|favicon|robots\\.txt|llms\\.txt|sitemap|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|ttf|txt|xml)).*)',
  ],
};
