/**
 * Straight-line acceleration model for the comparison-page drag race.
 *
 * Built from the two figures every trim has: 0-100 km/h time and top speed.
 * Acceleration is assumed to fall off linearly with speed, which gives
 *   v(t) = vmax * (1 - e^(-t/tau))
 * with tau chosen so the car reaches 100 km/h exactly at its published time.
 * It is an estimate from catalogue figures, not a measured run: it ignores
 * launch traction and the weather.
 *
 * The playable race (DragRace.tsx) adds gears on top of that curve: a gearbox,
 * a power band and shift time. The gear model is calibrated per car so that a
 * driver who launches instantly and shifts at the ideal point reproduces the
 * published 0-100 time - a good run matches the catalogue, a sloppy one is slower.
 */
import { normEngine } from './specSummary';

export const RACE_DISTANCE_M = 400;

export interface RaceCar {
  name: string;
  /** Trim the figures belong to */
  trim: string;
  /** Seconds, 0-100 km/h */
  accel: number;
  topSpeedKmh: number;
  hp: number | null;
  /** Electric: one gear, no shifting */
  ev: boolean;
  /** Body style from the catalogue (suv, sedan, hatchback, pickup, coupe, van, electric) - sets the toy car's shape */
  body?: string;
  /** Brand logo drawn on the toy car's tailgate */
  logoUrl?: string;
}

export interface RaceCurve {
  /** m/s */
  vmax: number;
  tau: number;
}

export function raceCurve(car: Pick<RaceCar, 'accel' | 'topSpeedKmh'>): RaceCurve {
  // A top speed at or below 100 km/h would make the 0-100 time unreachable
  const vmaxKmh = Math.max(car.topSpeedKmh, 115);
  const tau = -car.accel / Math.log(1 - 100 / vmaxKmh);
  return { vmax: vmaxKmh / 3.6, tau };
}

/** Speed in km/h after t seconds of full throttle. */
export function speedAt(c: RaceCurve, t: number): number {
  return t <= 0 ? 0 : c.vmax * (1 - Math.exp(-t / c.tau)) * 3.6;
}

/** Metres covered after t seconds of full throttle. */
export function distanceAt(c: RaceCurve, t: number): number {
  return t <= 0 ? 0 : c.vmax * (t - c.tau * (1 - Math.exp(-t / c.tau)));
}

/** Seconds needed to cover `metres` from a standing start. */
export function timeToDistance(c: RaceCurve, metres: number): number {
  let lo = 0;
  let hi = 120;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (distanceAt(c, mid) < metres) lo = mid; else hi = mid;
  }
  return hi;
}

export interface RaceSummary {
  timeA: number;
  timeB: number;
  /** km/h crossing the line */
  trapA: number;
  trapB: number;
  winner: 'a' | 'b' | 'tie';
  /** Metres the loser still has to go when the winner crosses the line */
  gapM: number;
}

/** Both cars launched at the same instant, full throttle to the line. */
export function raceSummary(a: RaceCar, b: RaceCar, metres = RACE_DISTANCE_M): RaceSummary {
  const ca = raceCurve(a);
  const cb = raceCurve(b);
  const timeA = timeToDistance(ca, metres);
  const timeB = timeToDistance(cb, metres);
  const winner = Math.abs(timeA - timeB) < 0.05 ? 'tie' : timeA < timeB ? 'a' : 'b';
  const tWin = Math.min(timeA, timeB);
  const gapM = metres - distanceAt(timeA < timeB ? cb : ca, tWin);
  return { timeA, timeB, trapA: speedAt(ca, timeA), trapB: speedAt(cb, timeB), winner, gapM };
}

interface TrimLike { name: string; acceleration?: number; topSpeedKmh?: number; engineHp?: number; engineType?: string | null }

/** The quickest trim that has both figures - the one each model sends to the race. */
export function pickRaceCar(name: string, trims: TrimLike[], look: { body?: string; logoUrl?: string } = {}): RaceCar | null {
  const usable = trims.filter(t => t.acceleration && t.acceleration > 1.5 && t.topSpeedKmh && t.topSpeedKmh > 60);
  if (usable.length === 0) return null;
  const best = usable.reduce((m, t) => (t.acceleration! < m.acceleration! ? t : m));
  return {
    name,
    trim: best.name,
    accel: best.acceleration!,
    topSpeedKmh: best.topSpeedKmh!,
    hp: best.engineHp ?? null,
    ev: normEngine(best.engineType) === 'electric',
    ...look,
  };
}
