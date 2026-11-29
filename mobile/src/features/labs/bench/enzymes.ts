// Copied from web/src/labs (same file name); keep the two in step.
// The amylase bench's rules, apart from React (docs/labs-and-atlas.md):
// water baths, a tube of starch and a tube of amylase, a thermometer, a
// spotting tile of iodine and the learner's stopwatch. How long the starch
// takes to go at a steady temperature is the server's sum too
// (qbank.StarchMinutes); the same numbers are in both tests. The bench
// works the reaction out from the temperature the mixture really is, so a
// mixture made before the tubes were warm runs at the wrong temperature at
// first. Denaturation does not come back on cooling. Nothing is random.

import type { Practical as PublicPractical } from '@/api/prep';

export type EnzymesLab = NonNullable<NonNullable<PublicPractical['lab']>['enzymes']>;

const R = 8.314;
// The fraction of the starch left when a drop no longer turns the iodine blue-black at all.
export const endPoint = 0.02;
// A tube in a bath reaches its temperature with this time constant, in seconds.
export const bathSeconds = 40;
// Boiled amylase has been at this temperature.
export const boiling = 100;
// Each tile has this many wells.
export const wells = 24;
const tick = 0.1;
// 5 cm³ of starch and 1 cm³ of amylase.
const starchCm3 = 5;
const amylaseCm3 = 1;

export const active = (lab: EnzymesLab, temp: number): number => 1 / (1 + Math.exp((temp - lab.denature_c) / lab.denature_width_c));
const arrhenius = (lab: EnzymesLab, temp: number): number =>
  Math.exp(((lab.activation_kj * 1000) / R) * (1 / (lab.reference_c + 273.15) - 1 / (temp + 273.15)));

// How long the starch takes to disappear at a steady temp °C, in minutes.
export const starchMinutes = (lab: EnzymesLab, temp: number): number =>
  lab.reference_minutes / (arrhenius(lab, temp) * (active(lab, temp) / active(lab, lab.reference_c)));
// What a learner who spots a drop every interval records.
export const spotted = (minutes: number, intervalSeconds: number): number => {
  const step = intervalSeconds / 60;
  return Math.ceil(minutes / step - 1e-9) * step;
};

// How fast the starch goes, per second, with the enzyme at temp and the
// least of it that has survived so far.
function decay(lab: EnzymesLab, temp: number, survived: number): number {
  return (Math.log(1 / endPoint) / (lab.reference_minutes * 60)) * arrhenius(lab, temp) * (survived / active(lab, lab.reference_c));
}

export type Well = { look: 'blue-black' | 'purple' | 'brown'; at: number };

export interface Bench {
  wall: number;
  time: number;
  worked: number;
  speed: number;
  bath: number;
  // Both tubes stand in the bath (or on the rack, at room temperature).
  inBath: boolean;
  starchTemp: number;
  amylaseTemp: number;
  // The least of the enzyme that any temperature it has been at has left active.
  survived: number;
  mixed: boolean;
  // The starch left in the mixture, 1 at the start.
  starch: number;
  started: number | null;
  held: number;
  tile: Well[];
}

export function newBench(lab: EnzymesLab, bath: number, boiled: boolean, wall: number): Bench {
  return { wall, time: 0, worked: 0, speed: 1, bath, inBath: false, starchTemp: lab.room_c, amylaseTemp: lab.room_c,
    survived: active(lab, boiled ? boiling : lab.room_c), mixed: false, starch: 1, started: null, held: 0, tile: [] };
}

export function advance(lab: EnzymesLab, b: Bench, wall: number): Bench {
  const time = b.time + (Math.max(0, wall - b.wall) / 1000) * b.speed;
  let { worked, starchTemp, amylaseTemp, survived, starch } = b;
  const around = b.inBath ? b.bath : lab.room_c;
  const k = 1 - Math.exp(-tick / bathSeconds);
  while (worked + tick <= time) {
    starchTemp += (around - starchTemp) * k;
    amylaseTemp = b.mixed ? starchTemp : amylaseTemp + (around - amylaseTemp) * k;
    survived = Math.min(survived, active(lab, amylaseTemp));
    if (b.mixed) starch *= Math.exp(-decay(lab, starchTemp, survived) * tick);
    worked += tick;
  }
  return { ...b, wall, time, worked, starchTemp, amylaseTemp, survived, starch };
}

export const standInBath = (b: Bench): Bench => ({ ...b, inBath: true });
// Poured together: the mixture is at the two tubes' mean temperature, by volume.
export function mix(b: Bench): Bench {
  if (b.mixed) return b;
  const t = (b.starchTemp * starchCm3 + b.amylaseTemp * amylaseCm3) / (starchCm3 + amylaseCm3);
  return { ...b, mixed: true, starchTemp: t, amylaseTemp: t };
}

export const stopwatch = (b: Bench): number => b.held + (b.started === null ? 0 : b.time - b.started);
export const startWatch = (b: Bench): Bench => (b.started === null ? { ...b, started: b.time } : b);
export const stopWatch = (b: Bench): Bench => (b.started === null ? b : { ...b, held: stopwatch(b), started: null });
export const resetWatch = (b: Bench): Bench => ({ ...b, held: 0, started: null });

// What a drop of the mixture does to the iodine: blue-black while much
// starch is left, purplish as it is broken down, and the iodine's own
// yellowish-brown once it has gone.
export function lookOf(starch: number): Well['look'] {
  if (starch > 0.15) return 'blue-black';
  if (starch > endPoint) return 'purple';
  return 'brown';
}
// A drop into the next well, at the stopwatch's time. Before mixing there
// is only starch, which turns the iodine blue-black.
export function spot(b: Bench): Bench {
  if (b.tile.length >= wells) return b;
  return { ...b, tile: [...b.tile, { look: lookOf(b.mixed ? b.starch : 1), at: stopwatch(b) }] };
}
export const cleanTile = (b: Bench): Bench => ({ ...b, tile: [] });

export const lookWords: Record<Well['look'], string> = {
  'blue-black': 'blue-black', purple: 'purplish-brown', brown: 'yellowish-brown, the colour of the iodine',
};

// The thermometer stands in the starch tube, then in the mixture.
export const thermometer = (b: Bench): number => b.starchTemp;
