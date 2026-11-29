// Copied from web/src/labs/photoelectric.ts; keep the two in step. Only the imports differ.
// The photoelectric bench, apart from React (docs/labs-and-atlas.md): a
// vacuum photocell in a light-tight box with a lid; a mercury lamp behind
// an iris, with colour filters that each pass one line of its spectrum in
// through a window that can be covered; a potentiometer that makes the
// anode negative, read on a voltmeter across the cell; a microammeter in
// series with a 5 µA range and a sensitive 50 nA range. The stopping
// potentials are the server's too (qbank.StoppingPotential); the same
// numbers are in both tests, so the bench never stops the current where
// the marker would call V_s wrong.
//
// Nothing here is random. eV_s = hf − φ; the current at a reverse p.d. V
// is I₀(1 − V/V_s)², from the electrons' spread of energies, so it dies
// away smoothly and its last trickle is too small to see on the 5 µA
// range; the iris scales it and leaves V_s alone; with the lid off the
// room's light adds a current of its own that does not reach zero within
// the potentiometer's reach. A V_s is out because the learner stopped at
// zero on the coarse range, left the lid off, or misread the voltmeter.

import type { Practical as PublicPractical } from '@/api/prep';
import { readNumber } from './read';

export type PhotoelectricLab = NonNullable<NonNullable<PublicPractical['lab']>['photoelectric']>;

// The constants the syllabus gives.
export const planckH = 6.63e-34; // J s
export const electronCharge = 1.6e-19; // C
export const lightSpeed = 3.0e8; // m s⁻¹

// The frequency, in Hz, of light of wavelength nm nanometres: f = c/λ.
export const photonFrequency = (nm: number): number => lightSpeed / (nm * 1e-9);

// The reverse p.d., in V, that just stops the fastest electrons:
// eV_s = hf − φ. Below the threshold frequency it is negative and no
// electron is freed at all.
export const stoppingPotential = (phiEV: number, nm: number): number => (planckH * photonFrequency(nm)) / electronCharge - phiEV;

// The photocurrent, in µA, at a reverse p.d. of v volts, for a line whose
// current at zero p.d. is i0 µA: I₀(1 − v/V_s)², none at or beyond V_s.
// Few electrons leave with nearly the most energy (the Fowler–DuBridge
// result: the current grows as the square of the energy to spare), so the
// current comes down to zero gently, never with a corner.
export function photoCurrent(i0: number, vs: number, v: number): number {
  if (vs <= 0 || v >= vs) return 0;
  const x = 1 - Math.max(0, v) / vs;
  return i0 * x * x;
}

// The p.d. at which a current of i0 µA at zero p.d. falls below what a
// needle shows (limit µA): a little short of V_s.
export const photoCutoffSeen = (i0: number, vs: number, limit: number): number =>
  vs <= 0 || i0 <= limit ? 0 : vs * (1 - Math.sqrt(limit / i0));

// The microammeter's two ranges. Each is drawn in its own unit (the
// sensitive one in nA), with fifty divisions. A needle less than a fifth
// of a division off zero cannot be told from zero (qbank: PhotoEyeLimit).
export interface Range { id: 'coarse' | 'sensitive'; label: string; max: number; division: number; unit: string; perUA: number }
export const ranges: readonly Range[] = [
  { id: 'coarse', label: '5 µA', max: 5, division: 0.1, unit: 'µA', perUA: 1 },
  { id: 'sensitive', label: '50 nA', max: 50, division: 1, unit: 'nA', perUA: 1000 },
];
export const rangeOf = (id: Range['id']): Range => ranges.find((r) => r.id === id) as Range;
export const eyeLimitUA = (r: Range): number => r.division / 5 / r.perUA;

// What the needle shows, in the range's own unit. Under a fifth of a
// division it rests on zero: the pivot's friction holds it there, so the
// drawing and a screen reader show what the eye would, never a current no
// one could see.
export function needle(r: Range, ua: number): number {
  return ua < eyeLimitUA(r) ? 0 : ua * r.perUA;
}
export const overloaded = (r: Range, ua: number): boolean => ua * r.perUA > r.max;

// The iris: how much of the lamp's light it lets through, by the area of
// its opening.
export type Iris = 'open' | 'half' | 'quarter';
export const irisShare: Record<Iris, number> = { open: 1, half: 0.5, quarter: 0.25 };
export const irisNames: Record<Iris, string> = { open: 'Open', half: 'Half', quarter: 'Quarter' };

// The room's light, which reaches the cathode when the lid is off: the
// fluorescent tubes' mercury lines and daylight's near ultraviolet through
// the window glass (320 nm), each a share of room_ua. Its 320 nm part's
// electrons need 1.79 V to stop, beyond the potentiometer's 1.5 V, so with
// the lid off the current never truly reaches zero.
export const roomLight: readonly { nm: number; share: number }[] = [
  { nm: 320, share: 0.2 }, { nm: 365, share: 0.15 }, { nm: 404.7, share: 0.15 }, { nm: 435.8, share: 0.2 }, { nm: 546.1, share: 0.3 },
];
export function roomCurrent(lab: PhotoelectricLab, v: number): number {
  return lab.room_ua * roomLight.reduce((sum, c) => sum + c.share * photoCurrent(1, stoppingPotential(lab.work_function_ev, c.nm), v), 0);
}

// One line the table asks for: its row, its wavelength as given, and the
// current it gives at zero p.d. through its filter with the iris open.
export interface Line { row: number; shown: string; nm: number; i0: number }

export function linesOf(p: PublicPractical, lab: PhotoelectricLab): Line[] {
  const out: Line[] = [];
  (p.table?.rows ?? []).forEach((row, i) => {
    const shown = row?.[lab.lambda_column] ?? '';
    const nm = readNumber(shown);
    if (nm !== null && nm > 0) out.push({ row: i, shown, nm, i0: lab.zero_ua?.[i] ?? 0 });
  });
  return out;
}

// How the bench is set: the filter in the window (none: its blank plate),
// the window covered or not, the lid on or off, the iris, the reverse p.d.
export interface Setting { line: Line | undefined; covered: boolean; lid: boolean; iris: Iris; v: number }

// The lamp's part of the current, in µA: none with the window covered or
// no filter in it.
export function lampCurrent(lab: PhotoelectricLab, s: Setting): number {
  if (!s.line || s.covered) return 0;
  return photoCurrent(s.line.i0 * irisShare[s.iris], stoppingPotential(lab.work_function_ev, s.line.nm), s.v);
}
// All of it: the lamp's, and the room's when the lid is off.
export const totalCurrent = (lab: PhotoelectricLab, s: Setting): number => lampCurrent(lab, s) + (s.lid ? 0 : roomCurrent(lab, s.v));

// The potentiometer moves 5 mV a step (qbank: photoStepV).
export const stepV = 0.005;
export const pdSteps = (lab: PhotoelectricLab): number => Math.round(lab.pd_max_v / stepV);
// Held to the millivolt, so a p.d. is the same number however it was reached.
export const pdAt = (step: number): number => Math.round(Math.round(step) * stepV * 1000) / 1000;

// Where the needle, on the sensitive range, leaves zero for this line and
// iris: the stopping potential as a careful learner finds it.
export function seenCutoff(lab: PhotoelectricLab, line: Line, iris: Iris): number {
  return photoCutoffSeen(line.i0 * irisShare[iris], stoppingPotential(lab.work_function_ev, line.nm), eyeLimitUA(rangeOf('sensitive')));
}
// More than this past where the needle came to rest is well beyond it.
export const beyondV = 0.02;

// What the bench says to the guide about the needle now (the events of
// qbank's labEvents): null for nothing.
export type Reading = 'flows' | 'coarse_zero' | 'cutoff' | 'beyond' | 'stray' | 'overload' | null;
export function readingOf(lab: PhotoelectricLab, s: Setting, r: Range): Reading {
  const total = totalCurrent(lab, s);
  const lamp = lampCurrent(lab, s);
  if (overloaded(r, total)) return 'overload';
  const zero = needle(r, total) === 0;
  // The room's light shows on the needle where the lamp's alone would not.
  if (!s.lid && !zero && needle(r, lamp) === 0) return 'stray';
  if (!s.line || s.covered || !s.lid) return !zero && lamp > 0 ? 'flows' : null;
  if (!zero) return s.v < stepV / 2 ? 'flows' : null;
  if (lamp <= 0 && s.v <= 0) return null;
  if (r.id === 'coarse') return lamp >= eyeLimitUA(rangeOf('sensitive')) ? 'coarse_zero' : null;
  return s.v - seenCutoff(lab, s.line, s.iris) < beyondV ? 'cutoff' : 'beyond';
}

// The beam's colour for each line, as the eye sees the filter's light (the
// ultraviolet is drawn as a faint violet: the eye sees almost none of it).
export function beamColour(nm: number): string {
  if (nm < 390) return '#8b5cf6';
  if (nm < 420) return '#7c3aed';
  if (nm < 470) return '#2563eb';
  if (nm < 520) return '#0d9488';
  if (nm < 565) return '#22a33a';
  if (nm < 590) return '#e0b300';
  return '#e8590c';
}
export const lineName = (nm: number): string =>
  nm < 390 ? 'ultraviolet' : nm < 420 ? 'violet' : nm < 470 ? 'blue' : nm < 520 ? 'blue-green' : nm < 565 ? 'green' : nm < 590 ? 'yellow' : 'orange';
