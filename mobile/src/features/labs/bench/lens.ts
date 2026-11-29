// Copied from web/src/labs/lens.ts; keep the two in step. Only the imports differ.
// The converging lens on an optical bench, apart from React
// (docs/labs-and-atlas.md): a lamp box with a cross-wire, the lens in a
// holder and a white screen, standing on a rule along the bench. The
// arithmetic is the server's too (qbank.LensImage); the same numbers are in
// both tests. Nothing here is random. A reading is out because the learner
// stopped the screen at the edge of the sharp range instead of its middle,
// read the rule wrongly, or took the screen's mark for v.

import type { Practical as PublicPractical } from '@/api/prep';
import { readNumber } from './read';

export type LensLab = NonNullable<NonNullable<PublicPractical['lab']>['lens']>;

// The image distance, in cm, of a real object u cm from a converging lens
// of focal length f: 1/v = 1/f − 1/u (real-is-positive). Infinity at u = f,
// negative (a virtual image no screen can catch) inside it.
export function imageDistance(f: number, u: number): number {
  return u === f ? Infinity : (u * f) / (u - f);
}

// The eye takes a blur smaller than this on the screen, in cm, for a point.
export const eyeBlurCm = 0.05;

// The diameter, in cm, of the patch of light one point of the object makes
// on a screen `s` cm from the lens: the cone of rays from the lens's whole
// aperture narrows to the image point at v and spreads again beyond it.
// With no real image (u ≤ f) the rays never meet: the screen catches only
// a wide patch, as wide as the lens at least.
export function blurCm(lab: LensLab, u: number, s: number): number {
  const v = imageDistance(lab.focal_cm, u);
  if (!Number.isFinite(v) || v <= 0) return lab.aperture_cm * (1 + s / Math.max(u, 1));
  return (lab.aperture_cm * Math.abs(s - v)) / v;
}

export const looksSharp = (blur: number): boolean => blur <= eyeBlurCm + 1e-9;

// The screen positions, as distances from the lens, over which the image
// looks sharp: v ± eye blur × v / aperture. The image is in the middle.
export function sharpRange(lab: LensLab, u: number): [number, number] {
  const v = imageDistance(lab.focal_cm, u);
  const half = (eyeBlurCm * v) / lab.aperture_cm;
  return [v - half, v + half];
}

// One object distance the table asks for and the row its v goes in.
export interface Distance { row: number; u: number }

export function distancesOf(p: PublicPractical, lab: LensLab): Distance[] {
  const out: Distance[] = [];
  (p.table?.rows ?? []).forEach((row, i) => {
    const u = readNumber(row?.[lab.u_column] ?? '');
    if (u !== null && u > 0) out.push({ row: i, u });
  });
  return out;
}

// The screen moves a millimetre at a time; its holder cannot come nearer
// the lens's than this, nor go off the end of the rule.
export const screenStepCm = 0.1;
export const nearestCm = 3;

// Where things stand on the rule, in cm: the lens's centre line u from the
// cross-wire; the screen's range for that lens.
export const lensMark = (lab: LensLab, u: number): number => lab.object_cm + u;
export const screenLimits = (lab: LensLab, u: number): [number, number] => [lensMark(lab, u) + nearestCm, lab.bench_cm - 1];

// The screen's mark on the rule for a slider step, and the step for a mark.
export const screenAt = (step: number): number => Math.round(step) * screenStepCm;
export const stepFor = (mark: number): number => Math.round(mark / screenStepCm);

// How the image on the screen looks, for the drawing: its height (the
// cross-wire's square is `objectCm` high; inverted, magnified v/u), how
// much it is blurred beyond what the eye forgives, and how bright it is.
// The blur the eye cannot see is drawn as none, so a learner sees the
// image come sharp and stay sharp over the range, as on the bench; beyond
// it, the blur grows as the patch of light does.
export const objectCm = 2;

export interface Seen { heightCm: number; extraBlurCm: number; brightness: number; image: boolean }

export function onScreen(lab: LensLab, u: number, s: number): Seen {
  const v = imageDistance(lab.focal_cm, u);
  const blur = blurCm(lab, u, s);
  if (!Number.isFinite(v) || v <= 0) return { heightCm: objectCm * (1 + s / u), extraBlurCm: blur, brightness: 0.25, image: false };
  const m = s / u;
  // The light through the lens is spread over the image's area: a larger
  // image is a dimmer one (a magnification of 5 is noticeably dim).
  return { heightCm: objectCm * m, extraBlurCm: Math.max(0, blur - eyeBlurCm), brightness: Math.min(1, 1.6 / Math.max(m, 0.4)), image: true };
}

// Where the learner has been with the screen, for the guide: whether the
// image has come sharp, and from which side it was entered, so that
// leaving it on the other side ("past") is told once both ends are found.
export type Side = 'near' | 'far';
export const sideOf = (lab: LensLab, u: number, s: number): Side | 'sharp' => {
  const [lo, hi] = sharpRange(lab, u);
  return s < lo - 1e-9 ? 'near' : s > hi + 1e-9 ? 'far' : 'sharp';
};

// How much of that blur is drawn on the screen's face, in px of a face
// drawn 16 px to the centimetre: enough that a millimetre more than the eye
// forgives already softens the cross-wire, as it does to a learner who is
// looking for it; capped where the image is only a smudge anyway.
export const blurPxPerCm = 30;
export const drawnBlur = (seen: Seen): number => Math.min(40, seen.extraBlurCm * blurPxPerCm);
