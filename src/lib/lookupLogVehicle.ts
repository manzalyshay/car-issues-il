/**
 * The car details stored with each plate search. The browser posts them, so nothing in
 * here is trusted: only known Vehicle fields are kept and the total size is capped.
 */
const VEHICLE_KEYS = [
  'country', 'kind', 'registryStatus', 'cancelledDate', 'openRecalls', 'disabledTag', 'vehicleTypeHe',
  'plate', 'displayPlate', 'name', 'makeHe', 'year', 'color', 'fuel', 'ownership', 'vin',
  'lastTestDate', 'validUntil', 'firstRoad', 'frontTire', 'rearTire', 'emissionsGroup',
  'odometer', 'hasAccident', 'wasRepainted', 'origin', 'structuralChange', 'tireChange',
  'firstRegistrationDate', 'ownershipHistory', 'ownershipAnalysis', 'dataAvailability',
  'motStatus', 'motExpiryDate', 'taxStatus', 'taxDueDate', 'engineCapacity', 'dbMatch',
];
/** Dropped first when the record is over the cap: the only fields without a fixed size. */
const LONG_KEYS = ['openRecalls', 'ownershipHistory'];
const MAX_JSON = 16000;

export interface LoggedVehicle { make: string | null; model: string | null; year: number | null; json: string | null }

const EMPTY: LoggedVehicle = { make: null, model: null, year: null, json: null };

function text(v: unknown, max: number): string | null {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;
}

export function loggedVehicle(raw: unknown): LoggedVehicle {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return EMPTY;
  const src = raw as Record<string, unknown>;
  const kept: Record<string, unknown> = {};
  for (const k of VEHICLE_KEYS) if (src[k] !== undefined) kept[k] = src[k];
  if (Object.keys(kept).length === 0) return EMPTY;

  let json = JSON.stringify(kept);
  if (json.length > MAX_JSON) {
    for (const k of LONG_KEYS) delete kept[k];
    json = JSON.stringify(kept);
  }
  const match = (src.dbMatch && typeof src.dbMatch === 'object' ? src.dbMatch : {}) as Record<string, unknown>;
  const year = Number(src.year);
  return {
    make: text(match.makeSlug, 80) ?? text(src.makeHe, 80),
    model: text(match.modelSlug, 120) ?? text(src.name, 120),
    year: Number.isInteger(year) && year >= 1900 && year <= 2100 ? year : null,
    json: json.length <= MAX_JSON ? json : null,
  };
}
