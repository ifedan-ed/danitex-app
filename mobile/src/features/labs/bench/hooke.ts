// Copied from web/src/labs/hooke.ts; keep the two in step. Only the imports differ.
// Hooke's law's rules, apart from React (docs/labs-and-atlas.md): a spiral
// spring with a pointer, a half-metre rule beside it, slotted masses on a
// hanger. The arithmetic is the server's too (qbank.HookeExtension); the
// same numbers are in both tests. Nothing here is random. A reading is out
// because the eye was not level with the pointer, because the spring was
// still bobbing, or because the spring had already been stretched past its
// elastic limit: each is something the learner did.

import type { Practical as PublicPractical } from '@/api/prep';
import { readNumber } from './read';

export type HookeLab = NonNullable<NonNullable<PublicPractical['lab']>['hooke']>;

// The rule beside the spring is a half-metre rule.
export const ruleCm = 50;

// extension is how far the spring is stretched, in cm, with loadG grams
// on it when the most it has ever carried is mostG grams. Beyond the
// elastic limit the spring yields, and that part does not come back.
export function extension(lab: HookeLab, loadG: number, mostG: number): number {
  const load = (loadG / 1000) * lab.g;
  const most = (Math.max(loadG, mostG) / 1000) * lab.g;
  const past = Math.max(0, most - lab.limit_n);
  return (load / lab.spring_constant) * 100 + lab.yield_cm_per_n2 * past * past;
}

// Where the pointer rests on the rule, in cm.
export const pointerAt = (lab: HookeLab, loadG: number, mostG: number): number => lab.zero_cm + extension(lab, loadG, mostG);

// One mass the table asks for and the row its reading goes in. `after` is
// the last row's empty hanger: the reading once everything has been taken
// off again.
export interface Load { row: number; grams: number; after: boolean }

export function loadsOf(p: PublicPractical, lab: HookeLab): Load[] {
  const out: Load[] = [];
  let most = 0;
  (p.table?.rows ?? []).forEach((row, i) => {
    const v = readNumber(row?.[lab.mass_column] ?? '');
    if (v === null || v < 0) return;
    out.push({ row: i, grams: v, after: v === 0 && most > 0 });
    most = Math.max(most, v);
  });
  return out;
}

// The hanger takes one mass more than the table asks for: a spring can be
// overloaded on this bench, as on a real one.
export const capacity = (lab: HookeLab, loads: readonly Load[]): number => Math.max(0, ...loads.map((l) => l.grams)) + lab.step_g;

// The row a reading with `grams` on the hanger belongs in. An empty hanger
// is the first row until the spring has carried the table's heaviest load,
// and the last row (what is left after unloading) from then on.
export function rowFor(loads: readonly Load[], grams: number, mostG: number): Load | undefined {
  const heaviest = Math.max(0, ...loads.map((l) => l.grams));
  const after = loads.find((l) => l.after);
  if (grams === 0 && after && mostG >= heaviest) return after;
  return loads.find((l) => l.grams === grams && !l.after);
}

// Parallax. The pointer stands a little in front of the scale, and the eye
// is some way back from it. With the eye above or below the pointer, the
// pointer is seen against the wrong mark; its image in the mirror strip is
// seen displaced the other way, so the two coincide only with the eye
// level. Heights are readings on the rule, which increase downwards.
export const pointerGapCm = 1.5;
export const eyeDistanceCm = 30;

export function seen(pointer: number, eye: number): { pointer: number; image: number } {
  return {
    pointer: pointer + ((pointer - eye) * pointerGapCm) / (eyeDistanceCm - pointerGapCm),
    image: pointer - ((pointer - eye) * pointerGapCm) / (eyeDistanceCm + pointerGapCm),
  };
}

// A spring that has just been loaded or unloaded bobs before it comes to
// rest: how far the pointer is from where it will settle, in cm, `elapsed`
// seconds after its rest position moved by `change` cm.
export const settleSeconds = 2.4;

export function bob(change: number, elapsed: number): number {
  if (elapsed >= settleSeconds || elapsed < 0) return 0;
  return -change * 0.6 * Math.exp(-elapsed / 0.6) * Math.cos((2 * Math.PI * elapsed) / 0.55);
}

// The eye moves in steps of a millimetre along the rule.
export const eyeStepCm = 0.1;
