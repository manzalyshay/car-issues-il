/** Furniture marked on the floor, and the parking bay: flat rectangles the car hits or has to fit in. */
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

/**
 * A piece of furniture from a finger dragged along its front edge. Only that edge is visible from
 * where the visitor stands, so the box goes back from it, away from the eye, by a guessed depth.
 * A tap makes a small box: a table leg, a plant.
 */
export function furnitureFrom(a: Point, b: Point, eye: Point): Rect {
  const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
  const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
  const small = len < 0.1;
  let nx = small ? mx - eye.x : dz / len, nz = small ? mz - eye.z : -dx / len;
  if (small) { const d = Math.hypot(nx, nz) || 1; nx /= d; nz /= d; }
  if (nx * (mx - eye.x) + nz * (mz - eye.z) < 0) { nx = -nx; nz = -nz; }
  const width = small ? 0.15 : len, depth = small ? 0.15 : clamp(len * 0.5, 0.2, 0.9);
  return { x: mx + nx * depth / 2, z: mz + nz * depth / 2, heading: Math.atan2(nx, nz), hw: width / 2, hl: depth / 2 };
}

/** How deep two rectangles are in each other, metres; zero or less when they do not touch. */
export function overlap(a: Rect, b: Rect): number {
  const A = axes(a), B = axes(b), dx = b.x - a.x, dz = b.z - a.z;
  const reach = (r: typeof A, x: number, z: number) => r.reduce((s, k) => s + k.h * Math.abs(k.x * x + k.z * z), 0);
  return Math.min(...[...A, ...B].map(k => reach(A, k.x, k.z) + reach(B, k.x, k.z) - Math.abs(dx * k.x + dz * k.z)));
}

/** Would this move push the car further into something? Moving out is always allowed. */
export function blocked(from: Rect, to: Rect, things: readonly Rect[]): boolean {
  return things.some(t => { const d = overlap(to, t); return d > 0 && d > overlap(from, t) + 1e-6; });
}

export function inside(inner: Rect, outer: Rect): boolean {
  const [ix, iz] = axes(inner), [ox, oz] = axes(outer);
  return [-1, 1].every(i => [-1, 1].every(j => {
    const x = inner.x + ix.x * ix.h * i + iz.x * iz.h * j - outer.x, z = inner.z + ix.z * ix.h * i + iz.z * iz.h * j - outer.z;
    return Math.abs(x * ox.x + z * ox.z) <= ox.h && Math.abs(x * oz.x + z * oz.z) <= oz.h;
  }));
}

/** A free place to park: between two pieces of furniture if there is one, else anywhere the filter allows. */
export function findBay(car: Rect, things: readonly Rect[], allowed: (p: Point) => boolean, random: () => number = Math.random): Rect | null {
  const L = car.hl * 2, size = { hw: L * 0.34, hl: L * 0.68 };
  const free = (r: Rect) => allowed(r) && overlap(r, car) < -L * 0.3 && things.every(t => overlap(r, t) < -0.02);
  const between: Rect[] = [];
  things.forEach((a, i) => things.slice(i + 1).forEach(b => {
    if (Math.hypot(b.x - a.x, b.z - a.z) < 3 + L) between.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, heading: Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2, ...size });
  }));
  const found = between.filter(free);
  if (found.length) return found[Math.floor(random() * found.length)];
  for (let i = 0; i < 600; i++) {
    const angle = random() * Math.PI * 2, d = L * (1.8 + random() * 3);
    const r = { x: car.x + Math.sin(angle) * d, z: car.z + Math.cos(angle) * d, heading: random() * Math.PI, ...size };
    if (free(r)) return r;
  }
  return null;
}

/** 10-100: eight seconds are free, then 2 points a second, and 15 for every bump. */
export function parkingScore(seconds: number, bumps: number): { points: number; stars: 1 | 2 | 3 } {
  const points = Math.round(clamp(100 - 2 * Math.max(0, seconds - 8) - 15 * bumps, 10, 100));
  return { points, stars: points >= 80 ? 3 : points >= 50 ? 2 : 1 };
}
