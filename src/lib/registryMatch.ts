/**
 * Matches a Ministry of Transport registry car (Hebrew make + English commercial name)
 * to a catalogue model. Pure, so it can be tested without a database.
 */

export interface CatalogueModel { slug: string; name_en: string }

// Registry spellings that are not a single word, or that the one-word map in
// vehicleLookup.ts lacks. Compared as a prefix, after normalizeMake().
const MAKE_PREFIXES: [string, string][] = [
  ['מ ג י', 'mg'], ['מג י', 'mg'], ['מגי', 'mg'],
  ['בי ווי די', 'byd'],
  ['ב מ וו', 'bmw'],
  ['סיטרואן', 'citroen'],
  ['גאקו', 'jaecoo'],
  ['וולבו', 'volvo'],
  ['אודי', 'audi'],
  ['לנדרובר', 'land-rover'],
  ['לינק אנד קו', 'lynk-co'],
  ['אקספנג', 'xpeng'],
  ['ליפמוטור', 'leapmotor'],
  ['אומודה', 'omoda'],
  ['דיפאל', 'deepal'],
  ['פולסטאר', 'polestar'],
  ['סקיוול', 'skywell'],
  ['קיי גי מובילי', 'kgm'],
  ['סאנגיונג', 'ssangyong'],
  ['איסוזו', 'isuzu'],
  ['דייהטסו', 'daihatsu'],
  ['קאדילאק', 'cadillac'],
  ['ביואיק', 'buick'],
  ['מקסוס', 'maxus'],
  ['למבורגיני', 'lamborghini'],
  ['מרוטי סוזוקי', 'suzuki'],
  ['פולקסווגן', 'volkswagen'],
];

/** Drops geresh/quote marks; dots and hyphens become spaces ("מ.ג'י סין" -> "מ גי סין"). */
const normalizeMake = (s: string) =>
  s.replace(/['׳"״`’]/g, '').replace(/[.\-־]/g, ' ').replace(/\s+/g, ' ').trim();

const NORMALIZED_PREFIXES = MAKE_PREFIXES.map(([he, slug]) => [normalizeMake(he), slug] as const)
  .concat([['מ גי', 'mg']]);

export function makeFromRegistry(tozeretNm: string): string | null {
  const name = `${normalizeMake(tozeretNm)} `;
  return NORMALIZED_PREFIXES.find(([he]) => name.startsWith(`${he} `))?.[1] ?? null;
}

// The make as it may be repeated at the start of the commercial name ("BYD ATTO 2", "LYNKCO 02").
const makePattern = (makeSlug: string) =>
  new RegExp(`^(?:${makeSlug.toUpperCase().split('-').join('[\\s-]*')}${makeSlug === 'mercedes' ? '(?:[\\s-]*BENZ)?' : ''})[\\s-]*`);

function tokens(makeSlug: string, raw: string): string[] {
  let s = raw.toUpperCase().replace(/\./g, ' ').trim();
  s = s.replace(makePattern(makeSlug), '') || s;
  if (makeSlug === 'land-rover') {
    s = s.replace(/^R(?:ANGE)?\s*R(?:OVER)?\s+/, 'RANGE ROVER ').replace(/\bSPO\w*$/, 'SPORT');
  }
  return s
    .replace(/(\d)([A-Z]{3,})/g, '$1 $2') // "TIGGO8PRO" -> "TIGGO8 PRO"
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);
}

// A word right after the model name that makes it a different car: a C3 AIRCROSS is not a C3.
const DIFFERENT_CAR = /^(?:PICASSO|AIRCROSS|CACTUS|CROSS|SPACETOURER|SURF|VERSO|U|\d)$/;

// Sold under another name elsewhere, which is the name the catalogue uses.
const ALIASES: Record<string, [RegExp, string][]> = {
  audi: [[/^Q8 E-?TRON\b/, 'etron']],
  byd: [[/^(?:BYD )?SEAL U\b/, 'sealion6']],
  citroen: [[/^(?:GRAND )?C4 PICASSO\b/, 'c4-spacetourer']],
};

/**
 * The model whose full name opens the commercial name, longest first
 * ("COROLLA CROSS HYBRID" -> Corolla Cross, never Corolla). null when nothing matches for sure.
 */
export function exactModel(makeSlug: string, kinuy: string, models: CatalogueModel[]): string | null {
  const upper = kinuy.toUpperCase().trim();
  const alias = ALIASES[makeSlug]?.find(([re]) => re.test(upper))?.[1];
  if (alias) return models.some(m => m.slug === alias) ? alias : null;

  if (makeSlug === 'bmw') {
    const series = upper.match(/^(\d)\d{2}[A-Z]{0,2}\b/)?.[1]; // 318I, 530E
    if (series) return models.find(m => m.slug === `series${series}`)?.slug ?? null;
  }

  const car = tokens(makeSlug, kinuy);
  let best: { slug: string; length: number } | null = null;
  for (const m of models) {
    for (const name of [m.name_en, m.slug]) {
      const wanted = tokens(makeSlug, name).join('');
      if (!wanted) continue;
      let joined = '';
      for (let i = 0; i < car.length && joined.length < wanted.length; i++) {
        joined += car[i];
        if (joined !== wanted) continue;
        if (!DIFFERENT_CAR.test(car[i + 1] ?? '') && wanted.length > (best?.length ?? 0)) {
          best = { slug: m.slug, length: wanted.length };
        }
      }
    }
  }
  return best?.slug ?? null;
}
