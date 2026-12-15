/**
 * Compare pairs people actually search for (Search Console queries containing
 * "vs" / "מול" / "או"), mapped to the site's make/model slugs.
 *
 * These are included in the sitemap and linked from model pages EVEN WHEN the two models
 * are in different categories (the automatic sitemap pairs only same-category models).
 *
 * ── Adding pairs for a new model launch ────────────────────────────────────────────
 * When a model is added to car_models, add ~5 entries pairing it with its obvious
 * rivals: same price band and body size first, then the best-selling model it is
 * cross-shopped against (e.g. a new Chinese EV crossover → Atto 3, MG4, Kona,
 * Model Y, Sealion 6). Use the exact slugs from car_models; order inside a pair
 * doesn't matter. Check Search Console a few weeks later and replace pairs nobody
 * searches for.
 */
export const SEARCHED_COMPARE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['chery/tiggo7', 'volvo/ex30'],          // 'chery tiggo 7 vs volvo ex30'
  ['byd/seal', 'tesla/model-3'],           // 'byd seal vs טסלה מודל 3'
  ['byd/sealion7', 'fiat/500e'],           // 'byd sealion 7 vs fiat 500e'
  ['omoda/omoda9', 'jaecoo/jaecoo8'],      // 'omoda 9 vs jaecoo 8'
  ['byd/atto3', 'hyundai/kona'],           // 'byd atto 3 מול יונדאי קונה חשמלית' (no separate Kona Electric model)
  ['mg/hs', 'mg/mg-zs'],                   // 'mg zs vs hs'
  ['hyundai/kona', 'toyota/corolla-cross'], // 'יונדאי קונה או טויוטה קורולה קרוס'

  // Search Console 2026-11-14 to 2026-12-11. Pages Google already shows (impressions,
  // avg position), not yet in TOP_COMPARE_PAIRS:
  ['jaecoo/jaecoo7', 'jaecoo/jaecoo8'],    // 259, 9.8
  ['hyundai/i10', 'kia/picanto'],          // 239, 7.7
  ['toyota/corolla-cross', 'toyota/rav4'], // 228, 4.9
  ['mg/ehs', 'mg/hs'],                     // 200, 16.0
  ['toyota/corolla', 'toyota/yaris-cross'], // 197, 5.9
  ['toyota/aygo', 'toyota/yaris'],         // 177, 5.8
  ['mazda/cx3', 'mazda/cx30'],             // 170, 6.1
  ['hyundai/i20', 'mazda/mazda2'],         // 148, 6.0
  ['nissan/juke', 'nissan/qashqai'],       // 133, 5.6
  // Searched by name, but the page ranks low:
  ['nissan/qashqai', 'nissan/x-trail'],    // 'nissan qashqai vs x trail', 40-49
  ['hyundai/accent', 'hyundai/elantra'],   // 'hyundai elantra vs hyundai accent', 49-61
  ['hyundai/kona', 'toyota/yaris-cross'],  // 'hyundai kona vs toyota yaris cross', 24
  ['ford/ranger', 'toyota/hilux'],         // 'ford ranger vs toyota hilux', 48
  ['mg/hs', 'mg/mgs9'],                    // 'mg hs vs mg s9'
  ['hyundai/bayon', 'seat/arona'],         // 'hyundai bayon vs seat arona'
  ['ford/kuga', 'toyota/rav4'],            // 'ford kuga vs toyota rav4'
];
