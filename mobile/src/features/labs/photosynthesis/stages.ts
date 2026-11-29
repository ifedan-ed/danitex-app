// Copied from web/src/photosynthesis (same file name); keep the two in step.
// The two stages of photosynthesis as counts of molecules
// (docs/photosynthesis.md, "The light-dependent stage" and "The Calvin
// cycle"). No React: the animations step these, and the tests check that
// the books balance.
//
// The light-dependent stage, one flash at a time: the light absorbed by
// chlorophyll splits two molecules of water (photolysis),
//     2H₂O → 4H⁺ + 4e⁻ + O₂,
// the oxygen leaves the leaf, the four electrons and hydrogen ions reduce
// two NADP to two NADPH, and the hydrogen ions' flow back out of the
// thylakoid through ATP synthase makes three ATP from ADP and phosphate.
// (Three ATP for two NADPH is the ratio the Calvin cycle uses.)
//
// The Calvin cycle, one CO₂ at a time: CO₂ joins ribulose bisphosphate
// (RuBP, five carbons) to give two glycerate 3-phosphate (GP, three
// carbons each), which 2 ATP and 2 NADPH turn into two triose phosphate;
// one more ATP is spent regenerating RuBP. So each CO₂ fixed costs 3 ATP
// and 2 NADPH, and six turns (six CO₂) make one glucose: 18 ATP and 12
// NADPH, exactly what six flashes made from twelve waters.

// One flash of the light-dependent stage.
export const perFlash = { water: 2, o2: 1, nadph: 2, atp: 3 } as const;
// One CO₂ through the Calvin cycle.
export const perCO2 = { atp: 3, nadph: 2 } as const;
// One glucose, C₆H₁₂O₆: six carbons, so six CO₂ fixed.
export const co2PerGlucose = 6;
export const flashesPerGlucose = (co2PerGlucose * perCO2.nadph) / perFlash.nadph;

export interface LightStage {
  flashes: number;
  water: number;
  o2: number;
  nadph: number;
  atp: number;
}
export const darkThylakoid: LightStage = { flashes: 0, water: 0, o2: 0, nadph: 0, atp: 0 };

// One flash of light absorbed: water split, oxygen out, NADPH and ATP made.
export function flash(s: LightStage): LightStage {
  return {
    flashes: s.flashes + 1, water: s.water + perFlash.water, o2: s.o2 + perFlash.o2,
    nadph: s.nadph + perFlash.nadph, atp: s.atp + perFlash.atp,
  };
}

// How far towards one glucose's worth of ATP and NADPH, 0 to 1.
export const towardsGlucose = (s: LightStage): number =>
  Math.min(1, s.nadph / (co2PerGlucose * perCO2.nadph), s.atp / (co2PerGlucose * perCO2.atp));

// The phases of one flash, in order, as the animation shows them and the
// learner steps through them.
export const flashPhases = [
  { id: 'absorb', name: 'Light absorbed', says: 'A photon of light is absorbed by chlorophyll in the thylakoid membrane. Its energy raises an electron to a high energy level, and the electron leaves the chlorophyll.' },
  { id: 'split', name: 'Water split', says: 'The chlorophyll takes back electrons from water. Light energy splits water: 2H₂O → 4H⁺ + 4e⁻ + O₂. This is photolysis. The oxygen is a by-product: it diffuses out of the leaf through the stomata.' },
  { id: 'carry', name: 'Electrons passed on', says: 'The excited electrons pass along a chain of carriers in the membrane, losing energy as they go. That energy pumps more hydrogen ions into the thylakoid space.' },
  { id: 'nadph', name: 'NADP reduced', says: 'At the end of the chain the electrons, with hydrogen ions, reduce NADP to NADPH (reduced NADP; some books write NADPH₂). NADPH carries hydrogen to the Calvin cycle.' },
  { id: 'atp', name: 'ATP made', says: 'Hydrogen ions crowded inside the thylakoid flow back out to the stroma through ATP synthase, which uses their flow to join ADP and phosphate into ATP. Light energy is now chemical energy.' },
] as const;
export type FlashPhase = (typeof flashPhases)[number]['id'];

export interface Calvin {
  // What the light stage has supplied and is not yet used.
  atp: number;
  nadph: number;
  // CO₂ fixed so far, and the glucose made from it.
  fixed: number;
  glucose: number;
  // Whether the light stage is running, keeping ATP and NADPH topped up.
  light: boolean;
  // Whether there is carbon(IV) oxide in the air around the leaf.
  co2: boolean;
}

// The Calvin cycle with one glucose's worth of ATP and NADPH from the light stage.
export const freshStroma: Calvin = { atp: co2PerGlucose * perCO2.atp, nadph: co2PerGlucose * perCO2.nadph, fixed: 0, glucose: 0, light: true, co2: true };

export type FixResult = { ok: true; calvin: Calvin } | { ok: false; why: 'no-co2' | 'no-atp' };

// One turn of the cycle: one CO₂ fixed, 3 ATP and 2 NADPH spent. With the
// light on, the light stage replaces them as fast as they are used; in the
// dark they run out and the cycle stops (the "light-independent" stage
// still depends on the light stage's products).
export function fix(c: Calvin): FixResult {
  if (!c.co2) return { ok: false, why: 'no-co2' };
  if (c.atp < perCO2.atp || c.nadph < perCO2.nadph) return { ok: false, why: 'no-atp' };
  const fixed = c.fixed + 1;
  const used = { atp: c.atp - perCO2.atp, nadph: c.nadph - perCO2.nadph };
  const topped = c.light ? { atp: c.atp, nadph: c.nadph } : used;
  return { ok: true, calvin: { ...c, ...topped, fixed, glucose: Math.floor(fixed / co2PerGlucose) } };
}

// The carbon atoms at each step of one turn, for the drawing and to show
// that none is lost: CO₂ (1) + RuBP (5) → 2 GP (3 + 3).
export const carbons = { co2: 1, rubp: 5, gp: 3, triose: 3, glucose: 6 } as const;

// Every 6 turns: 12 triose phosphate made; 10 rebuild the 6 RuBP (30
// carbons) and 2 (6 carbons) leave to become one glucose.
export function sixTurns() {
  const triose = 2 * co2PerGlucose;
  const rebuild = (co2PerGlucose * carbons.rubp) / carbons.triose;
  return { triose, rebuild, out: triose - rebuild };
}

// Counting the atoms of a formula ("C6H12O6", "6CO2" or with subscripts
// "C₆H₁₂O₆"), so the equations the learner reads can be checked to balance.
const sub = '₀₁₂₃₄₅₆₇₈₉';
const plain = (f: string) => f.replace(/[₀-₉]/g, (d) => String(sub.indexOf(d)));
export function atoms(term: string): Record<string, number> {
  const t = plain(term.trim());
  const m = /^(\d*)(.*)$/.exec(t)!;
  const times = m[1] ? Number(m[1]) : 1;
  const out: Record<string, number> = {};
  for (const [, el, n] of m[2]!.matchAll(/([A-Z][a-z]?)(\d*)/g)) out[el!] = (out[el!] ?? 0) + times * (n ? Number(n) : 1);
  return out;
}
// The atoms on one side of an equation: "6CO₂ + 6H₂O".
export function side(s: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const term of s.split('+')) for (const [el, n] of Object.entries(atoms(term))) out[el] = (out[el] ?? 0) + n;
  return out;
}
export function balanced(equation: string): boolean {
  const [left, right] = equation.split('→');
  if (!left || !right) return false;
  const a = side(left);
  const b = side(right);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => a[k] === b[k]);
}

// The equations the lab writes out.
export const equations = {
  overall: '6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂',
  // With all the water that is split shown: the six waters made again are
  // why the short form has six and not twelve on the left.
  full: '6CO₂ + 12H₂O → C₆H₁₂O₆ + 6O₂ + 6H₂O',
  // Electrons (e⁻) carry no atoms, so this balances as written.
  photolysis: '2H₂O → 4H⁺ + 4e⁻ + O₂',
  respiration: 'C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O',
} as const;
