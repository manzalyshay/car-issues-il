/**
 * Matching Ministry of Transport data to our car_trims rows, for scripts/sync-gov-prices.mjs.
 *
 * Model: by make (WLTP `tozar`) and commercial name (`kinuy_mishari`), whose spelling varies a lot
 * ("R.ROVER EVOQE", "FIAT TIPO", "330E XDRIVE"): the name is cleaned and matched to the most
 * specific of our model slugs, or to a pattern below.
 *
 * Trim: our trim names come from auto.co.il ("אוט', 1.0 ל' טורבו, Prime Plus") while the Ministry
 * has a trim level ("PRIME PLUSFL") plus engine, power, gearbox, fuel, drive and seats. A WLTP row
 * fits a trim when the level starts one of the name's comma segments and nothing else contradicts.
 */
export const MAKES = {
  'alfa-romeo': ['אלפא רומיאו'], audi: ['אאודי', 'אודי'], bmw: ['ב מ וו'], byd: ['בי ווי די'], cadillac: ['קאדילאק'],
  chery: ["צ'רי"], chevrolet: ['שברולט'], citroen: ['סיטרואן'], cupra: ['קופרה', 'סיאט'],
  dacia: ["דאצ'יה", 'דאציה'], daihatsu: ['דייהטסו'], deepal: ['דיפאל'], fiat: ['פיאט'], ford: ['פורד'],
  gac: ['גי.איי.סי', 'איון'], geely: ["ג'ילי"], genesis: ['יונדאי'], haval: ['גרייט וול'], honda: ['הונדה'],
  hyundai: ['יונדאי'], infiniti: ['ניסאן'], isuzu: ['איסוזו'], jaecoo: ["ג'אקו"], jeep: ["ג'יפ", "ג'יפ אוונג'ר", 'פיאט'],
  kgm: ["קיי ג'י מובילי", 'סאנגיונג'], kia: ['קיה'], lamborghini: ['למבורגיני'], 'land-rover': ['לנדרובר', 'רובר'],
  leapmotor: ['ליפמוטור'], lexus: ['לקסוס'], 'lynk-co': ['לינק אנד קו'], maserati: ['מזארטי'], maxus: ['מקסוס'], mazda: ['מזדה'],
  mercedes: ['מרצדס', 'מרצדס בנץ'], mg: ["מ.ג'י"], mini: ['ב מ וו', 'מיני'], mitsubishi: ['מיצובישי'], nissan: ['ניסאן'],
  omoda: ['אומודה', "צ'רי"], opel: ['אופל'], peugeot: ["פיג'ו"], polestar: ['פולסטאר'], porsche: ['פורשה'], renault: ['רנו'],
  seat: ['סיאט'], skoda: ['סקודה'], skywell: ['סקיוול'], ssangyong: ['סאנגיונג', "קיי ג'י מובילי"], subaru: ['סובארו'],
  suzuki: ['סוזוקי', 'מרוטי סוזוקי'], tesla: ['טסלה'], toyota: ['טויוטה'], volkswagen: ['פולקסווגן'], volvo: ['וולבו'], xpeng: ['אקספנג'],
};

// Words dropped from the start of kinuy_mishari before matching ("FIAT TIPO" -> "TIPO").
const STRIP = /^(FIAT|LEXUS|LEXUX|NISSAN|BYD|MAXUS|LYNK AND CO|LYNK ?CO|ALFA|BMW|MERCEDES|MB|AMG|INFINITI|TOYOTA|HYUNDAI|KIA|SKODA|VW|OPEL|PEUGEOT|CITROEN|RENAULT|MAZDA|SUZUKI|HONDA|VOLVO|TESLA|SUBARU|GENESIS|MITSUBISHI|CHEVROLET|FORD|JEEP|PORSCHE|DACIA|SEAT|AUDI)\b\s*/;
export const norm = s => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const clean = k => { let s = (k || '').toUpperCase().trim(); for (let i = 0; i < 3; i++) s = s.replace(STRIP, ''); return norm(s); };

// Pattern on the cleaned name, for models whose slug is not a prefix of the Ministry's name.
const RR = n => /ROVER|^RR|^RANGER|^RANG/.test(n) && !/DISCOV|DEFEN|EVO|EVQ|VELAR|ELAR/.test(n);
const PATTERNS = {
  'bmw/series1': n => /^1\d\d/.test(n), 'bmw/series2': n => /^2\d\d/.test(n), 'bmw/series3': n => /^3\d\d/.test(n),
  'bmw/series4': n => /^4\d\d/.test(n), 'bmw/series5': n => /^5\d\d/.test(n),
  'bmw/ix': n => /^IX(?!\d)/.test(n),
  'mercedes/a-class': n => /^A\d/.test(n), 'mercedes/b-class': n => /^B\d/.test(n),
  'mercedes/c-class': n => /^C\d/.test(n), 'mercedes/e-class': n => /^E\d/.test(n),
  'mercedes/s-class': n => /^S\d|^MAYBACHS/.test(n), 'mercedes/g-class': n => /^G\d/.test(n),
  'mercedes/ml-class': n => /^ML\d/.test(n), 'mercedes/v-class': n => /^V\d/.test(n),
  'mercedes/glc': n => /^GLC/.test(n) && !/COUPE/.test(n), 'mercedes/glc-coupe': n => /^GLC.*COUPE/.test(n),
  'mercedes/gle': n => /^GLE/.test(n) && !/COUPE/.test(n), 'mercedes/gle-coupe': n => /^GLE.*COUPE/.test(n),
  'mercedes/eqe': n => /^EQE/.test(n) && !/SUV/.test(n), 'mercedes/eqe-suv': n => /^EQE.*SUV/.test(n),
  'mercedes/eqs': n => /^EQS/.test(n) && !/SUV/.test(n), 'mercedes/eqs-suv': n => /^EQS.*SUV/.test(n),
  'land-rover/range-rover-evoque': n => /EVO|EVQ/.test(n), 'land-rover/range-rover-velar': n => /VELAR|ELAR/.test(n),
  'land-rover/range-rover-sport': n => RR(n) && /SPORT|SPOR|SPOE|ROVERSP|RRS|RSPORT|RSP/.test(n),
  'land-rover/range-rover': n => RR(n) && !/SPORT|SPOR|SPOE|ROVERSP|RRS|RSPORT|RSP/.test(n),
  'land-rover/discovery-sport': n => /DISCOV.*SPORT/.test(n), 'land-rover/discovery': n => /DISCOV/.test(n) && !/SPORT/.test(n),
  'land-rover/defender': n => /DEFEN|DEFF/.test(n),
  'mitsubishi/pajero-sport': n => /MONTEROSPORT|PAJEROSPORT/.test(n),
  'mitsubishi/pajero': n => /^PAJERO/.test(n) && !/SPORT/.test(n),
  'mitsubishi/l200': n => /^L200/.test(n),
  'alfa-romeo/giulietta': n => /^GIUL?ETTA/.test(n), 'alfa-romeo/giulia': n => /^GI?ULIA(?!ETTA)/.test(n) || /^GULIA/.test(n),
  'isuzu/mu-x': n => /^MUX/.test(n), 'isuzu/d-max': n => /^DMAX/.test(n),
  'mg/mg-zs': n => /^ZS/.test(n) || /^MGZS/.test(n), 'mg/hs': n => /^HS|^MGHS/.test(n), 'mg/ehs': n => /^EHS/.test(n),
  'mg/mgs9': n => /^S9/.test(n), 'mg/mg3': n => /^MG3/.test(n), 'mg/mg4': n => /^MG4/.test(n), 'mg/mg5': n => /^MG5/.test(n),
  'lynk-co/01': n => /^01/.test(n), 'lynk-co/02': n => /^02/.test(n),
  'chery/omoda-fx': n => /^FX/.test(n), 'chery/arrizo8': n => /^ARRIZO8/.test(n),
  'infiniti/q50': n => /^Q50/.test(n), 'infiniti/qx50': n => /^QX50/.test(n), 'infiniti/qx60': n => /^QX60/.test(n),
  'nissan/x-trail': n => /^XTRAIL/.test(n),
  'lexus/rz': n => /^RZ/.test(n), 'lexus/es': n => /^ES/.test(n), 'lexus/nx': n => /^NX/.test(n), 'lexus/rx': n => /^RX/.test(n),
  'lexus/ux': n => /^UX/.test(n), 'lexus/is': n => /^IS/.test(n),
  'fiat/tipo': n => /^TIPO/.test(n) && !/CROSS/.test(n), 'fiat/500': n => /^500(?![A-Z0-9])|^500E|^ABARTH500/.test(n) && !/^500X|^500L/.test(n),
  'fiat/500e': () => false,
  'mini/cooper': n => /COOPER/.test(n) && !/COUNTRY|CLUBMAN|ELECTRIC|^COOPERSE|^COOPERE$/.test(n),
  'mini/mini-electric': n => /COOPERSE|^COOPERE$|MINIELECTRIC|^COOPERSE/.test(n),
  'mini/countryman': n => /COUNTRYMAN/.test(n), 'mini/clubman': n => /CLUBMAN/.test(n),
  'toyota/rav4': n => /^RAV4/.test(n), 'toyota/chr': n => /^CHR/.test(n),
  'honda/crv': n => /^CRV/.test(n), 'honda/hrv': n => /^HRV/.test(n),
  'kia/ceed': n => /^C?EED/.test(n) && !/XCEED|PROCEED/.test(n),
  'peugeot/208': n => /^208/.test(n) && !/^2008/.test(n), 'peugeot/e208': n => /^E208/.test(n),
  'hyundai/ioniq': n => /^IONIQ(?!\d)/.test(n),
  'genesis/g80': n => /^G80/.test(n), 'genesis/gv70': n => /^GV70/.test(n), 'genesis/gv80': n => /^GV80/.test(n),
  'volkswagen/troc': n => /^TROC/.test(n), 'volkswagen/t-cross': n => /^TCROSS/.test(n),
  'cupra/ateca': n => /^CUPRAATECA/.test(n),
  'seat/ateca': n => /^ATECA/.test(n), 'seat/leon': n => /^LEON/.test(n),
  'tesla/model-3': n => /^MODEL3/.test(n), 'tesla/model-y': n => /^MODELY/.test(n),
  'tesla/model-s': n => /^MODELS/.test(n), 'tesla/model-x': n => /^MODELX/.test(n),
  'byd/sealion7': n => /^SEALION7/.test(n), 'byd/atto2': n => /^ATTO2/.test(n), 'byd/atto3': n => /^ATTO3/.test(n),
  'byd/seal': n => /^SEAL(?!ION)/.test(n), 'byd/dolphin': n => /^DOLPHIN/.test(n),
  'kgm/torres': n => /^TORRES/.test(n),
  'jaecoo/jaecoo5': n => /^JAECOO5/.test(n), 'jaecoo/jaecoo7': n => /^JAECOO7/.test(n), 'jaecoo/jaecoo8': n => /^JAECOO8/.test(n),
  'omoda/omoda5': n => /^OMODA5|^OMODA4/.test(n), 'omoda/omoda9': n => /^OMODA9/.test(n),
  'maxus/mifa9': n => /^MIFA9/.test(n), 'maxus/edeliver9': n => /^EDELIVER9/.test(n),
  'geely/monjaro': n => /^MONJARO/.test(n), 'geely/starray': n => /^STARRAY/.test(n), 'geely/geometry-c': n => /^GEOMETRYC/.test(n),
};

/** Returns a function rec -> modelKey|null for one make, choosing the most specific of our models. */
export function makeMatcher(make, ourModels) {
  const tozars = new Set(MAKES[make] || []);
  return rec => {
    if (!tozars.has(rec.tozar)) return null;
    const n = clean(rec.kinuy_mishari);
    if (!n) return null;
    let best = null, bestLen = -1;
    for (const m of ourModels) {
      const k = `${make}/${m}`;
      const pat = PATTERNS[k];
      if (pat) { if (pat(n)) { if (100 > bestLen) { best = k; bestLen = 100; } } continue; }
      const key = norm(m);
      if (n.startsWith(key) && key.length > bestLen) { best = k; bestLen = key.length; }
    }
    return best;
  };
}

export const words = s => (s || '').toUpperCase().replace(/[^A-Z0-9+]/g, ' ').split(/\s+/).filter(Boolean);
// Trim level: the Ministry's level (minus a facelift "FL" suffix) must equal the start of one comma-separated
// segment of our name ("Comfort" fits "Comfort Black Edition"), not its middle ("AMG Line" does not fit
// "Icon AMG Line") and not when a "Plus"-type word follows ("Prime" does not fit "Prime Plus").
const PLUSLIKE = new Set(['PLUS', '+', 'P+', 'PRO', 'MAX', 'PREMIUM', 'LUXURY', 'EXCLUSIVE']);
function levelScore(name, level) {
  const lv = (level || '').toUpperCase().replace(/[^A-Z0-9+]/g, '').replace(/FL$/, '');
  if (!lv) return 0;
  for (const seg of name.split(',')) {
    const w = words(seg); let s = '';
    for (let j = 0; j < w.length; j++) {
      s += w[j];
      if (s === lv) return PLUSLIKE.has(w[j + 1]) ? -1 : lv.length;
      if (s.length > lv.length) break;
    }
  }
  return -1;
}
// Model codes such as 318I, 320E, C300E, NX450H, XDRIVE30D, S580: when both sides name one, their numbers must agree.
const codes = s => new Set(words((s || '').toUpperCase().replace(/\(\d+\s*כ"ס\)/g, ''))
  .filter(x => /[A-Z]/.test(x) && /^[A-Z]*\d{2,3}[A-Z]*$/.test(x) && !/^(4X4|4X2|2X4)$/.test(x))
  .map(x => x.match(/\d{2,3}/)[0]));
// Plain 2-3 digit numbers in our name's first segment ("300, אוט'", "45 TFSI") and in the Ministry name ("GLC 200").
const plainNums = s => new Set(words((s || '').toUpperCase().replace(/\(\d+\s*כ"ס\)/g, '')).filter(x => /^\d{2,3}$/.test(x)));
const body = s => /קופה|COUPE|CPE/i.test(s) ? 'coupe' : /קבריולט|CABRIO|ROADSTER/i.test(s) ? 'cabrio' : /ספורטבק|SPORTBACK|\bSB\b/i.test(s) ? 'sportback' : null;
const seats = s => { const m = s.match(/(\d)\s*מק'/); return m ? +m[1] : null; };
const drive = s => /4X4|AWD|4MATIC|XDRIVE|QUATTRO|4WD/i.test(s) ? '4x4' : /2X4|4X2|2WD/i.test(s) ? '4x2' : null;
const plugin = t => /phev|תקע/.test((t.engine_type || '').toLowerCase()) || /פלאג|PHEV|PLUG/i.test(t.name);
const fuel = t => {
  const e = (t.engine_type || '').toLowerCase();
  if (/electric|חשמלי/.test(e)) return 'ev';
  if (/phev|hybrid|תקע/.test(e)) return 'hyb';
  if (/diesel|דיזל/.test(e)) return 'diesel';
  return 'petrol';
};
const gfuel = r => r.delek_nm === 'חשמל' ? 'ev' : /\//.test(r.delek_nm || '') ? 'hyb' : r.delek_nm === 'דיזל' ? 'diesel' : 'petrol';
const isManual = t => /ידני/.test(t.transmission || '') || /ידנית|ידני/.test(t.name);

export function matchTrim(t, cands) {
  const f = fuel(t);
  let best = -1, picked = [];
  for (const r of cands) {
    const ls = levelScore(t.name, r.ramat_gimur);
    if (ls < 0) continue;
    const g = gfuel(r);
    // hybrids are often filed as petrol; electric must match exactly
    if ((f === 'ev') !== (g === 'ev')) continue;
    if (f === 'diesel' && g !== 'diesel' && g !== 'hyb') continue;
    if (f !== 'ev' && t.engine_cc && r.nefah_manoa && Math.abs(t.engine_cc - r.nefah_manoa) > 80) continue;
    if (f !== 'hyb' && t.engine_hp && r.koah_sus && Math.abs(t.engine_hp - r.koah_sus) > Math.max(8, 0.12 * t.engine_hp)) continue;
    if (f !== 'ev' && r.automatic_ind != null && (isManual(t) ? r.automatic_ind === 1 : r.automatic_ind === 0)) continue;
    if (/יבוא/.test(t.name)) continue; // trims sold by a named parallel importer
    const d = drive(t.name);
    if (d && r.hanaa_nm && /^4X[24]$/.test(r.hanaa_nm) && (d === '4x4') !== (r.hanaa_nm === '4X4')) continue;
    if (f === 'hyb' && r.technologiat_hanaa_nm && plugin(t) !== (r.technologiat_hanaa_nm === 'PLUG IN')) continue;
    if (body(t.name) !== body(r.kinuy_mishari || '')) continue;
    const st = seats(t.name);
    if (st && r.mispar_moshavim && st !== r.mispar_moshavim) continue;
    const theirs = new Set([...codes(r.kinuy_mishari), ...plainNums(r.kinuy_mishari)]);
    const ours = new Set([...codes(t.name), ...plainNums(t.name.split(',')[0])]);
    if (ours.size && theirs.size && ![...ours].some(c => theirs.has(c))) continue;
    if (ls > best) { best = ls; picked = [r]; } else if (ls === best) picked.push(r);
  }
  return picked.length ? picked : null;
}
