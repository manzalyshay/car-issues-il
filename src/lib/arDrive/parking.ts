/** The parking game: a bay on the floor that the car has to fit in. */
export interface Rect {
  x: number; z: number;
  /** the rectangle's long axis (hl) points this way; same meaning as DriveState.heading */
  heading: number;
  /** half width and half length, metres */
  hw: number; hl: number;
}
export interface Point { x: number; z: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const axes = (r: Rect) => [
  { x: Math.cos(r.heading), z: -Math.sin(r.heading), h: r.hw },
  { x: Math.sin(r.heading), z: Math.cos(r.heading), h: r.hl },
];

/** How deep two rectangles are in each other, metres; zero or less when they do not touch. */
export function overlap(a: Rect, b: Rect): number {
  const A = axes(a), B = axes(b), dx = b.x - a.x, dz = b.z - a.z;
  const reach = (r: typeof A, x: number, z: number) => r.reduce((s, k) => s + k.h * Math.abs(k.x * x + k.z * z), 0);
  return Math.min(...[...A, ...B].map(k => reach(A, k.x, k.z) + reach(B, k.x, k.z) - Math.abs(dx * k.x + dz * k.z)));
}

export function inside(inner: Rect, outer: Rect): boolean {
  const [ix, iz] = axes(inner), [ox, oz] = axes(outer);
  return [-1, 1].every(i => [-1, 1].every(j => {
    const x = inner.x + ix.x * ix.h * i + iz.x * iz.h * j - outer.x, z = inner.z + ix.z * ix.h * i + iz.z * iz.h * j - outer.z;
    return Math.abs(x * ox.x + z * ox.z) <= ox.h && Math.abs(x * oz.x + z * oz.z) <= oz.h;
  }));
}

/** A place to park, clear of the car, where the filter allows. */
export function findBay(car: Rect, allowed: (p: Point) => boolean, random: () => number = Math.random): Rect | null {
  const L = car.hl * 2;
  for (let i = 0; i < 600; i++) {
    const angle = random() * Math.PI * 2, d = L * (1.8 + random() * 3);
    const r = { x: car.x + Math.sin(angle) * d, z: car.z + Math.cos(angle) * d, heading: random() * Math.PI, hw: L * 0.34, hl: L * 0.68 };
    if (allowed(r) && overlap(r, car) < -L * 0.3) return r;
  }
  return null;
}

/** 10-100: eight seconds are free, then 2 points a second. */
export function parkingScore(seconds: number): { points: number; stars: 1 | 2 | 3 } {
  const points = Math.round(clamp(100 - 2 * Math.max(0, seconds - 8), 10, 100));
  return { points, stars: points >= 80 ? 3 : points >= 50 ? 2 : 1 };
}
