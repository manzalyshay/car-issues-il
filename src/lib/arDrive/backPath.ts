/** The path if it is a car model page (/cars/make/model, with or without a year), else null. */
export function carPagePath(path: unknown): string | null {
  return typeof path === 'string' && /^\/cars\/(?!compare\/)[a-z0-9-]+\/[a-z0-9-]+(\/(19|20)\d\d)?$/.test(path) ? path : null;
}
