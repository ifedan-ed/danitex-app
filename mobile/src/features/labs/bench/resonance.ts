// Copied from web/src/labs/resonance.ts; keep the two in step. Only the imports differ.
// The resonance tube, apart from React (docs/labs-and-atlas.md): a tube
// open at both ends raised and lowered in a tall jar of water, so that the
// air column above the water is closed at its bottom; tuning forks struck
// on a rubber pad and held over it; a metre rule clamped upright beside the
// jar; a thermometer for the room. The resonance lengths are the server's
// too (qbank.ResonanceLength); the same numbers are in both tests, so the
// bench never resonates where the marker would call l wrong.
//
// Nothing here is random. The loudness is a damped resonator's response to
// the fork, worked from the column's length, and the fork's sound dies
// away after a strike, by the clock. A length is out because the learner
// stopped past the peak and did not come back, took the second resonance
// for the first, read the rule at the wrong mark, or judged with a fork
// that had faded.

import type { Practical as PublicPractical } from '@/api/prep';
import { readNumber } from './read';

export type ResonanceLab = NonNullable<NonNullable<PublicPractical['lab']>['resonance_tube']>;

// The speed of sound in air, in m s⁻¹, at θ °C: 331 + 0.6θ.
export const soundSpeed = (roomC: number): number => 331 + 0.6 * roomC;

// How far above the open end the antinode stands, in cm: 0.3 of the
// tube's internal diameter.
export const endCorrection = (diameterCm: number): number => 0.3 * diameterCm;

// The length of the air column, in cm, at the nth resonance (from 1) of a
// fork of f Hz: l + c = (2n − 1)λ/4.
export function resonanceLength(lab: ResonanceLab, f: number, n = 1): number {
  return ((2 * n - 1) * soundSpeed(lab.room_c) * 100) / (4 * f) - endCorrection(lab.diameter_cm);
}

// The width, in cm, of a resonance's peak at half loudness: λ/(4q), the
// same for each resonance of one fork.
export const resonanceWidth = (lab: ResonanceLab, f: number): number => (soundSpeed(lab.room_c) * 100) / (4 * f * lab.q);

// The tube moves a millimetre at a time. The clamp cannot hold it with
// less than 3 cm of air above the water, and 5 cm of it stays under the
// water (qbank: resonanceShortestCm, resonanceUnderCm).
export const stepCm = 0.1;
export const shortestCm = 3;
export const underCm = 5;
export const longestCm = (lab: ResonanceLab): number => lab.tube_cm - underCm;
export const columnAt = (step: number): number => Math.round(step) * stepCm;
export const stepFor = (cm: number): number => Math.round(cm / stepCm);

// The share of the sound the column sends back up at each round trip, for
// the quality factor of its first resonance. A wave that loses a share
// 1 − ρ of itself each trip resonates over a width in phase of
// 2(1 − ρ)/√ρ at half power, and the first resonance's phase is π, so
// q = π√ρ / (2(1 − ρ)): solved for √ρ, the root of s² + (π/2q)s − 1 = 0.
export function returned(q: number): number {
  const k = Math.PI / (2 * q);
  const s = (-k + Math.sqrt(k * k + 4)) / 2;
  return s * s;
}

// How strongly the column answers the fork, from 0 to 1 at a resonance: a
// damped resonator's response. The sound's phase over the trip down to the
// water and back, with the antinode c above the rim, is ψ = 4πf(l + c)/V;
// the column booms where the trip is an odd number of half waves, ψ = π,
// 3π…, and the returning waves are in step with the prongs. Between those
// lengths it hardly answers at all.
export function response(lab: ResonanceLab, f: number, l: number): number {
  const rho = returned(lab.q);
  const psi = (4 * Math.PI * f * (l + endCorrection(lab.diameter_cm))) / (soundSpeed(lab.room_c) * 100);
  return ((1 - rho) ** 2) / (1 + rho * rho + 2 * rho * Math.cos(psi));
}

// The fork's own sound, heard without the column's help, as a share of the
// loudness at resonance: faint, but enough to tell a fork is sounding.
export const directShare = 0.04;

// The fork's amplitude, from 1 at the strike, `seconds` after it; 0 when it
// has not been struck. It dies away as the prongs give their energy to the
// air: to 1/e in fade_s seconds.
export const amplitude = (lab: ResonanceLab, seconds: number | null): number =>
  seconds === null ? 0 : Math.exp(-Math.max(0, seconds) / lab.fade_s);

// The loudness meter's full scale, and its reading: the sound's power, the
// fork's (its amplitude squared) times the column's help.
export const meterMax = 10;
export function loudness(lab: ResonanceLab, f: number, l: number, seconds: number | null): number {
  const a = amplitude(lab, seconds);
  return meterMax * a * a * (directShare + (1 - directShare) * response(lab, f, l));
}

// Too faint to judge by: when even a resonance would move the needle less
// than a tenth of its scale. The fork must be struck again.
export const faintBelow = 0.1;
export const isFaint = (lab: ResonanceLab, seconds: number | null): boolean => amplitude(lab, seconds) ** 2 < faintBelow;
// Silent: the meter cannot be seen to move at all, and nothing need be drawn.
export const isSilent = (lab: ResonanceLab, seconds: number | null): boolean => amplitude(lab, seconds) ** 2 < 0.002;

// The resonances of a fork the tube can reach, from the first.
export function resonancesOf(lab: ResonanceLab, f: number): number[] {
  const out: number[] = [];
  for (let n = 1; n <= 6; n += 1) {
    const l = resonanceLength(lab, f, n);
    if (l > longestCm(lab)) break;
    out.push(l);
  }
  return out;
}

// Which resonance (1, 2…) the column is at the peak of: within the
// millimetre or so where the column answers at 95% of its best. With a
// width of 5 mm or more (qbank refuses less) there is always a millimetre
// in it.
export const peakShare = 0.95;
export function atPeak(lab: ResonanceLab, f: number, l: number): number | null {
  if (response(lab, f, l) < peakShare) return null;
  const all = resonancesOf(lab, f);
  let best = 0;
  all.forEach((at, i) => { if (Math.abs(at - l) < Math.abs((all[best] ?? at) - l)) best = i; });
  return all.length ? best + 1 : null;
}

// Where the column is against the nearest resonance's peak: inside the
// half-loudness width ('peak'), or shorter or longer than it. Going in on
// one side and out on the other is going through the peak.
export type Side = 'below' | 'peak' | 'above';
export function sideOf(lab: ResonanceLab, f: number, l: number): Side {
  const all = resonancesOf(lab, f);
  const near = all.reduce((a, b) => (Math.abs(b - l) < Math.abs(a - l) ? b : a), all[0] ?? Infinity);
  const half = resonanceWidth(lab, f) / 2;
  return l < near - half ? 'below' : l > near + half ? 'above' : 'peak';
}

// A short column, where raising the tube meets the first resonance before
// any other: well below the first, three widths short of it.
export const isShort = (lab: ResonanceLab, f: number, l: number): boolean => l < resonanceLength(lab, f, 1) - 3 * resonanceWidth(lab, f);

// One fork the table asks for and the row its length goes in.
export interface Fork { row: number; shown: string; f: number }

export function forksOf(p: PublicPractical, lab: ResonanceLab): Fork[] {
  const out: Fork[] = [];
  (p.table?.rows ?? []).forEach((row, i) => {
    const shown = row?.[lab.f_column] ?? '';
    const f = readNumber(shown);
    if (f !== null && f > 0) out.push({ row: i, shown, f });
  });
  return out;
}

// Where things stand on the upright metre rule, in cm: the water's surface
// (the bottom of its meniscus, which creeps up the glass by `meniscusCm`),
// the jar's rim, and the top of the tube l above the water.
export const meniscusCm = 0.2;
export const rimMark = (lab: ResonanceLab): number => lab.water_mark_cm + lab.rim_cm;
export const topMark = (lab: ResonanceLab, l: number): number => lab.water_mark_cm + l;
// The tube starts where the last class left it, well up: a learner must
// lower it to a short column before raising it through the first
// resonance, as the procedure says.
export const startCm = (lab: ResonanceLab): number => Math.min(45, longestCm(lab));

// What a learner hears, in words: never where the peak is, only how the
// column sounds now.
export function heard(lab: ResonanceLab, f: number, l: number, seconds: number | null): string {
  if (seconds === null) return 'The fork is silent: strike it.';
  if (isFaint(lab, seconds)) return 'The fork has faded: strike it again.';
  return response(lab, f, l) >= 0.5 ? 'The column resonates loudly.' : 'The fork hums over the tube.';
}
