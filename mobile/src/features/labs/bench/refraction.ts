// Copied from web/src/labs/refraction.ts; keep the two in step. Only the imports differ.
// Refraction through a rectangular glass block's rules, apart from React
// (docs/labs-and-atlas.md): the pin method on a drawing board. Snell's law
// and the lateral displacement are the server's too
// (qbank.RefractionAngle, LateralDisplacement); the same numbers are in
// both tests. Nothing here is random: the angle of refraction and the
// displacement are measured from the lines through the learner's own pins,
// so they are as good as the sighting and no better.

import type { Practical as PublicPractical } from '@/api/prep';
import { readNumber } from './read';

export type RefractionLab = NonNullable<NonNullable<PublicPractical['lab']>['refraction']>;

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export function refractionAngle(n: number, incidence: number): number {
  return deg(Math.asin(Math.sin(rad(incidence)) / n));
}

export function lateralDisplacement(n: number, thickness: number, incidence: number): number {
  const r = Math.asin(Math.sin(rad(incidence)) / n);
  return (thickness * Math.sin(rad(incidence) - r)) / Math.cos(r);
}

// The drawing board, in centimetres, seen from above: x to the right, y
// down the page. The block lies across it; the ray enters at O on its near
// (upper) face and leaves by the far (lower) one.
export const block = { left: 6, right: 22, top: 6 };
export const O = { x: 8.5, y: block.top };
// Pins P₁ and P₂ on the incident ray, this far from O.
export const pinsFromO = { p1: 6, p2: 2 };
// Pins P₃ and P₄ move along lines this far beyond the far face.
export const beyond = { p3: 1.5, p4: 5 };
// The eye is this far beyond the far face, well back from the board.
export const eyeBeyond = 25;
export const farFace = (lab: RefractionLab): number => block.top + lab.thickness_cm;
export const board = (lab: RefractionLab) => ({ w: 30, h: farFace(lab) + beyond.p4 + 1.6 });
// Each pin moves in steps of a fifth of a millimetre.
export const stepCm = 0.02;
export const track = { min: block.left, max: 29.5 };
export const stepsAlong = Math.round((track.max - track.min) / stepCm);
export const xAt = (step: number): number => track.min + Math.min(stepsAlong, Math.max(0, step)) * stepCm;

export interface Point { x: number; y: number }

// Where P₁ and P₂ stand for an angle of incidence.
export function incidentPins(incidence: number): { p1: Point; p2: Point } {
  const at = (s: number) => ({ x: O.x - s * Math.sin(rad(incidence)), y: O.y - s * Math.cos(rad(incidence)) });
  return { p1: at(pinsFromO.p1), p2: at(pinsFromO.p2) };
}

// Where the ray really leaves the block.
export function exitPoint(lab: RefractionLab, incidence: number): Point {
  return { x: O.x + lab.thickness_cm * Math.tan(rad(refractionAngle(lab.refractive_index, incidence))), y: farFace(lab) };
}

// What the learner has set: where the two far pins are along their lines,
// in steps.
export interface Sighting { p3: number; p4: number }

export function places(lab: RefractionLab, s: Sighting): { p3: Point; p4: Point } {
  const far = farFace(lab);
  return { p3: { x: xAt(s.p3), y: far + beyond.p3 }, p4: { x: xAt(s.p4), y: far + beyond.p4 } };
}

// What the eye sees. The learner's eye is kept where the image of P₂
// hides the image of P₁: on the emergent ray, well back from the board.
// From there each far pin is seen so many degrees to the right (or, when
// negative, to the left) of the two images; a pin on the emergent ray is
// at 0 and hides them.
export interface View { p3: number; p4: number }

export function view(lab: RefractionLab, incidence: number, s: Sighting): View {
  const exit = exitPoint(lab, incidence);
  const eye = { x: exit.x + eyeBeyond * Math.tan(rad(incidence)), y: exit.y + eyeBeyond };
  const at = places(lab, s);
  // A pin further to the right on the board is further to the right for an eye looking up the board.
  const right = (pin: Point) => incidence - deg(Math.atan2(eye.x - pin.x, eye.y - pin.y));
  return { p3: right(at.p3), p4: right(at.p4) };
}

// With the block lifted away: the emergent ray is the line through P₄ and
// P₃, produced back to the far face at E; OE is the refracted ray. The
// angle of refraction is the angle between OE and the normal at O, and the
// lateral displacement is the perpendicular distance from the emergent ray
// (taken midway between the pins) to the incident ray produced.
export interface Drawn { E: Point; refraction: number; displacement: number }

export function drawn(lab: RefractionLab, incidence: number, s: Sighting): Drawn {
  const { p3, p4 } = places(lab, s);
  const far = farFace(lab);
  const E = { x: p3.x + ((p3.x - p4.x) * (far - p3.y)) / (p3.y - p4.y), y: far };
  const mid = { x: (p3.x + p4.x) / 2, y: (p3.y + p4.y) / 2 };
  const i = rad(incidence);
  return {
    E,
    refraction: deg(Math.atan2(E.x - O.x, lab.thickness_cm)),
    displacement: Math.abs((mid.x - O.x) * Math.cos(i) - (mid.y - O.y) * Math.sin(i)),
  };
}

// Where a careful learner ends up: both far pins on the true emergent ray,
// to the nearest step.
export function trueSighting(lab: RefractionLab, incidence: number): Sighting {
  const exit = exitPoint(lab, incidence);
  const on = (below: number) => Math.round((exit.x + below * Math.tan(rad(incidence)) - track.min) / stepCm);
  return { p3: on(beyond.p3), p4: on(beyond.p4) };
}

// One angle of incidence the table asks for, and the row it is recorded in.
export interface Angle { row: number; shown: string; degrees: number }

export function anglesOf(p: PublicPractical, lab: RefractionLab): Angle[] {
  const out: Angle[] = [];
  (p.table?.rows ?? []).forEach((row, i) => {
    const shown = row?.[lab.incidence_column] ?? '';
    const v = readNumber(shown);
    if (v !== null && v > 0 && v < 90) out.push({ row: i, shown, degrees: v });
  });
  return out;
}
