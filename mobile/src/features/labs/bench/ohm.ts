// Copied from web/src/labs/ohm.ts; keep the two in step.
// The Ohm's law circuit's rules, apart from React (docs/labs-and-atlas.md):
// a battery, a key, a rheostat, an ammeter and a resistance wire in series,
// a voltmeter across the wire. The arithmetic is the server's too
// (qbank.OhmCurrent); the same numbers are in both tests. Nothing here is
// random: a reading is out only by how well the learner sets one needle
// and reads the other.

import type { Practical as PublicPractical } from '@/api/prep';
import { readNumber } from './read';

export type OhmLab = NonNullable<NonNullable<PublicPractical['lab']>['ohm']>;

// The rheostat's slider moves in this many steps from one end to the other.
export const sliderSteps = 1000;

// The resistance of the rheostat in circuit, in ohms, with its slider at
// `step` (0: all of it in, sliderSteps: none).
export function rheostatAt(lab: OhmLab, step: number): number {
  return lab.rheostat_max * (1 - Math.min(sliderSteps, Math.max(0, step)) / sliderSteps);
}

// current, in amperes, with `rheostat` ohms in circuit.
export function current(lab: OhmLab, rheostat: number): number {
  return lab.emf / (lab.internal_resistance + lab.resistance + rheostat);
}

// What the two meters read with the slider at `step`: nothing with the key
// open.
export function meters(lab: OhmLab, step: number, closed: boolean): { amps: number; volts: number } {
  if (!closed) return { amps: 0, volts: 0 };
  const amps = current(lab, rheostatAt(lab, step));
  return { amps, volts: amps * lab.resistance };
}

// One current the table asks for, and the row its p.d. is recorded in.
export interface Setting { row: number; shown: string; amps: number }

export function settingsOf(p: PublicPractical, lab: OhmLab): Setting[] {
  const out: Setting[] = [];
  (p.table?.rows ?? []).forEach((row, i) => {
    const shown = row?.[lab.current_column] ?? '';
    const v = readNumber(shown);
    if (v !== null && v > 0) out.push({ row: i, shown, amps: v });
  });
  return out;
}

// A meter's scale: an arc from -sweep to +sweep degrees either side of
// straight up, zero on the left.
export const sweep = 60;

// The angle of the needle, in degrees from straight up, for a value on a
// scale that ends at `max`. A needle driven past the end stops just
// beyond it, as a real one does against its stop.
export function needleAngle(value: number, max: number): number {
  const part = Math.min(1.03, Math.max(-0.01, value / max));
  return -sweep + 2 * sweep * part;
}

// The marks of a scale from 0 to max in steps of `division`: every fifth
// is longer, and every tenth (or fifth, on a short scale) is numbered.
export interface Mark { value: number; angle: number; kind: 'small' | 'mid' | 'numbered'; text: string }

export function scaleMarks(max: number, division: number): Mark[] {
  const n = Math.round(max / division);
  const numbered = n > 25 ? 10 : 5;
  const places = Math.max(0, -Math.floor(Math.log10(division * numbered) + 1e-9));
  return Array.from({ length: n + 1 }, (_, i) => {
    const value = i * division;
    const kind = i % numbered === 0 ? 'numbered' : i % 5 === 0 ? 'mid' : 'small';
    return { value, angle: needleAngle(value, max), kind, text: kind === 'numbered' ? value.toFixed(places) : '' };
  });
}

// A centre-zero meter (a galvanometer): the same arc, zero straight up,
// -max at the left end and +max at the right. A needle driven past an end
// stops just beyond it, against its stop.
export function centreNeedleAngle(value: number, max: number): number {
  return sweep * Math.min(1.03, Math.max(-1.03, value / max));
}

// Its marks, from -max to max: every fifth longer, every tenth (or fifth,
// on a short scale) numbered by its size, both sides alike.
export function centreScaleMarks(max: number, division: number): Mark[] {
  const n = Math.round(max / division);
  const numbered = n > 25 ? 10 : 5;
  const places = Math.max(0, -Math.floor(Math.log10(division * numbered) + 1e-9));
  return Array.from({ length: 2 * n + 1 }, (_, j) => {
    const i = j - n;
    const value = i * division;
    const kind = i % numbered === 0 ? 'numbered' : i % 5 === 0 ? 'mid' : 'small';
    return { value, angle: centreNeedleAngle(value, max), kind, text: kind === 'numbered' ? Math.abs(value).toFixed(places) : '' };
  });
}
