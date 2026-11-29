// Copied from web/src/labs (same file name); keep the two in step.
// Paper chromatography's rules, apart from React (docs/labs-and-atlas.md):
// a sheet of chromatography paper with a base line and a spot of each
// sample on it, stood in a tank of solvent. The front rises as the square
// root of time (Washburn: h² = wick·t); each dye travels its R_f of the
// front's distance from the base line and spreads as it goes. The server
// checks the same practical (qbank.ChromatographyLab). Nothing here is
// random: a reading is out because the learner did something the
// precautions warn against, or read the rule wrongly.

import type { Practical as PublicPractical } from '@/api/prep';

export type ChromatographyLab = NonNullable<NonNullable<PublicPractical['lab']>['chromatography']>;
export type Dye = NonNullable<ChromatographyLab['dyes']>[number];

export const dyesOf = (lab: ChromatographyLab) => lab.dyes ?? [];
export const lanesOf = (lab: ChromatographyLab) => lab.lanes ?? [];
export const spotsList = (lab: ChromatographyLab) => lab.spots ?? [];

// What the base line is drawn with, and how the samples are spotted.
export type Line = 'pencil' | 'felt';
export type Spotting = 'small' | 'large';

// The depths of solvent offered: the procedure's 1 cm, a shallow half
// centimetre, and more than reaches the base line.
export const depthsFor = (lab: ChromatographyLab): number[] => [0.5, 1, Math.round((lab.base_line_cm + 0.5) * 10) / 10];

// With the tank uncovered the solvent evaporates from the paper as fast as
// it climbs, once it is this high above the pool: the front creeps and
// stalls.
export const stallCm = 5;

// A spot's size on the base line, in cm: one touch of the capillary, dried
// and touched again, or one big blot. It lengthens as it travels.
export const spotCm: Record<Spotting, number> = { small: 0.3, large: 0.9 };
export const spreadPerCm = 0.06;

// The bench's clock, in minutes in the tank; it runs at `speed` times the
// wall clock, since a real run takes twenty minutes or so.
export const speeds = [10, 30, 60];

export interface Bench {
  wall: number;
  speed: number;
  line: Line | null;
  spotting: Spotting | null;
  depth: number;
  covered: boolean;
  // In the tank since minute 0 of `minutes`.
  standing: boolean;
  minutes: number;
  // Taken out, with the front where it was then (cm from the base line).
  out: boolean;
  front: number;
  marked: boolean;
  dry: boolean;
}

export function newBench(wall: number, speed = 30): Bench {
  return { wall, speed, line: null, spotting: null, depth: 1, covered: true, standing: false, minutes: 0, out: false, front: 0, marked: false, dry: false };
}

// How high the front stands above the pool after `minutes`, in cm.
export function rise(lab: ChromatographyLab, minutes: number, covered: boolean): number {
  const t = Math.max(0, minutes);
  if (covered) return Math.sqrt(lab.wick_cm2_per_min * t);
  return stallCm * Math.sqrt(1 - Math.exp((-lab.wick_cm2_per_min * t) / (stallCm * stallCm)));
}

// How long the front takes to rise `cm` above the pool in a covered tank,
// in minutes (qbank.ChromatographyMinutes).
export const minutesFor = (lab: ChromatographyLab, cm: number): number => (cm * cm) / lab.wick_cm2_per_min;

// Whether the pool reaches the base line: the spots dissolve into it.
export const drowned = (lab: ChromatographyLab, b: Bench): boolean => b.depth >= lab.base_line_cm;

// The front's distance from the base line now, in cm; at most the top of
// the paper. Below the base line it is negative.
export function frontNow(lab: ChromatographyLab, b: Bench): number {
  if (b.out) return b.front;
  if (!b.standing) return -lab.base_line_cm;
  return Math.min(lab.paper_cm, b.depth + rise(lab, b.minutes, b.covered)) - lab.base_line_cm;
}

// Whether the solvent has reached the top edge of the paper: the front is
// lost and the spots go on moving.
export const overTop = (lab: ChromatographyLab, b: Bench): boolean => frontNow(lab, b) >= lab.paper_cm - lab.base_line_cm - 1e-9;

// Why this sheet can give no result, or null.
export type Spoiled = 'drowned' | 'ink' | 'top' | 'lost';
export function spoiled(lab: ChromatographyLab, b: Bench): Spoiled | null {
  if (b.standing && drowned(lab, b)) return 'drowned';
  if (b.standing && b.line === 'felt' && frontNow(lab, b) > 0.5) return 'ink';
  if (b.standing && overTop(lab, b)) return 'top';
  if (b.dry && !b.marked) return 'lost';
  return null;
}

// A spot: its centre and its height, in cm from the base line.
export interface Spot { dye: number; centre: number; height: number; width: number }
export function spotsOf(lab: ChromatographyLab, b: Bench, lane: number): Spot[] {
  const l = lanesOf(lab)[lane];
  if (!l || !b.spotting) return [];
  const travelled = b.standing && !drowned(lab, b) ? Math.max(0, frontNow(lab, b)) : 0;
  return (l.dyes ?? []).map((dye) => {
    const centre = (dyesOf(lab)[dye]?.rf ?? 0) * travelled;
    const start = spotCm[b.spotting!];
    return { dye, centre, height: start + spreadPerCm * centre * 1.6, width: start + spreadPerCm * centre * 0.6 };
  });
}

// The spot a table row is about.
export function spotOfRow(lab: ChromatographyLab, b: Bench, row: number): Spot | null {
  const s = spotsList(lab)[row];
  if (!s) return null;
  return spotsOf(lab, b, s.lane).find((p) => p.dye === s.dye) ?? null;
}

// advance brings the bench up to the wall clock.
export function advance(b: Bench, wall: number): Bench {
  const dt = Math.max(0, wall - b.wall);
  const running = b.standing && !b.out;
  return { ...b, wall, minutes: running ? b.minutes + (dt / 60000) * b.speed : b.minutes };
}

export const drawLine = (b: Bench, line: Line): Bench => (b.standing || b.spotting ? b : { ...b, line });
export const spot = (b: Bench, spotting: Spotting): Bench => (b.line && !b.standing ? { ...b, spotting } : b);
export const pour = (b: Bench, depth: number): Bench => (b.standing ? b : { ...b, depth });
export const cover = (b: Bench, covered: boolean): Bench => (b.out ? b : { ...b, covered });
export const stand = (b: Bench): Bench => (b.line && b.spotting && !b.standing ? { ...b, standing: true, minutes: 0 } : b);
export function takeOut(lab: ChromatographyLab, b: Bench): Bench {
  if (!b.standing || b.out) return b;
  return { ...b, out: true, front: frontNow(lab, b) };
}
export const markFront = (b: Bench): Bench => (b.out && !b.dry ? { ...b, marked: true } : b);
export const dry = (b: Bench): Bench => (b.out ? { ...b, dry: true } : b);
export const fresh = (b: Bench, wall: number): Bench => newBench(wall, b.speed);

// What is seen on the bench, in words.
export function seen(lab: ChromatographyLab, b: Bench): string {
  const why = spoiled(lab, b);
  if (why === 'drowned') return 'The base line is under the solvent. The spots are dissolving into the pool, which is turning coloured; nothing is climbing the paper.';
  if (why === 'ink') return 'The felt-tip line is running: its own dyes are climbing the paper in streaks across every lane, among the samples.';
  if (why === 'top') return 'The solvent has reached the top edge of the paper. The front can no longer be marked, and the spots are still moving.';
  if (why === 'lost') return 'The paper is dry, and the solvent front was never marked: where it reached can no longer be seen.';
  if (!b.line) return 'A clean sheet of chromatography paper.';
  if (!b.spotting) return `The base line is drawn ${lab.base_line_cm} cm from the bottom.`;
  if (!b.standing) return 'The samples are spotted on the base line.';
  if (b.out) {
    if (b.dry) return 'The paper is dry. The pencil line marks where the solvent front reached.';
    return b.marked ? 'The paper is out, the front marked in pencil. It is still damp.' : 'The paper is out and damp; the wet edge of the solvent can still be seen.';
  }
  const f = frontNow(lab, b);
  if (f <= 0) return 'The solvent is soaking up the paper towards the base line.';
  const near = lab.paper_cm - lab.base_line_cm - f;
  const stalled = !b.covered && rise(lab, b.minutes + 5, false) - rise(lab, b.minutes, false) < 0.05;
  if (stalled) return 'The tank is uncovered: the solvent is evaporating from the paper as fast as it climbs, and the front has almost stopped.';
  return near < 1.5 ? 'The solvent front is close to the top of the paper.' : 'The solvent is climbing the paper and the spots are pulling apart.';
}

// The clock in the tank, in minutes and seconds.
export function clockText(minutes: number): string {
  const s = Math.floor(minutes * 60);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
