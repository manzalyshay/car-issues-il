import { NextRequest, NextResponse } from 'next/server';
import { dbAll, dbRun } from '@/lib/db';
import { runWorkersAI } from '@/lib/workersAi';
import { getTrimSpecs } from '@/lib/trimSpecsDb';
import { subModels, subModelTrims, subModelName } from '@/lib/compareSubModels';
import { comparisonFacts, numbersOutsideFacts, unsupportedClaims } from '@/lib/aiComparisonFacts';

function canonicalKey(m1: string, mo1: string, m2: string, mo2: string) {
  const [a, b] = [`${m1}/${mo1}`, `${m2}/${mo2}`].sort();
  return { id: `${a}__${b}`, a, b };
}

async function generateComparison(
  nameA_he: string, nameB_he: string,
  nameA_en: string, nameB_en: string,
  locale: 'he' | 'en',
  facts: string,
): Promise<string | null> {
  // Only verified figures may be quoted: earlier texts invented specs and prices.
  const factRule = locale === 'he'
    ? (facts
      ? `\n\nנתונים מאומתים (מהיבואן ומחירוני רכב בישראל):\n${facts}\n\nאל תכתוב שום מספר שאינו מופיע ברשימה הזו (לא מידות, לא נפח תא מטען, לא כוחות סוס, לא מחירים ולא דירוגים). אם אתה מצטט מספר, העתק אותו בדיוק כפי שהוא, וכשאתה מציין תא מטען ציין גם את תצורת המושבים שבסוגריים.\nכל השוואה (מי זול יותר, חסכוני יותר, מרווח יותר בתא המטען, חזק יותר) חייבת להתאים ל"מסקנות מהנתונים". אל תטען דבר על מרחב פנים, אמינות, איכות בנייה או גודל הרכב - אין על כך נתון. כתוב "קרוסאובר" באותיות עבריות.`
      : '\n\nאל תכתוב מספרים כלל (לא מידות, לא נפח תא מטען, לא כוחות סוס, לא מחירים ולא דירוגים).')
    : (facts
      ? `\n\nVerified figures (from Israeli importer and price-list data):\n${facts}\n\nDo not write any number that is not in this list (no dimensions, trunk volumes, horsepower, prices or ratings). If you quote a number, copy it exactly, and when you mention the trunk, state the seat configuration given in brackets.\nEvery comparison (cheaper, more economical, bigger trunk, more powerful) must match "What the figures show". Make no claim about interior room, reliability, build quality or overall size: there is no figure for them.`
      : '\n\nDo not write any numbers at all (no dimensions, trunk volumes, horsepower, prices or ratings).');
  const prompt = (locale === 'he'
    ? `כתוב השוואה קצרה ומרוכזת בעברית בין ${nameA_he} לבין ${nameB_he}.
כלול:
- לאיזה קהל מתאים כל רכב
- בידול מרכזי בין שני הרכבים
- המלצה כללית - לאיזה נהג כל רכב מתאים יותר

2-3 פסקאות בלבד. טון מקצועי אך נגיש. אל תשתמש בכותרות.
דקדוק: לפני שם מותג לועזי (כגון BYD, Mitsubishi) אין לכתוב את אות היחס "מ" עם רווח (כמו "מ BYD") - יש לכתוב "מ-" עם מקף (למשל "מ-BYD") או לנסח מחדש עם "לעומת"/"בהשוואה ל-".`
    : `Write a concise comparison in English between the ${nameA_en} and the ${nameB_en}.
Include:
- Who each car is best suited for
- Key differentiators between the two
- Overall recommendation - which type of driver each suits best

2-3 paragraphs only. Professional but accessible tone. No headings.`) + factRule;

  // A text quoting a number outside the facts, or a claim no figure backs (interior room,
  // reliability), is retried, then dropped (not cached). Retries stop once the time budget
  // is spent, so the page's request never hangs for a minute.
  const deadline = Date.now() + GENERATE_BUDGET_MS;
  for (const temperature of [0.4, 0.3, 0.3, 0.2]) {
    if (Date.now() > deadline) break;
    try {
      const text = await runWorkersAI([{ role: 'user', content: prompt }], { max_tokens: 500, temperature });
      if (text && numbersOutsideFacts(text, facts).length === 0 && unsupportedClaims(text).length === 0) return text;
    } catch { /* try again */ }
  }
  return null;
}

/**
 * Time budget for writing a new text. Each Gemini call may take up to 20 s and there are
 * up to four attempts, so without it a request ran 9-40 s (Cloudflare, 2026-12-14): Googlebot
 * gave up on ~3,400 of them in 30 days (HTTP 499), reported as server errors.
 */
const GENERATE_BUDGET_MS = 12_000;

/**
 * Crawlers and preview agents get the stored text only, never a new generation: rendering
 * a compare page must not wait on an AI call, and crawls of thousands of pairs must not
 * spend the AI quota. Human visits write the missing texts.
 */
const CRAWLER_UA = /bot|crawl|spider|slurp|headless|lighthouse|inspectiontool|google-extended|facebookexternalhit|preview/i;

/** When compare pages started naming sub-models (deploy of c7148ba), UTC as stored by D1. */
const SUB_MODEL_SINCE = '2026-12-09 13:44:00';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const make1  = searchParams.get('make1') ?? '';
  const model1 = searchParams.get('model1') ?? '';
  const make2  = searchParams.get('make2') ?? '';
  const model2 = searchParams.get('model2') ?? '';
  const locale = (searchParams.get('locale') ?? 'he') as 'he' | 'en';
  const baseA_he = searchParams.get('nameAhe') ?? '';
  const baseB_he = searchParams.get('nameBhe') ?? '';
  const baseA_en = searchParams.get('nameAen') ?? '';
  const baseB_en = searchParams.get('nameBen') ?? '';

  if (!make1 || !model1 || !make2 || !model2) {
    return NextResponse.json({ error: 'Missing params' }, { status: 400 });
  }

  const { id } = canonicalKey(make1, model1, make2, model2);

  // Check cache
  const cached = await dbAll<{ comparison_he: string | null; comparison_en: string | null; created_at: string | null }>(
    'SELECT comparison_he, comparison_en, created_at FROM car_comparisons WHERE id = ?', id,
  ).catch(() => []);

  const field = locale === 'he' ? 'comparison_he' : 'comparison_en';
  // Texts written before sub-model naming name the whole model ("Kia Sportage") where the
  // page now compares one powertrain ("Kia Sportage Hybrid"): written again, once.
  const beforeSubModels = cached.length > 0 && (cached[0].created_at ?? '') < SUB_MODEL_SINCE;
  let trimsPair: Awaited<ReturnType<typeof getTrimSpecs>>[] | null = null;
  let stale = false;
  if (cached.length > 0 && cached[0][field] && beforeSubModels) {
    trimsPair = await Promise.all([getTrimSpecs(make1, model1), getTrimSpecs(make2, model2)]);
    const s = subModels(make1, model1, make2, model2, trimsPair[0], trimsPair[1]);
    stale = !!(s.a.suffix || s.b.suffix);
  }
  if (cached.length > 0 && cached[0][field] && !stale) {
    return NextResponse.json({ comparison: cached[0][field] }, {
      headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' },
    });
  }

  // Generate
  // Nothing new written: the old text is better than none.
  const fallback = stale ? cached[0][field] : null;
  if (!baseA_he || !baseB_he) {
    return NextResponse.json({ comparison: fallback });
  }
  if (CRAWLER_UA.test(req.headers.get('user-agent') ?? '')) {
    return NextResponse.json({ comparison: fallback }, { headers: { 'Cache-Control': 'private, no-store' } });
  }

  const [allTrimsA, allTrimsB] = trimsPair ?? await Promise.all([getTrimSpecs(make1, model1), getTrimSpecs(make2, model2)]);
  // Like for like by sub-model: the versions the page shows, named by powertrain when only
  // some are compared ("Kia Sportage Hybrid").
  const sub = subModels(make1, model1, make2, model2, allTrimsA, allTrimsB);
  const trimsA = subModelTrims(allTrimsA, sub.a);
  const trimsB = subModelTrims(allTrimsB, sub.b);
  const nameA_he = subModelName(sub.a, baseA_he, 'he');
  const nameB_he = subModelName(sub.b, baseB_he, 'he');
  const nameA_en = subModelName(sub.a, baseA_en, 'en');
  const nameB_en = subModelName(sub.b, baseB_en, 'en');
  const facts = locale === 'he'
    ? comparisonFacts(nameA_he, trimsA, nameB_he, trimsB, 'he')
    : comparisonFacts(nameA_en || nameA_he, trimsA, nameB_en || nameB_he, trimsB, 'en');
  const text = await generateComparison(nameA_he, nameB_he, nameA_en, nameB_en, locale, facts);
  if (!text) return NextResponse.json({ comparison: fallback });

  // Upsert
  const [ma1, mo1] = (canonicalKey(make1, model1, make2, model2).a).split('/');
  const [ma2, mo2] = (canonicalKey(make1, model1, make2, model2).b).split('/');
  const updateCol = locale === 'he' ? 'comparison_he' : 'comparison_en';
  const otherCol = locale === 'he' ? 'comparison_en' : 'comparison_he';
  // Replacing a pre-sub-model text: the other language's text is as old, so it goes too,
  // and the row is dated now.
  const restamp = beforeSubModels && stale ? `, ${otherCol}=NULL, created_at=CURRENT_TIMESTAMP` : '';
  await dbRun(
    `INSERT INTO car_comparisons (id, make1_slug, model1_slug, make2_slug, model2_slug, ${updateCol})
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET ${updateCol}=excluded.${updateCol}${restamp}`,
    id, ma1, mo1, ma2, mo2, text,
  ).catch(() => {});

  return NextResponse.json({ comparison: text }, {
    headers: { 'Cache-Control': 'public, s-maxage=3600' },
  });
}
