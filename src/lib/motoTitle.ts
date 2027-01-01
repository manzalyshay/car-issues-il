/**
 * Hebrew <title> and meta description for a bike page (/motorcycles/<make>/<model>).
 *
 * Search Console (2 - 29 Dec 2026): these pages are found mostly by the English model name
 * ("z900", "xmax 125", "2018 kawasaki z900"), so the title carries the English name too, like
 * the car pages (modelTitle.ts). Titles stay within 60 characters (no "| CarIssues" suffix).
 *
 * Problems and owner opinions are promised only when the page has them: an owners' summary
 * (MotoAiSummary) or reviews written on the site. Other bikes have recalls and registry data.
 */
export interface MotoNames { makeHe: string; modelHe: string; makeEn: string; modelEn: string }

/** "פורזה 350" in both languages: "הונדה פורזה 350 (Honda Forza 350)"; one name when they are the same. */
function bothNames(n: MotoNames): { he: string; both: string } {
  const he = `${n.makeHe} ${n.modelHe}`;
  // "Tracer 7 / Tracer 700" -> "Tracer 7"
  const en = `${n.makeEn} ${n.modelEn.split(' / ')[0]}`;
  return { he, both: he === en ? he : `${he} (${en})` };
}

export function hebrewMotoTitle(names: MotoNames, hasOpinions: boolean, max = 60): string {
  const { he, both } = bothNames(names);
  const tails = hasOpinions
    ? ['בעיות נפוצות, ריקולים וחוות דעת', 'בעיות, ריקולים וחוות דעת', 'בעיות וחוות דעת']
    : ['ריקולים ונתוני רישוי בישראל', 'ריקולים ונתונים בישראל', 'ריקולים ונתונים'];
  const candidates = [both, he].flatMap((name) => tails.map((tail) => `${name}: ${tail}`));
  return candidates.find((t) => t.length <= max) ?? candidates[candidates.length - 1];
}

export function hebrewMotoDescription(
  names: MotoNames,
  { siteReviews, summaryOwners, onRoad }: {
    siteReviews: number;
    /** Owners behind the MCN summary; null when the bike has no summary. */
    summaryOwners: number | null;
    onRoad: number | null;
  },
): string {
  const parts: string[] = [];
  if (siteReviews > 0) parts.push(siteReviews === 1 ? 'ביקורת בעלים אחת' : `${siteReviews} ביקורות בעלים`);
  if (summaryOwners !== null) {
    parts.push(summaryOwners >= 5
      ? `סיכום של ${summaryOwners} ביקורות בעלים ומבחנים מאתר MCN, יתרונות, חסרונות ותקלות שדווחו`
      : 'סיכום ביקורות ומבחנים מאתר MCN, יתרונות וחסרונות');
  }
  parts.push('קריאות שירות (ריקולים) של משרד התחבורה');
  const road = onRoad ? ` ו-${onRoad.toLocaleString('he-IL')} כלים על הכביש בישראל` : '';
  return `${bothNames(names).both}: ${parts.join(', ')}${road}.`;
}
