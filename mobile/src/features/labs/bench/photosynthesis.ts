// Copied from web/src/labs (same file name); keep the two in step.
// The pondweed bench's rules, apart from React (docs/labs-and-atlas.md):
// a shoot of Elodea in a boiling tube, a lamp on a metre rule, a beaker of
// water as a heat shield, the room's lights, and sodium hydrogencarbonate.
// The steady rate is the server's sum too (qbank.PhotosynthesisRate); the
// same numbers are in both tests. The shoot takes time to settle at a new
// rate, and an unshielded lamp warms the water slowly. Bubbles leave the
// cut end evenly, so nothing is random: a count is out because the
// learner counted before the shoot had settled, left the room lights on,
// left the shield out, or miscounted.

import type { Practical as PublicPractical } from '@/api/prep';

export type PhotosynthesisLab = NonNullable<NonNullable<PublicPractical['lab']>['photosynthesis']>;

export const curvature = 0.95;
export const lightAt = (cm: number): number => 10000 / (cm * cm);

// The steady rate, bubbles a minute, in `light` units, with the water dt °C
// warmer than the room.
export function rate(light: number, slope: number, max: number, dt: number): number {
  const p = max * 2 ** (dt / 10);
  const x = slope * light + p;
  return (x - Math.sqrt(x * x - 4 * curvature * slope * light * p)) / (2 * curvature);
}

// How quickly the shoot settles at a new rate, and the water at a new
// temperature: the time constants, in seconds of the bench's own clock.
export const settleSeconds = 40;
export const warmSeconds = 120;
// The lamp slides along the rule from 10 to 60 cm, half a centimetre a click.
export const nearest = 10;
export const furthest = 60;
export const lampStep = 0.5;
// The bench is worked out in small fixed steps, so that it comes out the
// same however the frames fall.
const tick = 0.05;

export interface Bench {
  wall: number;
  // The bench's own clock, and how far it has been worked out.
  time: number;
  worked: number;
  speed: number;
  lamp: boolean;
  cm: number;
  roomLights: boolean;
  shield: boolean;
  extra: boolean;
  // The shoot's rate now, bubbles a minute; the water's temperature.
  rate: number;
  temp: number;
  // How far the next bubble has grown (0 to 1), and how many have left the cut end.
  phase: number;
  released: number;
  // When the last few left, on the bench's clock, to draw them rising.
  recent: number[];
  started: number | null;
  held: number;
  tally: number;
}

export function light(lab: PhotosynthesisLab, b: Pick<Bench, 'lamp' | 'cm' | 'roomLights'>): number {
  return (b.lamp ? lightAt(b.cm) : 0) + (b.roomLights ? lab.room_light : 0);
}
export function warmth(lab: PhotosynthesisLab, b: Pick<Bench, 'lamp' | 'cm' | 'shield'>): number {
  return b.lamp && !b.shield ? lab.warming_c * (nearest / b.cm) ** 2 : 0;
}
// Where the shoot is heading: the steady rate for the bench as it stands.
export function target(lab: PhotosynthesisLab, b: Bench): number {
  return rate(light(lab, b), lab.slope, b.extra ? lab.extra_max_rate : lab.max_rate, b.temp - lab.room_c);
}

// The bench as it is first seen: the room's lights on, the lamp off at the
// far end, no shield; the shoot has long been in the room's light.
export function newBench(lab: PhotosynthesisLab, wall: number): Bench {
  const b: Bench = { wall, time: 0, worked: 0, speed: 1, lamp: false, cm: furthest, roomLights: true, shield: false, extra: false,
    rate: 0, temp: lab.room_c, phase: 0, released: 0, recent: [], started: null, held: 0, tally: 0 };
  return { ...b, rate: target(lab, b) };
}

// advance brings the bench up to the wall clock, a small step at a time.
export function advance(lab: PhotosynthesisLab, b: Bench, wall: number): Bench {
  const time = b.time + (Math.max(0, wall - b.wall) / 1000) * b.speed;
  let { worked, rate: r, temp, phase, released } = b;
  const recent = [...b.recent];
  const heat = lab.room_c + warmth(lab, b);
  while (worked + tick <= time) {
    temp += (heat - temp) * (1 - Math.exp(-tick / warmSeconds));
    const aim = target(lab, { ...b, temp });
    r += (aim - r) * (1 - Math.exp(-tick / settleSeconds));
    phase += (r / 60) * tick;
    worked += tick;
    if (phase >= 1) {
      phase -= 1;
      released += 1;
      recent.push(worked);
    }
  }
  return { ...b, wall, time, worked, rate: r, temp, phase, released, recent: recent.filter((t) => time - t < 4).slice(-8) };
}

export const stopwatch = (b: Bench): number => b.held + (b.started === null ? 0 : b.time - b.started);
export const startWatch = (b: Bench): Bench => (b.started === null ? { ...b, started: b.time } : b);
export const stopWatch = (b: Bench): Bench => (b.started === null ? b : { ...b, held: stopwatch(b), started: null });
export const resetWatch = (b: Bench): Bench => ({ ...b, held: 0, started: null });
export const moveLamp = (b: Bench, cm: number): Bench => ({ ...b, cm: Math.min(furthest, Math.max(nearest, Math.round(cm / lampStep) * lampStep)) });

// What is seen at the tube, in words.
export function seen(lab: PhotosynthesisLab, b: Bench): string {
  const r = b.rate;
  const pace = r < 2 ? 'Now and then a bubble leaves the cut end of the stem.' : r < 15 ? 'Bubbles leave the cut end of the stem steadily.' : 'A quick stream of bubbles leaves the cut end of the stem.';
  const settling = Math.abs(target(lab, b) - r) > 0.5 ? ' The stream is still changing.' : '';
  return pace + settling;
}
