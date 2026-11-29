// Copied from web/src/labs (same file name); keep the two in step.
// The electrolysis bench's rules, apart from React (docs/labs-and-atlas.md):
// a battery, a key, a rheostat and an ammeter in series with a cell, and
// the learner's own stopwatch. For acidified water the cell is a Hofmann
// voltameter and the gases are read off its tubes; for copper(II)
// tetraoxosulphate(VI) the copper plates are taken out, rinsed, dried and
// weighed. What is set free follows the charge that has really passed,
// Faraday's first law, the server's sums too (qbank.HydrogenCm3,
// CopperDeposited); the same numbers are in both tests. Nothing is random:
// a reading is out because the current was off its mark, the key was
// opened late, or a plate was weighed wet.

import type { Practical as PublicPractical } from '@/api/prep';

export type ElectrolysisLab = NonNullable<NonNullable<PublicPractical['lab']>['electrolysis']>;

export const faraday = 96500;
export const copperMolar = 63.5;
// What the cell pushes back against the battery, in volts (qbank.electrolysisBackEMF).
export const backEmf: Record<ElectrolysisLab['cell'], number> = { water: 1.7, copper_sulphate: 0 };

// The rheostat's slider, as on the Ohm's law bench: 0 is all of its
// resistance in the circuit, sliderSteps none.
export const sliderSteps = 1000;
export const rheostatAt = (lab: ElectrolysisLab, step: number): number =>
  lab.rheostat_max * (1 - Math.min(sliderSteps, Math.max(0, step)) / sliderSteps);
export const current = (lab: ElectrolysisLab, rheostat: number): number =>
  Math.max(0, lab.emf - backEmf[lab.cell]) / (lab.resistance + rheostat);

export const hydrogenCm3 = (amps: number, seconds: number, molarVolumeDm3: number): number =>
  ((amps * seconds) / (2 * faraday)) * molarVolumeDm3 * 1000;
export const copperDeposited = (amps: number, seconds: number): number => ((amps * seconds) / (2 * faraday)) * copperMolar;

// The copper(II) ions in the beaker, in moles: what carbon electrodes use up
// as the blue fades. Only the picture uses it.
export const copperIonsMol = 0.02;

// Where the plates are and how wet: in the cell, or out, wet with the
// solution, rinsed but wet with water, or dry; and which is on the pan.
export type Plates = 'cell' | 'out';
export type Wet = 'solution' | 'water' | 'dry' | 'crust';
export type Pan = 'cathode' | 'anode' | null;

export interface Bench {
  wall: number;
  // Seconds on the bench's own clock: faster than the wall's at 10× and 60×.
  time: number;
  speed: number;
  closed: boolean;
  step: number;
  // Charge, in coulombs: through each of the Hofmann tubes since it was
  // last full; through the copper plates altogether; through the carbon rods.
  cathodeQ: number;
  anodeQ: number;
  copperQ: number;
  carbonQ: number;
  electrodes: 'copper' | 'carbon';
  plates: Plates;
  wet: Wet;
  pan: Pan;
  started: number | null;
  held: number;
  // What the last splint did, in words.
  splint: string;
}

// The copper plates start on the tile, cleaned and dried, to be weighed
// before they go in.
export function newBench(lab: ElectrolysisLab, wall: number): Bench {
  return { wall, time: 0, speed: 1, closed: false, step: 0, cathodeQ: 0, anodeQ: 0, copperQ: 0, carbonQ: 0, electrodes: 'copper',
    plates: lab.cell === 'water' ? 'cell' : 'out', wet: 'dry', pan: null, started: null, held: 0, splint: '' };
}

// The current flowing now: none with the key open or the plates out.
export function flowing(lab: ElectrolysisLab, b: Bench): number {
  if (!b.closed || (lab.cell === 'copper_sulphate' && b.electrodes === 'copper' && b.plates === 'out')) return 0;
  return current(lab, rheostatAt(lab, b.step));
}

// advance brings the bench up to the wall clock: the charge goes on
// passing for as long as the key is closed.
export function advance(lab: ElectrolysisLab, b: Bench, wall: number): Bench {
  const dt = (Math.max(0, wall - b.wall) / 1000) * b.speed;
  const q = flowing(lab, b) * dt;
  if (q === 0) return { ...b, wall, time: b.time + dt };
  if (lab.cell === 'water') return { ...b, wall, time: b.time + dt, cathodeQ: b.cathodeQ + q, anodeQ: b.anodeQ + q };
  return b.electrodes === 'copper' ? { ...b, wall, time: b.time + dt, copperQ: b.copperQ + q } : { ...b, wall, time: b.time + dt, carbonQ: b.carbonQ + q };
}

export const stopwatch = (b: Bench): number => b.held + (b.started === null ? 0 : b.time - b.started);
export const startWatch = (b: Bench): Bench => (b.started === null ? { ...b, started: b.time } : b);
export const stopWatch = (b: Bench): Bench => (b.started === null ? b : { ...b, held: stopwatch(b), started: null });
export const resetWatch = (b: Bench): Bench => ({ ...b, held: 0, started: null });
export const setKey = (b: Bench, closed: boolean): Bench => ({ ...b, closed });

// ---------------------------------------------------------------- the Hofmann voltameter

// The gas in each tube, in cm³: what the charge through it has set free,
// until the tube is full and the rest escapes past the electrode.
export function tubes(lab: ElectrolysisLab, b: Bench): { cathode: number; anode: number } {
  const vm = lab.molar_volume_dm3 ?? 24;
  const cap = lab.tube_cm3 ?? 50;
  return { cathode: Math.min(cap, hydrogenCm3(b.cathodeQ, 1, vm)), anode: Math.min(cap, hydrogenCm3(b.anodeQ, 1, vm) / 2) };
}

// Opening both taps lets the gas out; the solution rises from the
// reservoir until the tubes are full again.
export const letOut = (b: Bench): Bench => ({ ...b, cathodeQ: 0, anodeQ: 0, splint: '' });

// A splint held at a tap as it is opened: the gas in that tube is let out.
export function splint(lab: ElectrolysisLab, b: Bench, at: 'cathode' | 'anode', kind: 'lighted' | 'glowing'): Bench {
  const gas = tubes(lab, b)[at];
  const emptied = at === 'cathode' ? { ...b, cathodeQ: 0 } : { ...b, anodeQ: 0 };
  if (gas < 2) return { ...b, splint: `There is too little gas at the ${at} to test. Let more collect first.` };
  const said = at === 'cathode'
    ? (kind === 'lighted' ? 'The gas from the cathode burns with a squeaky pop.' : 'The glowing splint does not relight at the cathode’s tap.')
    : (kind === 'lighted' ? 'The lighted splint burns more brightly in the gas from the anode.' : 'The glowing splint relights in the gas from the anode.');
  return { ...emptied, splint: said };
}

// ---------------------------------------------------------------- the copper plates

// What the balance shows for a plate, to 0.01 g: its own mass and the
// copper carried to or from it, and whatever is clinging to it.
export function plateMass(lab: ElectrolysisLab, b: Bench, which: 'cathode' | 'anode'): number {
  const moved = copperDeposited(b.copperQ, 1);
  const own = which === 'cathode' ? (lab.cathode_g ?? 0) + moved : (lab.anode_g ?? 0) - moved;
  const film = lab.film_g ?? 0;
  // Dried straight from the solution, the salt dries on as a crust.
  const extra = b.wet === 'solution' || b.wet === 'water' ? film : b.wet === 'crust' ? 0.01 : 0;
  return Math.round((own + extra) * 100) / 100;
}

export const balanceReads = (lab: ElectrolysisLab, b: Bench): number => (b.pan && b.plates === 'out' ? plateMass(lab, b, b.pan) : 0);
export const grams = (g: number): string => g.toFixed(2);

// The plates come out of the cell only with the key open: wet with the
// solution. Rinsing leaves them wet with water; drying in propanone and
// warm air leaves them dry (and with a crust of the salt, if they were
// never rinsed).
export function takeOut(b: Bench): Bench {
  if (b.closed || b.plates === 'out' || b.electrodes !== 'copper') return b;
  return { ...b, plates: 'out', wet: 'solution' };
}
export const rinse = (b: Bench): Bench => (b.plates === 'out' ? { ...b, wet: 'water' } : b);
export const dry = (b: Bench): Bench => (b.plates === 'out' ? { ...b, wet: b.wet === 'solution' ? 'crust' : b.wet === 'water' ? 'dry' : b.wet } : b);
export const weigh = (b: Bench, which: Pan): Bench => (b.plates === 'out' ? { ...b, pan: which } : b);
// Into the cell; a crust dissolves off again.
export const putIn = (b: Bench): Bench => (b.plates === 'out' && b.electrodes === 'copper' ? { ...b, plates: 'cell', pan: null } : b);

// The carbon rods go in where the copper plates were, so the plates must
// be out on the tile first, and the key open.
export const canSwap = (b: Bench, kind: 'copper' | 'carbon'): boolean => !b.closed && b.electrodes !== kind && b.plates === 'out';
// Named fit, not use (the website's useElectrodes): a use- name reads as a React hook to the linter and to a reader.
export const fitElectrodes = (b: Bench, kind: 'copper' | 'carbon'): Bench => (canSwap(b, kind) ? { ...b, electrodes: kind, pan: null } : b);

// How blue the solution is, 1 at the start: copper plates put back what
// they take, carbon rods only take.
export const blueness = (b: Bench): number => Math.max(0, 1 - b.carbonQ / (2 * faraday) / copperIonsMol);

// What is seen in the cell, in words.
export function seen(lab: ElectrolysisLab, b: Bench): string {
  const on = flowing(lab, b) > 0;
  if (lab.cell === 'water') {
    return on ? 'Bubbles rise from both electrodes, faster at the cathode, and the gas collects at the top of each tube.'
      : 'No current is flowing: no bubbles.';
  }
  if (b.electrodes === 'carbon') {
    const fading = blueness(b) < 0.9 ? ' The blue of the solution has faded.' : '';
    return (on ? 'Bubbles of gas rise from the carbon anode; a pink-brown coat grows on the carbon cathode.' : `No current is flowing.${b.carbonQ > 0 ? ' The carbon cathode is coated pink-brown.' : ''}`) + fading;
  }
  if (b.plates === 'out') return 'The copper plates are out of the cell, on the tile.';
  return on ? 'No bubbles. Pink-brown copper builds up on the cathode; the blue colour of the solution does not change.' : 'No current is flowing.';
}
