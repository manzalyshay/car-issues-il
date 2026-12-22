import { dbAll, dbFirst, dbRun } from './db';
import { exactModel, makeFromRegistry } from './registryMatch';
import { readStored, writeStoredLater, storeKey } from './r2Store';

const DATA_GOV_URL       = 'https://data.gov.il/api/3/action/datastore_search';
const RESOURCE_ID        = '053cea08-09bc-40ec-8f7a-156f0677aff3';
const EXTRA_RESOURCE     = '56063a99-8a3e-4ff4-912e-5966c0279bad';
const OWNERSHIP_RESOURCE = 'bb2355dc-9ec7-4f06-9c3f-3344672171da';
// Checked for every plate: recalls this exact vehicle has not had done, and the disabled parking tag list.
const OPEN_RECALLS_RESOURCE = '36bf1404-0be4-49d2-82dc-2f1ead4a8b93';
const DISABLED_TAG_RESOURCE = 'c8b9f9c8-4612-4068-934f-d4acd2e3c06e';
// Checked only when the plate is not in the active private/commercial registry.
// Order = priority when a plate appears in more than one.
const FALLBACK_RESOURCES: { id: string; kind: RegistryKind; status: RegistryStatus }[] = [
  { id: 'bf9df4e2-d90d-4c0a-a400-19e15af8e95f', kind: 'motorcycle', status: 'active' },    // two-wheelers
  { id: 'cf29862d-ca25-4691-84f6-1be60dcb4a1e', kind: 'public',     status: 'active' },    // buses, taxis
  { id: '03adc637-b6fe-402b-9937-7c3d3afc9140', kind: 'import',     status: 'active' },    // personal import
  { id: 'cd3acc5c-03c3-4c89-9c54-d40f93c0d790', kind: 'heavy',      status: 'active' },    // over 3.5t / no model code
  { id: '851ecab1-0622-4dbe-a6c7-f950cf82abf9', kind: 'car',        status: 'cancelled' }, // off the road, 2017+
  { id: '4e6b9724-4c1e-43f0-909a-154d4cc4e046', kind: 'car',        status: 'cancelled' }, // off the road, 2010-2016
  { id: 'ec8cbc34-72e1-4b69-9c48-22821ba0bd6c', kind: 'car',        status: 'cancelled' }, // off the road, 2000-2009
  { id: 'f6efe89a-fb3d-43a4-bb61-9bf12a9b9099', kind: 'car',        status: 'inactive' },  // inactive, with model code
  { id: '6f6acd03-f351-4a8f-8ecf-df792f4f573a', kind: 'car',        status: 'inactive' },  // inactive, no model code
];

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const HE_MAKE_MAP: Record<string, string> = {
  'קיה':         'kia',
  'יונדאי':      'hyundai',
  'טויוטה':      'toyota',
  'מזדה':        'mazda',
  'ניסאן':       'nissan',
  'הונדה':       'honda',
  'מיצובישי':    'mitsubishi',
  'סובארו':      'subaru',
  'סוזוקי':      'suzuki',
  'לקסוס':       'lexus',
  'פולקסווגן':   'volkswagen',
  'פולקס':       'volkswagen',
  'אאודי':       'audi',
  'סקודה':       'skoda',
  'סיאט':        'seat',
  'במוו':        'bmw',
  'מרצדס':       'mercedes',
  'אופל':        'opel',
  'פיג\'ו':      'peugeot',
  'פיגו':        'peugeot',
  'רנו':         'renault',
  'פיאט':        'fiat',
  'וולוו':       'volvo',
  'פורשה':       'porsche',
  'פורד':        'ford',
  'שברולט':      'chevrolet',
  'ג\'יפ':       'jeep',
  'ג׳יפ':        'jeep',
  'טסלה':        'tesla',
  'אלפא':        'alfa-romeo',
  'לנד':         'land-rover',
  'דאציה':       'dacia',
  'MG':          'mg',
  'בי.וואי.די':  'byd',
  'בייד':        'byd',
  'צ\'רי':       'chery',
  'גילי':        'geely',
  'קופרא':       'cupra',
  'קופרה':       'cupra',
};

export const EN_MAKE_MAP: Record<string, string> = {
  'ALFA ROMEO':    'alfa-romeo',
  'ALFA':          'alfa-romeo',
  'LAND ROVER':    'land-rover',
  'MERCEDES BENZ': 'mercedes',
  'MERCEDES-BENZ': 'mercedes',
  'MERCEDES':      'mercedes',
  'VW':            'volkswagen',
  'VOLKSWAGEN':    'volkswagen',
  'BMW':           'bmw',
  'AUDI':          'audi',
  'TOYOTA':        'toyota',
  'HYUNDAI':       'hyundai',
  'KIA':           'kia',
  'MAZDA':         'mazda',
  'NISSAN':        'nissan',
  'HONDA':         'honda',
  'FORD':          'ford',
  'JEEP':          'jeep',
  'CHEVROLET':     'chevrolet',
  'PEUGEOT':       'peugeot',
  'RENAULT':       'renault',
  'SKODA':         'skoda',
  'SEAT':          'seat',
  'FIAT':          'fiat',
  'OPEL':          'opel',
  'MITSUBISHI':    'mitsubishi',
  'SUBARU':        'subaru',
  'SUZUKI':        'suzuki',
  'VOLVO':         'volvo',
  'TESLA':         'tesla',
  'PORSCHE':       'porsche',
  'LEXUS':         'lexus',
  'DACIA':         'dacia',
  'MG':            'mg',
  'BYD':           'byd',
  'ORA':           'ora',
  'CHERY':         'chery',
  'GEELY':         'geely',
  'CUPRA':         'cupra',
};

const EN_MULTI_WORD_MAKES = ['ALFA ROMEO', 'LAND ROVER', 'MERCEDES BENZ', 'MERCEDES-BENZ'];

export interface DbMatch { makeSlug: string; modelSlug: string; year: number | null; }

/** One ownership period from the Ministry of Transport history dataset */
export interface OwnershipRecord {
  /** YYYYMM as a number, e.g. 202202 = Feb 2022 */
  date: number;
  /** Human-readable month/year string, e.g. "02/2022" */
  dateLabel: string;
  /** Ownership type in Hebrew, e.g. "פרטי", "סוחר", "ליסינג" */
  ownershipType: string;
}

/** Derived analysis of ownership history */
export interface OwnershipAnalysis {
  /** Total number of recorded ownership periods */
  periodCount: number;
  /** Types that appeared (deduplicated) */
  typesSeen: string[];
  /** True if vehicle was ever registered as commercial/dealer/leasing */
  wasCommercial: boolean;
  /** Current ownership type from active registry */
  currentType: string;
}

/** Which Ministry of Transport registry the plate was found in. */
export type RegistryKind = 'car' | 'motorcycle' | 'heavy' | 'public' | 'import';
/** active = on the road; inactive = licence lapsed; cancelled = taken off the road for good. */
export type RegistryStatus = 'active' | 'inactive' | 'cancelled';

/** A recall campaign this specific vehicle has not had done yet. */
export interface OpenRecall {
  id: number;
  /** e.g. "תקלה סידרתית בטיחותית" */
  kind: string;
  /** Fault area, e.g. "מנוע ומערכותיו" */
  category: string;
  description: string;
  /** YYYY-MM-DD */
  openedAt: string;
}

export interface Vehicle {
  country?: 'il' | 'uk';
  /** Israeli plates only. Absent = 'car'. */
  kind?: RegistryKind;
  /** Israeli plates only. Absent = 'active'. */
  registryStatus?: RegistryStatus;
  /** YYYY-MM-DD the registration was cancelled, when registryStatus is 'cancelled'. */
  cancelledDate?: string | null;
  /** Recalls not yet done on this exact vehicle. [] = none open; null = the check failed. */
  openRecalls?: OpenRecall[] | null;
  /** Disabled parking tag registered to this plate. null = none; undefined = the check failed. */
  disabledTag?: { issuedAt: string } | null;
  /** Vehicle type as the registry names it, e.g. "אופנוע", "אוטובוס צבורי עירוני". */
  vehicleTypeHe?: string | null;
  plate: number;
  displayPlate: string;
  name: string;
  makeHe: string;
  year: number | null;
  color: string;
  fuel: string;
  ownership: string;
  vin: string;
  lastTestDate: string;
  validUntil: string;
  firstRoad: string;
  frontTire: string;
  rearTire: string;
  emissionsGroup: number | null;
  odometer: number | null;
  hasAccident: boolean | null;
  wasRepainted: boolean | null;
  origin: string | null;
  structuralChange: boolean | null;
  tireChange: boolean | null;
  firstRegistrationDate: string | null;
  /** Ownership history from dataset 3 */
  ownershipHistory: OwnershipRecord[];
  ownershipAnalysis: OwnershipAnalysis | null;
  dataAvailability: {
    extraData: boolean;
    ownershipHistory: boolean;
  };
  // UK-specific fields
  motStatus?: string | null;
  motExpiryDate?: string | null;
  taxStatus?: string | null;
  taxDueDate?: string | null;
  engineCapacity?: number | null;
  dbMatch: DbMatch | null;
}

/** Arabic keyboards can type ٠-٩ (or ۰-۹): turn them into 0-9 before reading a plate. */
export function westernDigits(s: string): string {
  return s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** Detects the country from a raw plate string. */
export function detectCountry(plate: string): 'il' | 'uk' | 'unknown' {
  const s = plate.replace(/[\s\-]/g, '');
  if (/^\d+$/.test(s)) return 'il';
  if (/^[A-Z0-9]+$/i.test(s) && /[A-Z]/i.test(s) && /\d/.test(s)) return 'uk';
  return 'unknown';
}

export type LookupResult =
  | { status: 'found'; vehicle: Vehicle }
  | { status: 'not_found' }
  | { status: 'error' };

interface DbModel { make_slug: string; slug: string; name_en: string; years: string; }
interface CacheRow { ownership_json: string; extra_json: string | null; cached_at: number; }

// The Ministry of Transport spells makes with or without a geresh, and with
// either an ASCII apostrophe or a Hebrew geresh ("דאצ'יה", "דאצ׳יה", "דאציה").
// Strip those marks on both sides so every spelling hits the same entry.
const normalizeHeMake = (s: string) => s.replace(/['׳"״`’]/g, '');
const HE_MAKE_MAP_NORMALIZED: Record<string, string> = Object.fromEntries(
  Object.entries(HE_MAKE_MAP).map(([k, v]) => [normalizeHeMake(k), v]),
);

function resolveSlugFromHebrew(tozetNm: string): string | null {
  const firstWord = normalizeHeMake(tozetNm.trim().split(/\s+/)[0] ?? '');
  return HE_MAKE_MAP_NORMALIZED[firstWord] ?? null;
}

function resolveSlugFromEnglish(kinuy: string): { makeSlug: string; modelPart: string } | null {
  const upper = kinuy.toUpperCase().trim();
  for (const mw of EN_MULTI_WORD_MAKES) {
    if (upper.startsWith(mw)) {
      return { makeSlug: EN_MAKE_MAP[mw]!, modelPart: upper.slice(mw.length).trim() };
    }
  }
  const first = upper.split(' ')[0];
  if (EN_MAKE_MAP[first]) return { makeSlug: EN_MAKE_MAP[first], modelPart: upper.slice(first.length).trim() };
  return null;
}

// Trim codes like "C 200", "C200" or "E 220" use a single class letter the
// generic word-match below misses: a lone letter is skipped (too noisy to
// score on its own) and the trim number never appears in the model's generic
// name ("C-Class" has no "200" in it). Recognize the common class-code
// patterns and match them exactly against the model name, so "C 200" finds
// "C-Class" without "CLA"/"CLS"/"CLE" (which would false-match a loose
// startsWith) ever winning instead.
function extractClassCode(modelPart: string): string | null {
  // Mercedes/Audi-style: 1-3 letters directly followed by a 2-4 digit trim number (C200, GLC300).
  const m1 = modelPart.match(/^([A-Z]{1,3})[\s-]?\d{2,4}\b/);
  if (m1) return m1[1];
  // BMW-style: a series digit followed by two more digits and a fuel/body letter (320I, 118D).
  const m2 = modelPart.match(/^(\d)\d{2}[A-Z]\b/);
  if (m2) return m2[1];
  return null;
}

async function matchToDb(
  tozetNm: string, kinuyMishari: string, shnatYitzur: number | null,
): Promise<DbMatch | null> {
  let makeSlug = resolveSlugFromHebrew(tozetNm);
  let modelPart = kinuyMishari.toUpperCase().trim();
  // Makes known only by their full registry spelling get the strict name match alone:
  // the loose word score below would show a Seal for a SEAL U.
  const strictMake = makeSlug ? null : makeFromRegistry(tozetNm);
  // MINIs are registered under BMW
  if (strictMake) makeSlug = strictMake === 'bmw' && /^(?:MINI|COOPER)\b/.test(modelPart) ? 'mini' : strictMake;

  if (!makeSlug) {
    const en = resolveSlugFromEnglish(kinuyMishari);
    if (en) { makeSlug = en.makeSlug; modelPart = en.modelPart; }
  }

  if (!makeSlug) return null;

  const models = await dbAll<DbModel>(
    'SELECT make_slug, slug, name_en, years FROM car_models WHERE make_slug = ?',
    makeSlug,
  ).catch(() => []);

  if (!models.length) return null;

  const exact = exactModel(makeSlug, kinuyMishari, models);
  if (exact) return { makeSlug, modelSlug: exact, year: shnatYitzur };
  if (strictMake) return null;

  const modelWords = modelPart.split(/\s+/).filter(Boolean);
  const classCode = extractClassCode(modelPart);
  const classCandidates = classCode
    ? [classCode, `${classCode}-CLASS`, `${classCode} CLASS`, `${classCode} SERIES`, `SERIES ${classCode}`]
    : [];
  let bestSlug: string | null = null;
  let bestScore = 0;
  let bestYear: number | null = null;

  for (const m of models) {
    const nameUp = m.name_en.toUpperCase();
    let score = 0;
    for (const w of modelWords) {
      if (w.length > 1 && nameUp.includes(w)) score++;
    }
    if (classCandidates.includes(nameUp)) score += 10;
    if (nameUp === modelPart) score += 5;
    if (score > bestScore) {
      bestScore = score;
      bestSlug = m.slug;
      // The registered year is the immutable input for every downstream generation,
      // score and 3D decision - never clamp or round it to the nearest year the site
      // happens to have data for, even when that year falls outside car_models.years.
      bestYear = shnatYitzur;
    }
  }

  if (!bestSlug || bestScore === 0) return null;
  return { makeSlug, modelSlug: bestSlug, year: bestYear };
}

// The government dataset sometimes truncates country names (e.g. "גרמנ" instead
// of "גרמניה", "ארהב" instead of "ארה״ב"). Normalize the common ones.
const ORIGIN_FIXES: Record<string, string> = {
  'גרמנ': 'גרמניה',
  'ארהב': 'ארה״ב',
  'צרפ': 'צרפת',
  'אנגלי': 'אנגליה',
  'בריטני': 'בריטניה',
  'דרום קוריא': 'דרום קוריאה',
  'שבדי': 'שבדיה',
  'הונגרי': 'הונגריה',
  'רומני': 'רומניה',
  'איטלי': 'איטליה',
  'ספר': 'ספרד',
};

function normalizeOrigin(raw: string): string {
  return ORIGIN_FIXES[raw] ?? raw;
}

function fmtPlate(plate: string): string {
  return plate.length === 7
    ? `${plate.slice(0, 2)}-${plate.slice(2, 5)}-${plate.slice(5)}`
    : `${plate.slice(0, 3)}-${plate.slice(3, 5)}-${plate.slice(5)}`;
}

/** Convert YYYYMM number to a "MM/YYYY" display label */
function fmtOwnershipDate(yyyymm: number): string {
  const s = String(yyyymm).padStart(6, '0');
  return `${s.slice(4, 6)}/${s.slice(0, 4)}`;
}

/** Fetch and analyse ownership history, with D1 caching */
async function fetchOwnershipHistory(plateNum: number): Promise<{ records: OwnershipRecord[]; fromCache: boolean }> {
  const cacheKey = `ownership:${plateNum}`;

  // Try cache first
  try {
    const cached = await dbFirst<CacheRow>(
      'SELECT ownership_json, cached_at FROM vehicle_history_cache WHERE plate = ?',
      cacheKey,
    );
    if (cached && Date.now() - cached.cached_at < CACHE_TTL_MS) {
      const records = JSON.parse(cached.ownership_json) as OwnershipRecord[];
      return { records, fromCache: true };
    }
  } catch { /* cache miss is fine */ }

  // Fetch from data.gov.il
  const url = `${DATA_GOV_URL}?resource_id=${OWNERSHIP_RESOURCE}&filters=${encodeURIComponent(JSON.stringify({ mispar_rechev: plateNum }))}&limit=100`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!res?.ok) return { records: [], fromCache: false };

  const data = await res.json().catch(() => null) as { success: boolean; result: { records: Array<{ mispar_rechev: number; baalut_dt: number; baalut: string }> } } | null;
  const raw = data?.result?.records ?? [];

  const records: OwnershipRecord[] = raw
    .filter(r => r.baalut_dt && r.baalut)
    .map(r => ({
      date: Number(r.baalut_dt),
      dateLabel: fmtOwnershipDate(Number(r.baalut_dt)),
      ownershipType: String(r.baalut),
    }))
    .sort((a, b) => a.date - b.date);

  // Deduplicate consecutive identical entries (dataset sometimes has duplicates)
  const deduped = records.filter((r, i) =>
    i === 0 || r.date !== records[i - 1].date || r.ownershipType !== records[i - 1].ownershipType
  );

  // Store in cache (fire-and-forget is fine here - reading the next time will miss cache if this fails)
  try {
    await dbRun(
      'INSERT OR REPLACE INTO vehicle_history_cache (plate, ownership_json, cached_at) VALUES (?, ?, ?)',
      cacheKey,
      JSON.stringify(deduped),
      Date.now(),
    );
  } catch { /* non-fatal */ }

  return { records: deduped, fromCache: false };
}

/** Derive analysis from ownership history */
function analyseOwnership(history: OwnershipRecord[], currentType: string): OwnershipAnalysis | null {
  if (history.length === 0) return null;

  const commercialTypes = ['סוחר', 'ליסינג', 'השכרה', 'חברה', 'מדינה', 'עירייה'];
  const typesSeen = [...new Set(history.map(r => r.ownershipType))];
  const wasCommercial = typesSeen.some(t => commercialTypes.some(c => t.includes(c)));

  return {
    periodCount: history.length,
    typesSeen,
    wasCommercial,
    currentType,
  };
}

type GovRecord = Record<string, unknown>;

/** One data.gov.il datastore query. Returns null when the request fails, [] when nothing matched. */
async function govSearch(resource: string, filters: Record<string, number>, limit = 1, timeoutMs = 7000): Promise<GovRecord[] | null> {
  try {
    const url = `${DATA_GOV_URL}?resource_id=${resource}&filters=${encodeURIComponent(JSON.stringify(filters))}&limit=${limit}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    const data = await res.json() as { success?: boolean; result?: { records?: GovRecord[] } };
    return data?.result?.records ?? [];
  } catch {
    return null;
  }
}

const str = (v: unknown) => (v == null ? '' : String(v).trim());

async function fetchOpenRecalls(plateNum: number): Promise<OpenRecall[] | null> {
  const rows = await govSearch(OPEN_RECALLS_RESOURCE, { MISPAR_RECHEV: plateNum }, 20, 6000);
  if (!rows) return null;
  return rows
    .map(r => ({
      id: Number(r.RECALL_ID),
      kind: str(r.SUG_RECALL),
      category: str(r.SUG_TAKALA),
      description: str(r.TEUR_TAKALA).replace(/\s+/g, ' '),
      openedAt: str(r.TAARICH_PTICHA).split(' ')[0],
    }))
    .sort((a, b) => b.openedAt.localeCompare(a.openedAt));
}

async function fetchDisabledTag(plateNum: number): Promise<{ issuedAt: string } | null | undefined> {
  const rows = await govSearch(DISABLED_TAG_RESOURCE, { 'MISPAR RECHEV': plateNum }, 1, 6000);
  if (!rows) return undefined;
  if (rows.length === 0) return null;
  const raw = str(rows[0]['TAARICH HAFAKAT TAG']); // 20230419
  const issuedAt = /^\d{8}$/.test(raw) ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6)}` : '';
  return { issuedAt };
}

/** A plate that is not in the active private/commercial registry: look in the other registries. */
async function lookupFallback(plate: string, plateNum: number): Promise<Vehicle | null> {
  const results = await Promise.all(
    FALLBACK_RESOURCES.map(r => govSearch(r.id, { mispar_rechev: plateNum })),
  );
  const idx = results.findIndex(rows => rows && rows.length > 0);
  if (idx === -1) return null;
  const record = results[idx]![0];
  const { status } = FALLBACK_RESOURCES[idx];
  // The "over 3.5t" registry also holds old private cars that have no model code
  const kind: RegistryKind = FALLBACK_RESOURCES[idx].kind === 'heavy' && str(record.kvutzat_sug_rechev).includes('פרטי')
    ? 'car'
    : FALLBACK_RESOURCES[idx].kind;

  const tozet = str(record.tozeret_nm);
  const kinuy = str(record.kinuy_mishari);
  const shnat = record.shnat_yitzur ? Number(record.shnat_yitzur) : null;
  // Only passenger cars can match a model page; a registry "kinuy" exists only for those.
  const dbMatch = kind === 'car' && kinuy ? await matchToDb(tozet, kinuy, shnat).catch(() => null) : null;
  // Public vehicles carry their own cancellation fields
  const cancelled = status === 'cancelled' || (str(record.bitul_dt) !== '' && str(record.bitul_cd) !== '0');
  const color = str(record.tzeva_rechev);
  const cc = Number(record.nefach_manoa);

  return {
    country:       'il',
    kind,
    registryStatus: cancelled ? 'cancelled' : status,
    cancelledDate: cancelled ? str(record.bitul_dt).split(' ')[0] || null : null,
    vehicleTypeHe: str(record.sug_rechev_nm) || str(record.kvutzat_sug_rechev) || null,
    plate:         plateNum,
    displayPlate:  fmtPlate(plate),
    name:          kinuy || str(record.degem_nm),
    makeHe:        tozet,
    year:          shnat,
    color:         color === 'לא ידוע' ? '' : color,
    fuel:          str(record.sug_delek_nm),
    ownership:     str(record.baalut),
    vin:           str(record.misgeret) || str(record.mispar_shilda) || str(record.shilda),
    lastTestDate:  str(record.mivchan_acharon_dt),
    validUntil:    cancelled ? '' : str(record.tokef_dt),
    firstRoad:     str(record.moed_aliya_lakvish),
    frontTire:     str(record.zmig_kidmi) || str(record.mida_zmig_kidmi),
    rearTire:      str(record.zmig_ahori) || str(record.mida_zmig_ahori),
    emissionsGroup: record.kvutzat_zihum ? Number(record.kvutzat_zihum) : null,
    odometer:      null,
    hasAccident:   null,
    wasRepainted:  null,
    origin:        str(record.tozeret_eretz_nm) || null,
    structuralChange: null,
    tireChange:       null,
    firstRegistrationDate: null,
    ownershipHistory: [],
    ownershipAnalysis: null,
    dataAvailability: { extraData: false, ownershipHistory: false },
    engineCapacity: Number.isFinite(cc) && cc > 0 ? cc : null,
    dbMatch,
  };
}

/**
 * Looks the plate up live; every vehicle found is also kept in our store, and served from
 * there when data.gov.il fails, so a lookup that worked once keeps working.
 */
export async function lookupVehicle(rawPlate: string): Promise<LookupResult> {
  const plate = rawPlate.replace(/\D/g, '');
  const result = await lookupVehicleLive(rawPlate);
  if (plate.length < 5 || plate.length > 8) return result;
  const key = storeKey('vehicle-lookup', 'v1', plate);
  if (result.status === 'found') {
    writeStoredLater(key, { savedAt: new Date().toISOString(), vehicle: result.vehicle });
    return result;
  }
  if (result.status === 'error') {
    const stored = await readStored<{ vehicle: Extract<LookupResult, { status: 'found' }>['vehicle'] }>(key);
    if (stored?.vehicle) return { status: 'found', vehicle: stored.vehicle };
  }
  return result;
}

/**
 * The main registry query. data.gov.il sometimes takes 7+ seconds on the first query for a
 * plate and answers fast once it has seen it, so a slow or failed first try is asked once more.
 */
async function fetchMainRecord(url: string): Promise<Response> {
  const first = await fetch(url, { signal: AbortSignal.timeout(6000) }).catch(() => null);
  if (first?.ok) return first;
  return fetch(url, { signal: AbortSignal.timeout(6000) });
}

async function lookupVehicleLive(rawPlate: string): Promise<LookupResult> {
  const plate = rawPlate.replace(/\D/g, '');
  if (plate.length < 5 || plate.length > 8) return { status: 'not_found' };

  try {
    const plateNum = parseInt(plate, 10);
    const filters = encodeURIComponent(JSON.stringify({ mispar_rechev: plateNum }));

    // Fetch primary + extra + ownership + per-plate recalls and disabled tag in parallel
    const [mainRes, extraRes, ownershipResult, openRecalls, disabledTag] = await Promise.all([
      fetchMainRecord(`${DATA_GOV_URL}?resource_id=${RESOURCE_ID}&filters=${filters}&limit=1`),
      fetch(`${DATA_GOV_URL}?resource_id=${EXTRA_RESOURCE}&filters=${filters}&limit=1`, { signal: AbortSignal.timeout(6000) }).catch(() => null),
      fetchOwnershipHistory(plateNum).catch(() => ({ records: [], fromCache: false })),
      fetchOpenRecalls(plateNum),
      fetchDisabledTag(plateNum),
    ]);

    if (!mainRes.ok) return { status: 'error' };

    const data = await mainRes.json() as { success: boolean; result: { records: Record<string, unknown>[] } };
    const record = data?.result?.records?.[0];
    if (!record) {
      // Motorcycles, trucks, buses, personal imports and cars that left the road live in other registries
      const fallback = await lookupFallback(plate, plateNum);
      if (!fallback) return { status: 'not_found' };
      return { status: 'found', vehicle: { ...fallback, openRecalls, disabledTag } };
    }

    const kinuy  = String(record.kinuy_mishari ?? '');
    const tozet  = String(record.tozeret_nm ?? '');
    const shnat  = record.shnat_yitzur ? Number(record.shnat_yitzur) : null;
    const dbMatch = await matchToDb(tozet, kinuy, shnat);

    const extraData = extraRes?.ok ? await extraRes.json().catch(() => null) : null;
    const extra = extraData?.result?.records?.[0] ?? null;

    const ownershipHistory = ownershipResult.records;
    const currentOwnershipType = String(record.baalut ?? '');
    const ownershipAnalysis = analyseOwnership(ownershipHistory, currentOwnershipType);

    return {
      status: 'found',
      vehicle: {
        country:       'il',
        kind:          'car',
        registryStatus: 'active',
        openRecalls,
        disabledTag,
        plate:         plateNum,
        displayPlate:  fmtPlate(plate),
        name:          kinuy,
        makeHe:        tozet,
        year:          shnat,
        color:         String(record.tzeva_rechev ?? '') === 'לא ידוע' ? 'לא רשום' : String(record.tzeva_rechev ?? ''),
        fuel:          String(record.sug_delek_nm ?? ''),
        ownership:     currentOwnershipType,
        vin:           String(record.misgeret ?? ''),
        lastTestDate:  String(record.mivchan_acharon_dt ?? ''),
        validUntil:    String(record.tokef_dt ?? ''),
        firstRoad:     String(record.moed_aliya_lakvish ?? ''),
        frontTire:     String(record.zmig_kidmi ?? ''),
        rearTire:      String(record.zmig_ahori ?? ''),
        emissionsGroup: record.kvutzat_zihum ? Number(record.kvutzat_zihum) : null,
        odometer:      extra?.kilometer_test_aharon ? Number(extra.kilometer_test_aharon) : null,
        hasAccident:   extra ? Number(extra.gapam_ind) === 1 : null,
        wasRepainted:  extra ? Number(extra.shnui_zeva_ind) === 1 : null,
        origin:        extra?.mkoriut_nm ? normalizeOrigin(String(extra.mkoriut_nm)) : null,
        structuralChange: extra ? Number(extra.shinui_mivne_ind) === 1 : null,
        tireChange:       extra ? Number(extra.shinui_zmig_ind) === 1 : null,
        firstRegistrationDate: extra?.rishum_rishon_dt ? String(extra.rishum_rishon_dt).split(' ')[0] : null,
        ownershipHistory,
        ownershipAnalysis,
        dataAvailability: {
          extraData: extra !== null,
          ownershipHistory: ownershipHistory.length > 0,
        },
        dbMatch,
      },
    };
  } catch {
    return { status: 'error' };
  }
}
