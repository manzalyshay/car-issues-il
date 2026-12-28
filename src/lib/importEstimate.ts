/**
 * Estimated personal-import price for models with no Israeli list price.
 *
 * One row per model in D1 `import_price_estimates`, written by
 * scripts/import-price-estimates.mjs: a retail price found abroad, with the market, the
 * exchange rate of the day and the source page. estimateImportIls() below turns it into
 * an Israeli on-the-road estimate, so every page shows the same figure.
 *
 * Shown with a "*" and a tooltip that says it is an estimate and how it was made. It is
 * never used as a list price: no "cheaper" verdicts, no price facts, no AI comparison input.
 */
import type { Tr } from './ru/makeTr';
import { dbAll } from './db';

export type EstimatePowertrain = 'petrol' | 'diesel' | 'hybrid' | 'phev' | 'electric';

export interface ImportEstimateInput {
  /** Retail price abroad, including that country's VAT. */
  foreignPrice: number;
  /** That country's VAT rate (0.19 for Germany), removed before Israeli taxes. */
  foreignVat: number;
  /** Shekels per unit of the foreign currency. */
  fx: number;
  powertrain: EstimatePowertrain;
  /** Israeli customs duty: 0 for cars made in the EU, US, UK or Korea; 0.07 otherwise. */
  customs: number;
  /** Shipping from Europe (true) or further away. */
  fromEurope: boolean;
}

/** Israeli rates used in the estimate (2026). */
export const IMPORT_RATES = {
  purchaseTax: 0.83,
  /** Electric cars: 48%, i.e. a reduction of 35 points capped at ₪22,000 (2026). */
  evReduction: 0.35,
  evReductionCap: 22_000,
  vat: 0.18,
  shippingEuropeIls: 8_000,
  shippingFarIls: 12_000,
  /** Import agent, standards check, licensing and registration. */
  feesIls: 10_000,
} as const;

export function estimateImportIls(i: ImportEstimateInput): number {
  const r = IMPORT_RATES;
  const cif = (i.foreignPrice / (1 + i.foreignVat)) * i.fx + (i.fromEurope ? r.shippingEuropeIls : r.shippingFarIls);
  const dutiable = cif * (1 + i.customs);
  let purchase = dutiable * r.purchaseTax;
  if (i.powertrain === 'electric') purchase -= Math.min(dutiable * r.evReduction, r.evReductionCap);
  const total = (dutiable + purchase) * (1 + r.vat) + r.feesIls;
  return Math.round(total / 5_000) * 5_000;
}

export interface ImportEstimate {
  ils: number;
  version: string | null;
  market: { he: string; en: string };
  foreignPrice: number;
  currency: string;
  powertrain: EstimatePowertrain;
  customs: number;
  sourceUrl: string | null;
  checkedAt: string | null;
}

interface Row {
  make_slug: string; model_slug: string; version: string | null;
  market_he: string; market_en: string; foreign_price: number; currency: string;
  foreign_vat: number; fx: number; from_europe: number;
  powertrain: EstimatePowertrain; customs: number;
  source_url: string | null; checked_at: string | null;
}

const CACHE_TTL_MS = 60 * 60 * 1000;
const g = globalThis as typeof globalThis & { _importEstimates?: { data: Map<string, ImportEstimate>; ts: number } };

export async function getAllImportEstimates(): Promise<Map<string, ImportEstimate>> {
  const now = Date.now();
  if (g._importEstimates && now - g._importEstimates.ts < CACHE_TTL_MS) return g._importEstimates.data;
  const rows = await dbAll<Row>('SELECT * FROM import_price_estimates').catch(() => [] as Row[]);
  const data = new Map(rows.map(r => [`${r.make_slug}/${r.model_slug}`, {
    ils: estimateImportIls({
      foreignPrice: r.foreign_price, foreignVat: r.foreign_vat, fx: r.fx,
      powertrain: r.powertrain, customs: r.customs, fromEurope: r.from_europe === 1,
    }),
    version: r.version,
    market: { he: r.market_he, en: r.market_en },
    foreignPrice: r.foreign_price, currency: r.currency,
    powertrain: r.powertrain, customs: r.customs,
    sourceUrl: r.source_url, checkedAt: r.checked_at,
  } satisfies ImportEstimate]));
  g._importEstimates = { data, ts: now };
  return data;
}

export async function getImportEstimate(makeSlug: string, modelSlug: string): Promise<ImportEstimate | null> {
  return (await getAllImportEstimates()).get(`${makeSlug}/${modelSlug}`) ?? null;
}

const PT_HE: Record<EstimatePowertrain, string> = { petrol: 'בנזין', diesel: 'דיזל', hybrid: 'היברידי', phev: 'פלאג-אין', electric: 'חשמלי' };
const PT_EN: Record<EstimatePowertrain, string> = { petrol: 'petrol', diesel: 'diesel', hybrid: 'hybrid', phev: 'plug-in hybrid', electric: 'electric' };
const CUR: Record<string, string> = { EUR: '€', USD: '$', GBP: '£', CNY: '¥' };

/** Shown price and tooltip text for an estimate. */
export function importEstimateText(e: ImportEstimate, isHe: boolean, tr: Tr, short = false) {
  const k = Math.round(e.ils / 1000);
  const label = short
    ? `₪${k.toLocaleString()}K` // same format as the list prices in the compare table; the "*" marks it
    : (isHe ? `כ-${e.ils.toLocaleString('he-IL')} ₪` : `~₪${e.ils.toLocaleString(tr('en-US'))}`);
  const foreign = `${CUR[e.currency] ?? ''}${e.foreignPrice.toLocaleString('en-US')}${CUR[e.currency] ? '' : ` ${e.currency}`}`;
  const tax = e.powertrain === 'electric' ? (isHe ? 'מס קנייה 48% (חשמלי, עד הטבה של ₪22,000)' : tr('48% purchase tax (electric, reduction capped at ₪22,000)')) : (isHe ? 'מס קנייה 83%' : tr('83% purchase tax'));
  const customs = e.customs > 0 ? (isHe ? `מכס ${Math.round(e.customs * 100)}%, ` : tr`${Math.round(e.customs * 100)}% customs, `) : '';
  const version = e.version ? ` (${e.version}${isHe ? ', ' + PT_HE[e.powertrain] : ', ' + tr(PT_EN[e.powertrain])})` : ` (${isHe ? PT_HE[e.powertrain] : tr(PT_EN[e.powertrain])})`;
  return {
    label,
    title: isHe ? 'הערכה ליבוא אישי, לא מחיר מחירון' : tr('Personal-import estimate, not a list price'),
    lines: isHe ? [
      `הדגם אינו נמכר בישראל עם מחיר מחירון. ההערכה מחושבת ממחיר המכירה ב${e.market.he}: ${foreign}${version}.`,
      `החישוב: המחיר בלי המע"מ המקומי, הובלה וביטוח, ${customs}${tax}, מע"מ 18% וכ-₪10,000 עמלות יבוא, תקינה ורישוי.`,
      'לא כולל הטבת מס ירוק ומס יוקרה. המחיר בפועל עשוי להיות שונה.',
    ] : [
      tr`This model has no Israeli list price. The estimate starts from its retail price in ${tr(e.market.en)}: ${foreign}${version}.`,
      tr`Method: that price without local VAT, plus shipping and insurance, ${customs}${tax}, 18% VAT and about ₪10,000 in import, standards and licensing fees.`,
      tr('Excludes the green-tax credit and luxury tax. The real cost may differ.'),
    ],
    source: e.sourceUrl ? { name: isHe ? 'מקור המחיר' : tr('Price source'), url: e.sourceUrl } : null,
  };
}
