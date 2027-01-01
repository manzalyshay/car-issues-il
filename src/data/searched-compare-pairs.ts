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

  // Search Console 2026-09-16 to 2026-12-14 (impressions, avg position): searches that
  // name both models, 8+ impressions, pair not listed yet.
  ['renault/clio', 'toyota/yaris'],          // 358, 4.7
  ['renault/arkana', 'toyota/chr'],          // 70, 3.3
  ['bmw/series3', 'mercedes/c-class'],       // 67, 8.4
  ['opel/corsa', 'renault/clio'],            // 50, 5.9
  ['mazda/mazda3', 'nissan/sentra'],         // 34, 7.9
  ['renault/clio', 'skoda/fabia'],           // 33, 5.2
  ['peugeot/2008', 'renault/captur'],        // 32, 4.3
  ['bmw/ix', 'tesla/model-x'],               // 25, 62.3
  ['opel/astra', 'opel/corsa'],              // 22, 12.3
  ['byd/atto3', 'byd/sealion6'],             // 20, 15.1
  ['nissan/juke', 'suzuki/vitara'],          // 19, 7.8
  ['bmw/series4', 'mercedes/cle'],           // 17, 55.2
  ['volvo/xc40', 'volvo/xc60'],              // 17, 53.1
  ['honda/hrv', 'toyota/rav4'],              // 14, 12.3
  ['mazda/cx5', 'volkswagen/tiguan'],        // 12, 5.3
  ['hyundai/kona', 'renault/captur'],        // 12, 4.8
  ['nissan/qashqai', 'toyota/chr'],          // 12, 23.0
  ['bmw/ix', 'bmw/ix1'],                     // 10, 10.5
  ['nissan/x-trail', 'toyota/rav4'],         // 10, 43.4
  ['toyota/chr', 'volkswagen/troc'],         // 10, 9.2
  ['chery/tiggo8', 'mg/mgs9'],               // 9, 9.1
  ['nissan/sentra', 'toyota/corolla'],       // 9, 3.9
  ['ford/kuga', 'toyota/corolla-cross'],     // 8, 7.5
  ['xpeng/g6', 'xpeng/p7'],                  // 8, 4.8
  ['bmw/x1', 'volvo/xc60'],                  // 8, 13.6
  ['honda/jazz', 'toyota/yaris'],            // 8, 20.8
  ['hyundai/i20', 'hyundai/i30'],            // 8, 7.1
  ['seat/arona', 'suzuki/vitara'],           // 8, 28.3
  // Same, but the page was noindex (also allowlisted in seoIndexing.ts):
  ['tesla/model-s', 'xpeng/g9'],             // 30, 6.7
  ['byd/tang', 'xpeng/g9'],                  // 27, 5.5
  ['byd/tang', 'xpeng/p7'],                  // 24, 5.8
  ['tesla/model-s', 'xpeng/p7'],             // 21, 5.0
  ['audi/q4-etron', 'bmw/ix1'],              // 18, 7.6
  ['audi/q5', 'bmw/x4'],                     // 18, 7.7
  ['byd/han', 'xpeng/g9'],                   // 16, 8.7
  ['tesla/model-x', 'xpeng/g6'],             // 14, 3.6
  ['hyundai/santa-fe', 'nissan/x-trail'],    // 13, 5.2
  ['tesla/model-y', 'xpeng/p7'],             // 10, 2.0
  ['bmw/x5', 'mercedes/gle'],                // 8, 12.3
  // English pages with Google impressions (Nov 2026) that the policy had made noindex:
  ['fiat/panda', 'toyota/yaris'],          // 'fiat panda vs toyota yaris', 65 impr., pos 7
  ['toyota/camry', 'volkswagen/passat'],   // 'vw passat vs toyota camry', 15 impr.
  ['toyota/corolla-cross', 'volkswagen/tiguan'], // 19 impr.
  // Clicked in Search Console 2026-08-17 to 2026-11-14 (clicks, impressions), then served noindex:
  ['chevrolet/spark', 'suzuki/swift'],              // 4, 47
  ['honda/jazz', 'suzuki/vitara'],                  // 4, 23
  ['hyundai/tucson', 'mazda/cx5'],                  // 4, 89
  ['hyundai/tucson', 'tesla/model-y'],              // 4, 23
  ['jeep/wrangler', 'toyota/land-cruiser'],         // 4, 59
  ['kia/sportage', 'tesla/model-y'],                // 4, 18
  ['lexus/nx', 'volkswagen/tiguan'],                // 4, 8
  ['mazda/cx3', 'seat/ibiza'],                      // 4, 24
  ['skoda/octavia', 'tesla/model-3'],               // 4, 30
  ['chevrolet/spark', 'mitsubishi/space-star'],     // 3, 36
  ['cupra/formentor', 'seat/ibiza'],                // 3, 11
  ['geely/coolray', 'toyota/corolla'],              // 3, 9
  ['hyundai/kona', 'skoda/scala'],                  // 3, 15
  ['hyundai/santa-fe', 'skoda/kodiaq'],             // 3, 59
  ['kia/niro', 'mazda/cx5'],                        // 3, 53
];
