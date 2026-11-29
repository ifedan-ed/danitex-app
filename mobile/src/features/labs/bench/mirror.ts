// Copied from web/src/labs/mirror.ts; keep the two in step. Only the imports differ.
// The concave mirror by no parallax, apart from React
// (docs/labs-and-atlas.md): a concave mirror in a holder at one end of a
// rule along the bench, an object pin O on the principal axis in front of
// it, a search pin I, and the eye looking along the axis from the far end.
// The image and sagitta sums are the server's too (qbank.MirrorImage,
// MirrorSagitta, MirrorSwayLimit); the same numbers are in both tests.
// Nothing here is random. A reading is out because the learner stopped I
// at the edge of the no-parallax range instead of its middle, hardly moved
// the head while testing, or read the rule at the mirror's rim instead of
// its pole.

import type { Practical as PublicPractical } from '@/api/prep';
import { readNumber } from './read';

export type MirrorLab = NonNullable<NonNullable<PublicPractical['lab']>['concave_mirror']>;

// The image distance, in cm from the pole, of a real object u cm in front
// of a concave mirror of focal length f: 1/v = 1/f − 1/u (real-is-positive,
// the lens's own sum). Infinity at u = f, negative (virtual, behind the
// mirror) inside it.
export function imageDistance(f: number, u: number): number {
  return u === f ? Infinity : (u * f) / (u - f);
}

// How far the pole lies behind the plane of the rim: r − √(r² − (d/2)²).
export function sagitta(r: number, aperture: number): number {
  const a = aperture / 2;
  return r - Math.sqrt(r * r - a * a);
}

// The furthest the eye, `eye` cm from the pole, can move to one side and
// still see the image `v` cm out: past it, the line from the eye through
// the image meets the mirror's plane outside the rim.
export const swayLimit = (aperture: number, eye: number, v: number): number => ((aperture / 2) * (eye - v)) / v;

// The eye cannot see two tips part by less than about two minutes of arc.
export const eyeLimit = (2 / 60) * (Math.PI / 180);
// The head moves at most this far either side of the axis, a millimetre at a time.
export const headMaxCm = 5;
export const headStepCm = 0.1;
// The test for no parallax counts once the head is this far to the side.
export const swayCm = 2;
// The search pin moves a millimetre at a time; its stand and O's are 2 cm
// across, so their centres can come no nearer than that.
export const pinStepCm = 0.1;
export const standGapCm = 2;
// An optical pin: its shaft 0.6 mm thick, its point tapering over 1.5 mm.
export const pinDiaCm = 0.06;
export const pinPointCm = 0.15;

// Where things are, as marks on the rule (cm) and distances from the pole.
export const radiusOf = (lab: MirrorLab): number => 2 * lab.focal_cm;
export const sagittaOf = (lab: MirrorLab): number => sagitta(radiusOf(lab), lab.aperture_cm);
export const rimMark = (lab: MirrorLab): number => lab.pole_cm + sagittaOf(lab);
export const objectMark = (lab: MirrorLab, u: number): number => lab.pole_cm + u;
export const eyeFromPole = (lab: MirrorLab): number => lab.eye_cm - lab.pole_cm;

// The search pin's range on the rule: from just in front of the mirror's
// holder to 15 cm short of the eye.
export function pinLimits(lab: MirrorLab): [number, number] {
  return [Math.ceil((rimMark(lab) + 3) / pinStepCm) * pinStepCm, lab.eye_cm - 15];
}
export const pinAt = (step: number): number => Math.round(step) * pinStepCm;
export const stepFor = (mark: number): number => Math.round(mark / pinStepCm);

// Where I ends up when the learner moves it from `from` towards `to`: kept
// on the rule, and lifted over O's stand rather than through it, so a
// move that would put its stand on O's lands just beyond O, on the side it
// was going.
export function movePin(lab: MirrorLab, u: number, from: number, to: number): number {
  const [lo, hi] = pinLimits(lab);
  const o = objectMark(lab, u);
  let at = Math.min(hi, Math.max(lo, to));
  if (Math.abs(at - o) < standGapCm - 1e-9) at = to >= from ? o + standGapCm : o - standGapCm;
  return Math.round(Math.min(hi, Math.max(lo, at)) / pinStepCm) * pinStepCm;
}

// The parting of two points on the axis, `x` and `v` cm from the pole, as
// seen from the eye moved `h` cm to the right: each is seen h/(distance)
// to the left of where it was, so the nearer moves further, against the
// head. Positive means the point at x is to the right of the one at v. In
// the view's own units (offset ÷ distance), which at these small angles
// are radians.
export function parting(lab: MirrorLab, h: number, x: number, v: number): number {
  const e = eyeFromPole(lab);
  return h / (e - v) - h / (e - x);
}

// What the eye can tell: a parting under its limit is seen as none.
export const seen = (p: number): number => (Math.abs(p) <= eyeLimit + 1e-12 ? 0 : p);

// The head as far as it can go with the image still on the mirror.
export function fullSway(lab: MirrorLab, u: number): number {
  return Math.min(headMaxCm, swayLimit(lab.aperture_cm, eyeFromPole(lab), imageDistance(lab.focal_cm, u)));
}

// Whether the image of O's tip is in sight from the head at h.
export const inSight = (lab: MirrorLab, u: number, h: number): boolean =>
  Math.abs(h) < swayLimit(lab.aperture_cm, eyeFromPole(lab), imageDistance(lab.focal_cm, u)) - 1e-9;

// The marks on the rule at which I looks together with the image from the
// head at h: the parting under the eye's limit. Its middle is the image,
// to well under a millimetre; it is narrower the further the head moves.
export function noParallax(lab: MirrorLab, u: number, h: number): [number, number] {
  const e = eyeFromPole(lab);
  const v = imageDistance(lab.focal_cm, u);
  const k = eyeLimit / Math.max(Math.abs(h), 1e-6);
  const near = 1 / (e - v) - k;
  return [lab.pole_cm + (near > 0 ? e - 1 / near : -Infinity), lab.pole_cm + e - 1 / (1 / (e - v) + k)];
}

// Which side of the no-parallax range for the full sway I is on: nearer
// the mirror, in it, or further.
export type Side = 'near' | 'in' | 'far';
export function sideOf(lab: MirrorLab, u: number, mark: number): Side {
  const [lo, hi] = noParallax(lab, u, fullSway(lab, u));
  return mark < lo - 1e-9 ? 'near' : mark > hi + 1e-9 ? 'far' : 'in';
}

// What the eye sees at the head's place, in the view's units about the
// tip of the image: where each pin's tip is (as the eye can tell it), how
// thick it looks and how long its point; the image (inverted, magnified
// v/u); and the mirror's disc, whose edge the image slides towards as the
// head moves.
export interface Pin { x: number; width: number; point: number; distance: number }
export interface View {
  image: Pin & { inSight: boolean };
  pin: Pin;
  object: Pin;
  // The mirror's centre and radius.
  disc: { x: number; r: number };
}

export function view(lab: MirrorLab, u: number, pinMark: number, h: number): View {
  const e = eyeFromPole(lab);
  const v = imageDistance(lab.focal_cm, u);
  const m = v / u;
  const x = pinMark - lab.pole_cm;
  const at = (d: number): Pin => ({ x: seen(parting(lab, h, d, v)), width: pinDiaCm / (e - d), point: pinPointCm / (e - d), distance: e - d });
  return {
    image: { x: 0, width: (pinDiaCm * m) / (e - v), point: (pinPointCm * m) / (e - v), distance: e - v, inSight: inSight(lab, u, h) },
    pin: at(x),
    object: at(u),
    disc: { x: (h * v) / (e * (e - v)), r: lab.aperture_cm / 2 / e },
  };
}

// In words, no closer than the picture shows.
export function sideWords(p: number): string {
  if (p === 0) return 'on';
  return `${Math.abs(p) <= 4 * eyeLimit ? 'a little ' : ''}to the ${p < 0 ? 'left' : 'right'} of`;
}

export function says(lab: MirrorLab, u: number, pinMark: number, h: number): string {
  const look = view(lab, u, pinMark, h);
  if (!look.image.inSight) return 'The image is out of sight, off the edge of the mirror.';
  const pin = `The tip of I is ${sideWords(look.pin.x)} the tip of the image.`;
  // O's own tip is said only when it is near its image's, as at the centre of curvature.
  const near = Math.abs(h) >= 0.5 && Math.abs(parting(lab, h, u, imageDistance(lab.focal_cm, u))) <= 4 * eyeLimit;
  return near ? `${pin} The tip of O is ${sideWords(look.object.x)} the tip of its image.` : pin;
}

export const headWords = (h: number): string =>
  Math.abs(h) < 0.05 ? 'Your head is on the axis.' : `Your head is ${Math.abs(h).toFixed(1)} cm to the ${h < 0 ? 'left' : 'right'} of the axis.`;

// One object distance the table asks for and the row its v goes in.
export interface Distance { row: number; u: number }

export function distancesOf(p: PublicPractical, lab: MirrorLab): Distance[] {
  const out: Distance[] = [];
  (p.table?.rows ?? []).forEach((row, i) => {
    const u = readNumber(row?.[lab.u_column] ?? '');
    if (u !== null && u > 0) out.push({ row: i, u });
  });
  return out;
}
