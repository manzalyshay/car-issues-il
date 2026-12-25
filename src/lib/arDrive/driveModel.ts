/**
 * How the toy car moves: a bicycle model on a flat floor. Speeds follow the car's size, so it
 * handles the same at 30 cm and at real size. World axes: y up; heading 0 looks along +z and
 * grows to the left, as three.js rotation.y does.
 */
export interface DriveState {
  x: number; z: number; heading: number;
  /** m/s, negative in reverse */
  speed: number;
  /** front wheel angle in radians, positive to the right */
  steer: number;
  /** wheel rotation in radians */
  spin: number;
}

/** Stick position, each -1..1: throttle forward is positive, steer right is positive. */
export interface DriveInput { throttle: number; steer: number }

export interface DriveSize { length: number; wheelbase: number; wheelRadius: number }

const MAX_STEER = 0.55;        // 31 degrees
const MAX_YAW_RATE = 2.4;      // rad/s; keeps a small fast car controllable
const TOP_SPEED_LENGTHS = 4.5; // car lengths per second
const TOP_SPEED_MS = 4;        // a real-size car stays at jogging speed indoors
const REVERSE = 0.5;           // share of top speed

export const newDriveState = (x = 0, z = 0, heading = 0): DriveState =>
  ({ x, z, heading, speed: 0, steer: 0, spin: 0 });

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function topSpeed(size: DriveSize): number {
  return Math.min(TOP_SPEED_LENGTHS * size.length, TOP_SPEED_MS);
}

export function stepDrive(s: DriveState, input: DriveInput, size: DriveSize, dtRaw: number): DriveState {
  const dt = clamp(dtRaw, 0, 0.05); // a dropped frame must not make the car jump
  const top = topSpeed(size);
  const throttle = clamp(input.throttle, -1, 1);
  const target = throttle >= 0 ? throttle * top : throttle * top * REVERSE;
  // Reach top speed in about half a second; stop faster than it speeds up.
  const slowing = Math.abs(target) < Math.abs(s.speed) || target * s.speed < 0;
  const dv = top * (slowing ? 3.5 : 2) * dt;
  const speed = s.speed + clamp(target - s.speed, -dv, dv);

  const limit = Math.min(MAX_STEER, Math.atan((MAX_YAW_RATE * size.wheelbase) / Math.max(Math.abs(speed), 1e-6)));
  const steer = s.steer + (clamp(input.steer, -1, 1) * limit - s.steer) * (1 - Math.exp(-12 * dt));

  const heading = s.heading - (speed / size.wheelbase) * Math.tan(steer) * dt;
  const mid = (s.heading + heading) / 2;
  return {
    x: s.x + Math.sin(mid) * speed * dt,
    z: s.z + Math.cos(mid) * speed * dt,
    heading, speed, steer,
    spin: (s.spin + (speed / size.wheelRadius) * dt) % (Math.PI * 2),
  };
}
