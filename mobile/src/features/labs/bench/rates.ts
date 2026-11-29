// Copied from web/src/labs/rates.ts; keep the two in step. Only the imports differ.
// The disappearing cross's rules, apart from React
// (docs/labs-and-atlas.md): sodium thiosulphate solution and dilute
// hydrochloric acid in a conical flask standing on a cross. How long the
// cross takes to disappear is the server's sum too (qbank.RateSeconds);
// the same numbers are in both tests. Nothing here is random: a time is
// out because the stopwatch was started or stopped late, or because the
// mixture was not at the temperature the table says when the acid went in.

import type { Practical as PublicPractical } from '@/api/prep';

export type RatesLab = NonNullable<NonNullable<PublicPractical['lab']>['rates']>;
export type Run = NonNullable<RatesLab['runs']>[number];

// The molar gas constant, in J mol⁻¹ K⁻¹.
const R = 8.314;

// seconds is how long the cross takes to disappear for a run's mixture at
// temp °C: inversely proportional to the thiosulphate's share of the
// mixture (first order, acid in excess), and Arrhenius with temperature.
export function seconds(lab: RatesLab, run: Run, temp: number): number {
  const arrhenius = Math.exp(((lab.activation_kj * 1000) / R) * (1 / (temp + 273.15) - 1 / (lab.room_c + 273.15)));
  return ((lab.reference_seconds * (run.thio_cm3 + run.water_cm3)) / run.thio_cm3) * arrhenius;
}

// Whether any run is warmed: then the bench has a burner and a thermometer.
export const warmed = (lab: RatesLab): boolean => (lab.runs ?? []).some((r) => r.temp_c > lab.room_c);
// Whether the runs differ in what is measured out.
export const diluted = (lab: RatesLab): boolean => (lab.runs ?? []).some((r) => r.thio_cm3 !== lab.runs?.[0]?.thio_cm3);

// How fast the mixture warms over the flame and cools off it, in °C a second.
export const warming = 0.5;
export const cooling = 0.02;
export const hottest = 95;

// The bench's clock (as the pendulum's): at 2× the reaction and the
// stopwatch both run twice as fast, so a time is the same at any speed.
export interface Bench {
  wall: number;
  time: number;
  speed: number;
  // The run's mixture is in the flask.
  filled: boolean;
  // Its temperature now, and whether the burner is lit under it.
  temp: number;
  heating: boolean;
  // When the acid went in (bench time) and how warm the mixture was then.
  mixed: number | null;
  mixedAt: number;
  // The stopwatch: running since `started`, plus what it held before.
  started: number | null;
  held: number;
}

export function newBench(lab: RatesLab, wall: number): Bench {
  return { wall, time: 0, speed: 1, filled: false, temp: lab.room_c, heating: false, mixed: null, mixedAt: lab.room_c, started: null, held: 0 };
}

// advance brings the bench up to the wall clock. Before the acid goes in,
// the mixture warms over the flame and cools slowly off it; once the acid
// is in, the flask is off the flame and the reaction runs at the
// temperature it started at.
export function advance(lab: RatesLab, b: Bench, wall: number): Bench {
  const dt = (Math.max(0, wall - b.wall) / 1000) * b.speed;
  let temp = b.temp;
  if (b.filled && b.mixed === null) {
    temp = b.heating ? Math.min(hottest, temp + warming * dt) : Math.max(lab.room_c, temp - cooling * dt);
  }
  return { ...b, wall, time: b.time + dt, temp };
}

export const measure = (lab: RatesLab, b: Bench): Bench => ({ ...b, filled: true, temp: lab.room_c, heating: false, mixed: null, started: null, held: 0 });
export const heat = (b: Bench, on: boolean): Bench => (b.filled && b.mixed === null ? { ...b, heating: on } : b);
export const addAcid = (b: Bench): Bench => (b.filled && b.mixed === null ? { ...b, mixed: b.time, mixedAt: b.temp, heating: false } : b);
export const stopwatch = (b: Bench): number => b.held + (b.started === null ? 0 : b.time - b.started);
export const startWatch = (b: Bench): Bench => (b.started === null ? { ...b, started: b.time } : b);
export const stopWatch = (b: Bench): Bench => (b.started === null ? b : { ...b, held: stopwatch(b), started: null });
export const resetWatch = (b: Bench): Bench => ({ ...b, held: 0, started: null });

// How far the reaction has gone towards hiding the cross: 0 when the acid
// goes in, 1 when the cross can no longer be seen.
export function progress(lab: RatesLab, run: Run, b: Bench): number {
  if (b.mixed === null) return 0;
  return Math.min(1, Math.max(0, (b.time - b.mixed) / seconds(lab, run, b.mixedAt)));
}

// How cloudy the liquid looks, 0 to 1. Sulphur comes out slowly at first
// and the liquid thickens quickly towards the end, so the cross stays
// plain for most of the time and goes in the last few seconds.
export const cloud = (p: number): number => p ** 6;

// What is seen looking down through the flask, in words.
export function seen(b: Bench, p: number): string {
  if (!b.filled) return 'The flask is empty.';
  if (b.mixed === null) return 'The mixture is clear and colourless. The cross is sharp.';
  if (p >= 1) return 'The cross can no longer be seen.';
  if (p > 0.9) return 'The liquid is thick with yellow sulphur. The cross is very faint.';
  if (p > 0.6) return 'The liquid is turning cloudy and pale yellow. The cross can still be seen.';
  return 'The acid is in. The liquid is still clear and the cross is sharp.';
}

// A stopwatch read to a tenth of a second.
export const reading = (s: number): string => s.toFixed(1);
