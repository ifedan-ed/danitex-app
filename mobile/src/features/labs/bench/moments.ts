// Copied from web/src/labs/moments.ts; keep the two in step. Only the imports differ.
// The principle of moments' rules, apart from React
// (docs/labs-and-atlas.md): a metre rule on a knife edge, alone, with a
// known mass hung from it, and with an unknown object. Where the rule
// balances is the server's sum too (qbank.MomentsBalance); the same
// numbers are in both tests. Nothing here is random: a reading is out
// because the knife edge was not where the rule balances, or because its
// place was misread on the rule.

import type { Practical as PublicPractical } from '@/api/prep';

export type MomentsLab = NonNullable<NonNullable<PublicPractical['lab']>['moments']>;
type Row = NonNullable<MomentsLab['rows']>[number];

// One arrangement the table asks for: what hangs from the rule (grams, 0
// for the rule alone), the mark it hangs from, and the row its balance
// point is recorded in.
export interface Hung { row: number; kind: Row['load']; grams: number; at: number; name: string }

const cm = (v: number) => (Number.isInteger(v) ? v.toFixed(1) : String(v));

export function hungOf(lab: MomentsLab): Hung[] {
  return (lab.rows ?? []).map((r, row) => {
    const at = r.at_cm ?? 0;
    if (r.load === 'mass') return { row, kind: r.load, grams: lab.mass_g, at, name: `${lab.mass_g} g at ${cm(at)} cm` };
    if (r.load === 'unknown') return { row, kind: r.load, grams: lab.unknown_g ?? 0, at, name: `X at ${cm(at)} cm` };
    return { row, kind: r.load, grams: 0, at: 0, name: 'Rule alone' };
  });
}

// The mark at which the rule balances with this load on it: the moments of
// the load and of the rule's own weight (at its centre of gravity) about
// the knife edge are equal.
export function balance(lab: MomentsLab, hung: Hung): number {
  return (hung.grams * hung.at + lab.rule_g * lab.centre_cm) / (hung.grams + lab.rule_g);
}

// The knife edge slides in steps of half a millimetre between these marks.
export const stepCm = 0.05;
export const reach = { min: 20, max: 80 };
export const steps = Math.round((reach.max - reach.min) / stepCm);
export const pivotAt = (step: number): number => reach.min + Math.min(steps, Math.max(0, step)) * stepCm;
export const stepAt = (pivot: number): number => Math.round((pivot - reach.min) / stepCm);

// A rule on a knife edge stays level only when the edge is under the
// point of balance, give or take the friction at the edge; anywhere else
// it tips, and the further off, the faster and further, until its end
// rests on the bench.
export const holds = 0.03;
export const mostTilt = 6;

// How far the rule is tipped, in degrees: positive with its right-hand
// (100 cm) end down, which is what happens when the knife edge is to the
// left of the point of balance.
export function tilt(lab: MomentsLab, hung: Hung, pivot: number): number {
  const off = balance(lab, hung) - pivot;
  if (Math.abs(off) <= holds + 1e-9) return 0;
  return Math.sign(off) * Math.min(mostTilt, 40 * Math.abs(off));
}
