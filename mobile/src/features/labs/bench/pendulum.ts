// Copied from web/src/labs/pendulum.ts; keep the two in step.
// The simple pendulum's rules, apart from React (docs/labs-and-atlas.md):
// what the bob does, and the bench's own time, which the stopwatch reads.
// The period is the server's too (qbank.PendulumPeriod): the same numbers
// are in both tests, so the bench never gives a reading the marker calls
// wrong.

import type { Practical as PublicPractical } from '@/api/prep';
import { readNumber } from './read';

export type PendulumLab = NonNullable<NonNullable<PublicPractical['lab']>['pendulum']>;

// period, in seconds, of a pendulum `metres` long released from
// `amplitudeDeg` where free fall is g: 2π√(l/g), with the first two terms
// of the correction for a swing that is not vanishingly small.
export function period(metres: number, g: number, amplitudeDeg: number): number {
  const a = (amplitudeDeg * Math.PI) / 180;
  return 2 * Math.PI * Math.sqrt(metres / g) * (1 + (a * a) / 16 + (11 * a ** 4) / 3072);
}

// How long a swing takes to die away to 1/e, in seconds: a bob in air on a
// thread loses a little each swing, enough to see and too little to matter
// to the period.
const fade = 240;

// angle of the thread from the vertical, in radians, t seconds after the
// bob is released from its amplitude.
export function angleAt(t: number, T: number, amplitudeDeg: number): number {
  return ((amplitudeDeg * Math.PI) / 180) * Math.exp(-t / fade) * Math.cos((2 * Math.PI * t) / T);
}

// One length the bench can be set to: a given cell of the table's length
// column, and the row its time is recorded in.
export interface Length { row: number; shown: string; metres: number }

export function lengthsOf(p: PublicPractical, lab: PendulumLab): Length[] {
  const out: Length[] = [];
  (p.table?.rows ?? []).forEach((row, i) => {
    const shown = row?.[lab.length_column] ?? '';
    const v = readNumber(shown);
    if (v !== null && v > 0) out.push({ row: i, shown, metres: lab.length_unit === 'cm' ? v / 100 : v });
  });
  return out;
}

// The bench's clock. Its time is the pendulum's: at 2× the bob swings twice
// as fast and the stopwatch runs twice as fast with it, so a reading is the
// same whatever the speed, and only the learner's own lateness, which is
// real, grows with it.
export interface Bench {
  // The wall clock (ms) the bench was last brought up to, and its own time (s) then.
  wall: number;
  time: number;
  speed: number;
  // When the bob was released (bench time); null while it hangs at rest.
  released: number | null;
  // The stopwatch: running since `started` (bench time), plus what it held before.
  started: number | null;
  held: number;
}

export function newBench(wall: number): Bench {
  return { wall, time: 0, speed: 1, released: null, started: null, held: 0 };
}

// advance brings the bench up to the wall clock.
export function advance(b: Bench, wall: number): Bench {
  const dt = Math.max(0, wall - b.wall) / 1000;
  return { ...b, wall, time: b.time + dt * b.speed };
}

export function stopwatch(b: Bench): number {
  return b.held + (b.started === null ? 0 : b.time - b.started);
}

export const release = (b: Bench): Bench => ({ ...b, released: b.time });
export const catchBob = (b: Bench): Bench => ({ ...b, released: null });
export const startWatch = (b: Bench): Bench => (b.started === null ? { ...b, started: b.time } : b);
export const stopWatch = (b: Bench): Bench => (b.started === null ? b : { ...b, held: stopwatch(b), started: null });
export const resetWatch = (b: Bench): Bench => ({ ...b, held: 0, started: null });

// How many complete oscillations the stopwatch has seen: counted from the
// moment it was started, as a learner counts from "zero".
export function counted(b: Bench, T: number): number {
  return Math.floor(stopwatch(b) / T + 1e-9);
}

// Whether the time on the stopwatch is one for n oscillations: the nearest
// whole number of swings it covers is n. A hand a little early or late on
// the button is the experiment's own error and is kept; stopping a whole
// swing or more away from the nth is not a reading for n at all.
export function timesCount(b: Bench, T: number, n: number): boolean {
  return Math.round(stopwatch(b) / T) === n;
}

// A stopwatch reads to a hundredth of a second.
export function reading(seconds: number): string {
  return seconds.toFixed(2);
}
