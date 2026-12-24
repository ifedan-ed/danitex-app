// Copied from web/src/labs/prism.ts; keep the two in step. Only the imports differ.
// The prism and the semicircular block, apart from React
// (docs/labs-and-atlas.md): the glass block bench's drawing board
// (refraction.ts) with two other shapes of glass on it. Snell's law is the
// glass block's own (refractionAngle); the prism's emergence and deviation
// and the block's critical angle are the server's too (qbank.PrismEmergence,
// MinimumDeviation, CriticalAngle, AirAngle), and the same numbers are in
// both tests. Nothing here is random. A prism's angles are measured from
// lines through the learner's own pins, so they are as good as the sighting;
// the block's ray is traced through both faces as the ray box sends it, so
// a ray box not aimed at O bends the ray at the curved face too.

import type { Practical as PublicPractical } from '@/api/prep';
import { readNumber } from './read';
import { refractionAngle } from './refraction';

export type PrismLab = NonNullable<NonNullable<PublicPractical['lab']>['prism']>;
export type TriangleLab = NonNullable<PrismLab['triangle']>;
export type BlockLab = NonNullable<PrismLab['semicircle']>;

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export interface Point { x: number; y: number }
const add = (p: Point, d: Point, k = 1): Point => ({ x: p.x + k * d.x, y: p.y + k * d.y });
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const unit = (angleDeg: number): Point => ({ x: Math.cos(rad(angleDeg)), y: Math.sin(rad(angleDeg)) });
// Where the lines p + s·d and q + t·e cross.
function cross(p: Point, d: Point, q: Point, e: Point): Point {
  const s = ((q.x - p.x) * e.y - (q.y - p.y) * e.x) / (d.x * e.y - d.y * e.x);
  return add(p, d, s);
}

// ---------------------------------------------------------------- the prism

// The refracting angle of the equilateral prism.
export const apexDeg = 60;

// The angle of emergence at face AC for incidence i at face AB: sin i =
// n sin r₁, r₁ + r₂ = A, sin e = n sin r₂. Null where the ray is totally
// reflected inside at AC (i too small).
export function emergence(n: number, incidence: number): number | null {
  const s = n * Math.sin(rad(apexDeg - refractionAngle(n, incidence)));
  return s >= 1 ? null : deg(Math.asin(s));
}

// D = i + e − A: the turn at the first face, (i − r₁), and at the second, (e − r₂).
export function deviation(n: number, incidence: number): number | null {
  const e = emergence(n, incidence);
  return e === null ? null : incidence + e - apexDeg;
}

// The least deviation, at the symmetrical path r₁ = r₂ = A/2.
export function minimumDeviation(n: number): number {
  return 2 * deg(Math.asin(n * Math.sin(rad(apexDeg / 2)))) - apexDeg;
}

// The board, in centimetres seen from above, x to the right and y down the
// page. The prism stands apex up on its outline ABC; the ray enters at O,
// the middle of AB, and leaves by AC. P₁ and P₂ stand on the incident ray
// this far back from O (6 cm apart, as the precautions ask); the far pins
// slide up and down two lines this far to the right of C, 6 cm apart too.
export const pinsFromO = { p1: 8, p2: 2 };
export const tracksBeyondC = { p3: 1.5, p4: 7.5 };
// The eye is held this far back along the emergent ray, off the board.
export const eyeBack = 40;
// Each far pin moves in steps of a fifth of a millimetre.
export const stepCm = 0.02;
const h3 = Math.sqrt(3) / 2;

export interface PrismShape { A: Point; B: Point; C: Point; O: Point }

export function prismShape(lab: TriangleLab): PrismShape {
  const L = lab.side_cm;
  const A = { x: L / 4 + pinsFromO.p1 + 1, y: 1.2 };
  const B = { x: A.x - L / 2, y: A.y + L * h3 };
  const C = { x: A.x + L / 2, y: B.y };
  return { A, B, C, O: { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 } };
}

// The incident ray's direction, i from the normal at O: the inward normal
// to AB points 30° below the horizontal, and the ray comes up to it from
// the lower left.
const incidentDir = (incidence: number) => unit(30 - incidence);

// Where P₁ and P₂ stand for an angle of incidence.
export function incidentPins(lab: TriangleLab, incidence: number): { p1: Point; p2: Point } {
  const { O } = prismShape(lab);
  const d = incidentDir(incidence);
  return { p1: add(O, d, -pinsFromO.p1), p2: add(O, d, -pinsFromO.p2) };
}

// The true path: E where the ray leaves AC, and the emergent ray's
// direction there (e from the outward normal, which points 30° above the
// horizontal).
export function truePath(n: number, lab: TriangleLab, incidence: number): { E: Point; out: Point; e: number } | null {
  const e = emergence(n, incidence);
  if (e === null) return null;
  const { A, C, O } = prismShape(lab);
  const E = cross(O, unit(30 - refractionAngle(n, incidence)), A, { x: C.x - A.x, y: C.y - A.y });
  return { E, out: unit(e - 30), e };
}

export function board(n: number, lab: TriangleLab, incidences: readonly number[]): { w: number; h: number } {
  const { C } = prismShape(lab);
  const x4 = C.x + tracksBeyondC.p4;
  // Tall enough for the steepest emergent ray asked for to reach P₄'s line
  // on the paper, and for P₁ at the largest angle (10.5 cm).
  const lowest = Math.max(0, ...incidences.map((i) => {
    const t = truePath(n, lab, i);
    return t ? t.E.y + ((x4 - t.E.x) * t.out.y) / t.out.x : 0;
  }));
  return { w: x4 + 1.5, h: Math.max(10.5, lowest + 1.2) };
}

// The far pins' lines, and where a pin at a step stands on its line: step 0
// is at the foot of the paper, and each step moves it a fifth of a
// millimetre up the page.
export function tracks(n: number, lab: TriangleLab, incidences: readonly number[]) {
  const { C } = prismShape(lab);
  const { h } = board(n, lab, incidences);
  const top = 0.4;
  const bottom = h - 0.4;
  const steps = Math.round((bottom - top) / stepCm);
  return { x3: C.x + tracksBeyondC.p3, x4: C.x + tracksBeyondC.p4, top, bottom, steps,
    yAt: (step: number) => bottom - Math.min(steps, Math.max(0, step)) * stepCm };
}

// What the learner has set: where the two far pins are along their lines, in steps.
export interface Sighting { p3: number; p4: number }

export function places(n: number, lab: TriangleLab, incidences: readonly number[], s: Sighting): { p3: Point; p4: Point } {
  const t = tracks(n, lab, incidences);
  return { p3: { x: t.x3, y: t.yAt(s.p3) }, p4: { x: t.x4, y: t.yAt(s.p4) } };
}

// The angle, in degrees, at which the eye sees `pin` to the right (or,
// negative, to the left) of where it looks, along `look`.
function seen(eye: Point, look: Point, pin: Point): number {
  const w = { x: pin.x - eye.x, y: pin.y - eye.y };
  const right = { x: -look.y, y: look.x };
  return deg(Math.atan2(dot(w, right), dot(w, look)));
}

// What the eye sees through face AC. It is kept where the image of P₂
// hides the image of P₁: on the emergent ray, well back. From there each
// far pin is seen so many degrees to the right of the two images (left
// when negative); a pin on the emergent ray is at 0 and hides them. A pin
// higher up the page is further to the right.
export function view(n: number, lab: TriangleLab, incidences: readonly number[], incidence: number, s: Sighting): Sighting {
  const t = truePath(n, lab, incidence);
  const at = places(n, lab, incidences, s);
  if (!t) return { p3: 0, p4: 0 };
  const eye = add(t.E, t.out, eyeBack);
  const look = { x: -t.out.x, y: -t.out.y };
  return { p3: seen(eye, look, at.p3), p4: seen(eye, look, at.p4) };
}

// In line, as the eye can tell it: within 0.025°, an arcminute and a half,
// wider than half the angle one step of P₄ turns through from 40 cm.
export const inLine = (a: number) => Math.abs(a) < 0.025;

// With the prism lifted away: the emergent ray is the line through P₄ and
// P₃, produced back to AC at E. The incident ray produced forward and the
// emergent ray produced back meet at X. e is the angle at E between the
// emergent ray and the normal to AC; D is the angle at X between the
// incident ray produced and the emergent ray. D = i + e − A for any line,
// so the two readings agree as the geometry demands.
export interface Drawn { E: Point; X: Point | null; e: number; D: number }

export function drawn(n: number, lab: TriangleLab, incidences: readonly number[], incidence: number, s: Sighting): Drawn {
  const { A, C, O } = prismShape(lab);
  const { p3, p4 } = places(n, lab, incidences, s);
  const d = { x: p4.x - p3.x, y: p4.y - p3.y };
  const E = cross(p3, d, A, { x: C.x - A.x, y: C.y - A.y });
  // At 30° on a fresh sheet both lines are horizontal. Parallel lines
  // have no unique X, so neither the drawing nor the second protractor
  // can be centred there. A single pin step is far above this tolerance.
  const incident = incidentDir(incidence);
  const parallel = Math.abs(incident.x * d.y - incident.y * d.x) < 1e-10;
  const X = parallel ? null : cross(O, incident, p3, d);
  const a = deg(Math.atan2(d.y, d.x));
  return { E, X, e: a + 30, D: a - 30 + incidence };
}

// Where a careful learner ends up: both far pins on the true emergent ray,
// to the nearest step.
export function trueSighting(n: number, lab: TriangleLab, incidences: readonly number[], incidence: number): Sighting {
  const t = truePath(n, lab, incidence);
  const tr = tracks(n, lab, incidences);
  if (!t) return { p3: 0, p4: 0 };
  const on = (x: number) => Math.round((tr.bottom - (t.E.y + ((x - t.E.x) * t.out.y) / t.out.x)) / stepCm);
  return { p3: on(tr.x3), p4: on(tr.x4) };
}

// ---------------------------------------------------------------- the semicircular block

export function criticalAngle(n: number): number {
  return deg(Math.asin(1 / n));
}

// The angle in the air of a ray meeting the flat face at θ inside the
// glass: sin e = n sin θ; null past the critical angle.
export function airAngle(n: number, inGlass: number): number | null {
  const s = n * Math.sin(rad(inGlass));
  return s > 1 ? null : deg(Math.asin(s));
}

// Snell's law as vectors: d travelling, `normal` the face's unit normal
// pointing against it, eta = n₁/n₂. Null past the critical angle.
function refract(d: Point, normal: Point, eta: number): Point | null {
  const c = -dot(d, normal);
  const k = 1 - eta * eta * (1 - c * c);
  if (k < 0) return null;
  const f = eta * c - Math.sqrt(k);
  return { x: eta * d.x + f * normal.x, y: eta * d.y + f * normal.y };
}

// Where p + t·d, from inside the circle of radius R about O, crosses it.
function outOfCircle(p: Point, d: Point, R: number): Point {
  const b = dot(p, d);
  const c = dot(p, p) - R * R;
  return add(p, d, -b + Math.sqrt(b * b - c));
}

// How much of the light gets out through the flat face and how much is
// reflected back inside, for unpolarised light (Fresnel's equations),
// with cos θ in the glass and cos e in the air. Past the critical angle
// all of it is reflected.
export function shares(n: number, cosGlass: number, cosAir: number | null): { out: number; back: number } {
  if (cosAir === null) return { out: 0, back: 1 };
  const rs = (n * cosGlass - cosAir) / (n * cosGlass + cosAir);
  const rp = (cosGlass - n * cosAir) / (cosGlass + n * cosAir);
  const back = (rs * rs + rp * rp) / 2;
  return { out: 1 - back, back };
}

// The block's ray, traced as the ray box sends it. Block coordinates: O at
// the origin, the flat face along y = 0, the curved face below (y down
// the page). The ray box is laid along the line from the θ mark on the
// curve to O and turned about that mark by `off` degrees: at 0 its ray
// runs along the radius, meets the curve square on and goes straight to
// O. Off it, the ray meets the curve at `off` to its normal and bends
// there, and reaches the flat face at P, away from O.
export interface Traced {
  Q: Point; // where the ray enters the curved face (the θ mark)
  P: Point; // where it meets the flat face
  inside: Point; // its direction in the glass
  air: Point | null; // the direction of the ray leaving the flat face, if any leaves
  Z: Point | null; // where that ray crosses the protractor's edge, radius R about O
  reading: number | null; // the angle in the air read there, from the normal ON
  back: Point; // the partial (or total) reflection's direction in the glass
  W: Point; // where it leaves by the curved face
  backOut: Point | null; // and its direction beyond
  light: { out: number; back: number };
}

export function trace(n: number, R: number, theta: number, off: number): Traced {
  const Q = { x: -R * Math.sin(rad(theta)), y: R * Math.cos(rad(theta)) };
  const a = rad(theta + off);
  const inside = refract({ x: Math.sin(a), y: -Math.cos(a) }, { x: Q.x / R, y: Q.y / R }, 1 / n) as Point;
  const P = { x: Q.x - (Q.y / inside.y) * inside.x, y: 0 };
  const face = { x: 0, y: 1 };
  const air = refract(inside, face, n);
  const Z = air ? outOfCircle(P, air, R) : null;
  const back = { x: inside.x, y: -inside.y };
  const W = outOfCircle(P, back, R);
  const backOut = refract(back, { x: -W.x / R, y: -W.y / R }, n);
  return {
    Q, P, inside, air, Z, reading: Z ? deg(Math.atan2(Z.x, -Z.y)) : null, back, W, backOut,
    light: shares(n, -inside.y, air ? -air.y : null),
  };
}

// The ray box turns about its mark in steps of 0.1°, from 4° one side of
// the radius to 4° the other; it stands 2.0° off before it is aimed.
export const aim = { steps: 80, zero: 40, start: 60, per: 0.1 };
export const offAt = (step: number) => (Math.min(aim.steps, Math.max(0, step)) - aim.zero) * aim.per;
// In the critical angle's row the learner turns it, in steps of 0.1°, from 30° to 50° in the glass.
export const turn = { steps: 200, from: 30, start: 50, per: 0.1 };
export const thetaAt = (step: number) => turn.from + Math.min(turn.steps, Math.max(0, step)) * turn.per;

// Where the ray meets the flat face, in words: at O only within 0.05 mm.
export function meets(t: Traced): 'at' | 'left' | 'right' {
  return Math.abs(t.P.x) < 0.005 ? 'at' : t.P.x < 0 ? 'left' : 'right';
}

// How the ray leaving the flat face looks: well out from it, close to it
// and fainter, grazing along it, or gone.
export function leaving(t: Traced): 'clear' | 'close' | 'graze' | 'none' {
  if (t.reading === null || !t.air) return 'none';
  const e = deg(Math.acos(-t.air.y));
  return e >= 85 ? 'graze' : e >= 60 ? 'close' : 'clear';
}

// ---------------------------------------------------------------- the rows

// One row of the table: a given angle (of incidence, or in the glass) and
// the row it is recorded in, or the block's critical angle row (degrees null).
export interface Row { row: number; shown: string; degrees: number | null }

export function rowsOf(p: PublicPractical, lab: PrismLab): Row[] {
  const col = lab.shape === 'triangle' ? lab.triangle?.incidence_column : lab.semicircle?.glass_column;
  const air = lab.semicircle?.air_column;
  const out: Row[] = [];
  (p.table?.rows ?? []).forEach((row, i) => {
    const shown = (row?.[col ?? 0] ?? '').trim();
    const v = readNumber(shown);
    if (v !== null && v > 0 && v < 90) out.push({ row: i, shown, degrees: v });
    else if (lab.shape === 'semicircle' && shown === '' && readNumber(row?.[air ?? 1] ?? '') === 90) out.push({ row: i, shown: 'C', degrees: null });
  });
  return out;
}
