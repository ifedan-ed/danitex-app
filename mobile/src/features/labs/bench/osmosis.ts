// Copied from web/src/labs/osmosis.ts; keep the two in step.
// The osmosis bench's rules, apart from React (docs/labs-and-atlas.md):
// potato strips, beakers of sugar solution, a balance reading to 0.01 g.
// The masses are the lab's own (written down, so a class's real results
// can be put in) and the arithmetic is the server's too
// (qbank.OsmosisMass); the same numbers are in both tests. Nothing is
// random: a mass is out only if the learner weighs a strip before its
// time is up, or without blotting it.

import type { Practical as PublicPractical } from '@/api/prep';

export type OsmosisLab = NonNullable<NonNullable<PublicPractical['lab']>['osmosis']>;
export type StripFacts = NonNullable<OsmosisLab['strips']>[number];

// Where a strip is, how long it has been in its solution, and whether it
// is dry on the outside.
export interface Strip { place: 'tile' | 'balance' | 'beaker'; soaked: number; blotted: boolean }

export const newStrips = (lab: OsmosisLab): Strip[] => (lab.strips ?? []).map(() => ({ place: 'tile', soaked: 0, blotted: true }));

// What the balance shows for a strip, in grams to 0.01 g: the change comes
// on evenly until the time is up and then stops, and a strip not blotted
// carries the solution on its surface.
export function mass(lab: OsmosisLab, facts: StripFacts, s: Strip): number {
  const part = Math.min(1, s.soaked / lab.minutes);
  const m = facts.initial_g + (facts.final_g - facts.initial_g) * part + (s.soaked > 0 && !s.blotted ? lab.surface_g : 0);
  return Math.round(m * 100) / 100;
}

const change = (strips: readonly Strip[], i: number, to: Partial<Strip>): Strip[] => strips.map((s, j) => (j === i ? { ...s, ...to } : s));

// Onto the pan: the balance holds one strip, so any other goes back to the tile.
export function weigh(strips: readonly Strip[], i: number): Strip[] {
  return strips.map((s, j) => (j === i ? { ...s, place: 'balance' } : s.place === 'balance' ? { ...s, place: 'tile' } : s));
}
export const immerse = (strips: readonly Strip[], i: number): Strip[] => change(strips, i, { place: 'beaker' });
// Out of the beaker a strip is wet with solution until it is blotted.
export function takeOut(strips: readonly Strip[], i: number): Strip[] {
  const s = strips[i];
  return s && s.place === 'beaker' ? change(strips, i, { place: 'tile', blotted: s.soaked === 0 }) : [...strips];
}
export const blot = (strips: readonly Strip[], i: number): Strip[] => (strips[i]?.place === 'beaker' ? [...strips] : change(strips, i, { blotted: true }));
// Time passes for every strip that is in its solution.
export const wait = (strips: readonly Strip[], minutes: number): Strip[] =>
  strips.map((s) => (s.place === 'beaker' ? { ...s, soaked: s.soaked + minutes } : s));

// What the balance reads: the strip on its pan, or nothing.
export function balance(lab: OsmosisLab, strips: readonly Strip[]): number {
  const i = strips.findIndex((s) => s.place === 'balance');
  const facts = lab.strips?.[i];
  const s = strips[i];
  return facts && s ? mass(lab, facts, s) : 0;
}

// How a soaked strip has changed, as a fraction of its mass: more than 0
// is firmer and a little longer, less is limp and shorter.
export function swell(lab: OsmosisLab, facts: StripFacts, s: Strip): number {
  return ((facts.final_g - facts.initial_g) / facts.initial_g) * Math.min(1, s.soaked / lab.minutes);
}

export const grams = (g: number): string => g.toFixed(2);
