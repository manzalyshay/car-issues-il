/**
 * The "from" list price in Israel, as the model page's hero shows it. Pure, so that page titles
 * and descriptions never promise a price the page itself doesn't have.
 */
export interface IsraelPrice { price: number; year: number | null }

interface Curated { on_sale_il?: boolean; price_from_ils?: number; price_year?: number }

/** List prices below this are bad scraped data (e.g. monthly lease figures). */
const MIN_PLAUSIBLE_ILS = 20_000;

/** Null when the model is no longer sold in Israel or has no sourced list price. */
export function israelPriceFrom(
  curated: Curated | null | undefined,
  trims: { priceIls?: number | null; modelYear?: number | null }[],
): IsraelPrice | null {
  if (curated?.on_sale_il === false) return null;
  if (typeof curated?.price_from_ils === 'number') {
    return curated.on_sale_il === true ? { price: curated.price_from_ils, year: curated.price_year ?? null } : null;
  }
  const priced = trims.filter((t) => (t.priceIls ?? 0) >= MIN_PLAUSIBLE_ILS);
  if (!priced.length) return null;
  const year = priced.reduce<number | null>((y, t) => (t.modelYear != null && (y == null || t.modelYear > y) ? t.modelYear : y), null);
  const current = priced.filter((t) => year == null || t.modelYear == null || t.modelYear === year);
  return { price: Math.min(...current.map((t) => t.priceIls!)), year };
}

export const fmtIlsEn = (n: number) => `₪${n.toLocaleString('en-US')}`;
