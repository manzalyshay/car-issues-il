/**
 * Hebrew <title> for a model hub page (/cars/<make>/<model>), kept to 60 characters
 * (no "| CarIssues" suffix).
 *
 * Search Console (90 days to 2026-11-14) shows the hub pages are found for the bare
 * model name, in Hebrew AND in English ("מאזדה 3", "mazda 3", "hyundai i20", "kia stonic"),
 * so the title carries both names. The year range is left out: year-specific queries
 * belong to the /<year> pages, and "מאזדה 3 2014-2026" read as a different model name.
 *
 * Tried in order, first one that fits wins:
 *   1. "<make> <model> (<Make Model>) — חוות דעת, בעיות נפוצות ומחיר"
 *   2. "<make> <model> (<Make Model>) — חוות דעת ובעיות נפוצות"
 *   3. "<make> <model> — <tail>"   (no English)
 *   4. "<model> — <tail>"           (make dropped, only for model names of 3+ chars)
 * "ומחיר" only when the model has an Israeli trim price.
 */
export function hebrewModelTitle(
  makeHe: string, modelHe: string, makeEn: string, modelEn: string, hasPrice: boolean, max = 60,
): string {
  const longTail = hasPrice ? 'חוות דעת, בעיות נפוצות ומחיר' : 'חוות דעת ובעיות נפוצות';
  const shortTail = 'חוות דעת ובעיות נפוצות';
  const en = englishName(makeEn, modelEn);
  const he = `${makeHe} ${modelHe}`;
  const candidates = [
    `${he} (${en}) — ${longTail}`,
    `${he} (${en}) — ${shortTail}`,
    `${he} — ${longTail}`,
    ...(modelHe.length >= 3 ? [`${modelHe} — ${longTail}`] : []),
  ];
  return candidates.find((t) => t.length <= max) ?? candidates[candidates.length - 1];
}

/** "Mazda Mazda3" -> "Mazda3" */
function englishName(makeEn: string, modelEn: string): string {
  return modelEn.toLowerCase().startsWith(makeEn.toLowerCase()) ? modelEn : `${makeEn} ${modelEn}`;
}

/**
 * Hebrew <title> for a model-year page (/cars/<make>/<model>/<year>), kept to 60 characters
 * (no "| CarIssues" suffix).
 *
 * Search Console (20 Nov - 19 Dec 2026): these pages rank for new-car searches typed in either
 * language ("jetour t2 מחיר", "jimny 2026", "ג'ימני 2026", "גאקו 8"), mostly about the price. So the
 * title keeps "<name> <year>" together, adds the English name, and shows the price range.
 */
export function hebrewYearTitle(
  makeHe: string, modelHe: string, makeEn: string, modelEn: string, year: number,
  minPrice: number | null, maxPrice: number | null, max = 60,
): string {
  const he = `${makeHe} ${modelHe} ${year}`;
  const heEn = `${he} (${englishName(makeEn, modelEn)})`;
  let candidates: string[];
  if (minPrice) {
    const [lo, hi] = [minPrice, maxPrice ?? minPrice].map((p) => Math.round(p / 1000));
    const price = hi > lo ? `₪${lo}K-₪${hi}K` : `₪${lo}K`;
    candidates = [
      `${heEn}: מחיר ${price}, חוות דעת ואמינות`,
      `${heEn}: מחיר ${price} וחוות דעת`,
      `${he}: מחיר ${price}, חוות דעת ואמינות`,
      `${he}: מחיר ${price} וחוות דעת`,
    ];
  } else {
    candidates = [
      `${heEn} – מחיר, חוות דעת ואמינות`,
      `${heEn} – מחיר וחוות דעת`,
      `${he} – מחיר, חוות דעת ואמינות`,
      `${he} – מחיר וחוות דעת`,
    ];
  }
  return candidates.find((t) => t.length <= max) ?? candidates[candidates.length - 1];
}

/** "ביקורת בעלים אחת" / "3 ביקורות בעלים"; '' when there are none. */
export function ownerReviewsHe(count: number): string {
  if (count <= 0) return '';
  return count === 1 ? 'ביקורת בעלים אחת' : `${count} ביקורות בעלים`;
}

/**
 * English <title> for a model page with an Israeli list price, kept to 60 characters
 * (no "| CarIssues" suffix). The English site competes on what only an Israeli site has:
 * Search Console (Oct - Dec 2026) shows "geely monjaro israel", "jetour israel price" and
 * "byd atto 3 price israel 2026", while generic "<model> review" searches go to global sites.
 */
export function englishModelTitle(makeEn: string, modelEn: string, max = 60): string {
  const name = englishName(makeEn, modelEn);
  const candidates = [
    `${name} in Israel: Price, Reviews & Common Problems`,
    `${name} in Israel: Price, Reviews & Problems`,
    `${name} in Israel: Price & Reviews`,
  ];
  return candidates.find((t) => t.length <= max) ?? candidates[candidates.length - 1];
}

/** Same for a model-year page whose year has Israeli list prices. */
export function englishYearTitle(makeEn: string, modelEn: string, year: number, max = 60): string {
  const name = `${englishName(makeEn, modelEn)} ${year}`;
  const candidates = [
    `${name}: Price in Israel, Trims & Common Problems`,
    `${name}: Price in Israel, Trims & Problems`,
    `${name}: Price in Israel`,
  ];
  return candidates.find((t) => t.length <= max) ?? candidates[candidates.length - 1];
}
