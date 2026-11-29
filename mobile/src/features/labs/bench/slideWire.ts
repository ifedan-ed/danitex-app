// Copied from web/src/labs/slideWire.ts; keep the two in step. Only the imports differ.
// The slide-wire bench, apart from React (docs/labs-and-atlas.md): a metre
// of uniform resistance wire on a board over a metre rule, a jockey tapped
// on it, a centre-zero galvanometer with a protective resistor that a plug
// key shorts out, a 2 V accumulator and its key, and a resistance box;
// wired as a metre bridge (an unknown resistance X in the left gap) or as
// a potentiometer (a cell C balanced against the wire, with the box across
// it through K₂). The balance lengths are the server's (qbank.
// SlideWireBalance) and the galvanometer current is the same circuit solved
// the same way (qbank.SlideWireCurrent); the same numbers are in both
// tests. Nothing here is random: a reading is out because the learner left
// the protective resistor in and stopped at the first still needle, joined
// the cell the wrong way round, dragged the jockey and scraped the wire,
// or read the rule from the wrong end.

import type { Practical as PublicPractical } from '@/api/prep';
import { readNumber } from './read';

export type SlideWireLab = NonNullable<NonNullable<PublicPractical['lab']>['slide_wire']>;

// The wire is a metre long and the jockey moves a millimetre at a time.
export const wireMm = 1000;
export const mmToCm = (mm: number): number => mm / 10;

// The eye cannot tell a needle a fifth of a division from zero.
export const readableDivisions = 0.2;

// The wire as the learner has left it: one factor a millimetre, the
// resistance of that millimetre over a new wire's. A jockey slid along the
// wire while pressed scrapes it thinner wherever it goes: each pass puts a
// tenth more resistance into each millimetre it crosses, up to 1.6 times
// (a deep scrape). A single 30 cm drag moves a balance near the middle by
// half a centimetre, more than a careful reading's error, which is why the
// precautions say lift the jockey.
export type Wire = readonly number[];
export const newWire = (): Wire => Array.from({ length: wireMm }, () => 1);
export const scrapePerPass = 1.1;
export const scrapeLimit = 1.6;

export function scrape(wire: Wire, fromMm: number, toMm: number): Wire {
  const lo = Math.max(0, Math.min(fromMm, toMm));
  const hi = Math.min(wireMm, Math.max(fromMm, toMm));
  return wire.map((f, i) => (i >= lo && i < hi ? Math.min(scrapeLimit, f * scrapePerPass) : f));
}

export const isScraped = (wire: Wire): boolean => wire.some((f) => f > 1);

// The stretches of wire that are scraped, in mm, with how deep: for the drawing.
export function scrapes(wire: Wire): { from: number; to: number; depth: number }[] {
  const out: { from: number; to: number; depth: number }[] = [];
  wire.forEach((f, i) => {
    if (f <= 1) return;
    const depth = (f - 1) / (scrapeLimit - 1);
    const last = out[out.length - 1];
    if (last && last.to === i && Math.abs(last.depth - depth) < 1e-9) last.to = i + 1;
    else out.push({ from: i, to: i + 1, depth });
  });
  return out;
}

// The resistance of the wire, in ohms, from the 0 end to `cm`.
export function ohmsAlong(lab: SlideWireLab, wire: Wire, cm: number): number {
  const mm = Math.min(wireMm, Math.max(0, cm * 10));
  const whole = Math.floor(mm);
  let sum = 0;
  for (let i = 0; i < whole; i += 1) sum += wire[i] ?? 1;
  if (whole < wireMm) sum += (mm - whole) * (wire[whole] ?? 1);
  return (lab.wire_ohms * sum) / wireMm;
}

// The balance length, in cm from the 0 end, on a new wire (qbank.
// SlideWireBalance): X/R = l/(100 − l) for the bridge; for the
// potentiometer, where the p.d. along the wire equals the cell's terminal
// p.d. (its e.m.f. with K₂ open). Infinity when the cell needs more p.d.
// than the whole wire has.
export function balanceLength(lab: SlideWireLab, r: number, across: boolean): number {
  if (lab.mode === 'metre_bridge') {
    const x = lab.unknown_ohms ?? 0;
    return (100 * x) / (x + r);
  }
  const perCm = (lab.driver_emf * lab.wire_ohms) / (lab.wire_ohms + lab.driver_ohms) / 100;
  const e = lab.cell_emf ?? 0;
  const v = across ? (e * r) / (r + (lab.cell_ohms ?? 0)) : e;
  const l = v / perCm;
  return l <= 100 ? l : Infinity;
}

// How the circuit stands: the box's resistance and whether it is across
// the cell (K₂, a potentiometer's); the driver's key; whether the
// protective resistor is in series with the galvanometer; and how the cell
// under test is joined: not yet, its positive terminal to the 0 end with
// the accumulator's (right), or to the 100 end (reversed).
export type Cell = 'none' | 'right' | 'reversed';
export interface Setup { r: number; across: boolean; driver: boolean; protectedG: boolean; cell: Cell }

// Three node equations, each row the conductances and the current fed in,
// solved by Gaussian elimination with partial pivoting.
function nodes(m: number[][]): number[] {
  for (let c = 0; c < 3; c += 1) {
    let p = c;
    for (let r = c + 1; r < 3; r += 1) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r;
    [m[c], m[p]] = [m[p]!, m[c]!];
    for (let r = 0; r < 3; r += 1) {
      if (r === c) continue;
      const f = m[r]![c]! / m[c]![c]!;
      for (let k = c; k < 4; k += 1) m[r]![k]! -= f * m[c]![k]!;
    }
  }
  return [0, 1, 2].map((i) => m[i]![3]! / m[i]![i]!);
}

// The current through the galvanometer, in amperes, with the jockey
// pressed on the wire at `atCm`: positive swings the needle right. The
// circuit is solved whole (qbank.SlideWireCurrent, with the wire as it
// now is), so the needle's swing near balance, and its fling far from it
// with the protective resistor shorted, are the apparatus's own.
export function galvanometerAmps(lab: SlideWireLab, wire: Wire, s: Setup, atCm: number): number {
  const g = lab.galvanometer_ohms + (s.protectedG ? lab.protective_ohms : 0);
  const along = ohmsAlong(lab, wire, atCm);
  const a = Math.max(1e-6, along);
  const b = Math.max(1e-6, ohmsAlong(lab, wire, 100) - along);
  const d = s.driver ? 1 / lab.driver_ohms : 0;
  const fed = s.driver ? lab.driver_emf * d : 0;
  if (lab.mode === 'metre_bridge') {
    // A: the 0 end, X's top; D: between X and the box; J: the jockey. The
    // 100 end, at the box's foot, is earth.
    if (!s.driver) return 0;
    const x = lab.unknown_ohms ?? 1;
    const v = nodes([
      [d + 1 / a + 1 / x, -1 / x, -1 / a, fed],
      [-1 / x, 1 / x + 1 / s.r + 1 / g, -1 / g, 0],
      [-1 / a, -1 / g, 1 / a + 1 / b + 1 / g, 0],
    ]);
    return (v[1]! - v[2]!) / g;
  }
  // A: the 0 end; P: the cell's terminal that goes through the
  // galvanometer to the jockey; J. A cell joined the wrong way round has
  // its e.m.f. the other way about.
  if (s.cell === 'none') return 0;
  const c = 1 / (lab.cell_ohms ?? 1);
  const k = s.across ? 1 / s.r : 0;
  const e = (s.cell === 'right' ? 1 : -1) * (lab.cell_emf ?? 0);
  const v = nodes([
    [d + 1 / a + k + c, -k - c, -1 / a, fed + e * c],
    [-k - c, k + c + 1 / g, -1 / g, -e * c],
    [-1 / a, -1 / g, 1 / a + 1 / b + 1 / g, 0],
  ]);
  return (v[1]! - v[2]!) / g;
}

// The needle's swing, in divisions of the scale (signed).
export const divisionsOf = (lab: SlideWireLab, amps: number): number => (amps * 1e6) / lab.microamps_per_division;

// What the learner sees the needle do, in words a screen reader can say:
// never a reading, only the swing as an eye takes it.
export type Swing = 'still' | 'kick' | 'swing' | 'stop';
export function swingOf(lab: SlideWireLab, divs: number): Swing {
  const n = Math.abs(divs);
  return n < readableDivisions ? 'still' : n < 2 ? 'kick' : n <= lab.divisions ? 'swing' : 'stop';
}
export function needleSays(lab: SlideWireLab, divs: number): string {
  const side = divs > 0 ? 'right' : 'left';
  switch (swingOf(lab, divs)) {
    case 'still': return 'The needle stays on zero.';
    case 'kick': return `The needle moves a little to the ${side}.`;
    case 'swing': return `The needle swings to the ${side}.`;
    default: return `The needle is flung against its stop on the ${side}.`;
  }
}

// One resistance the table asks for, and the row its balance length goes in.
export interface Row { row: number; r: number; shown: string }

export function rowsOf(p: PublicPractical, lab: SlideWireLab): Row[] {
  const out: Row[] = [];
  (p.table?.rows ?? []).forEach((row, i) => {
    const shown = row?.[lab.r_column] ?? '';
    const r = readNumber(shown);
    if (r !== null && r > 0) out.push({ row: i, r, shown });
  });
  return out;
}

// Where a tap counts as near an end, for the check that the needle swings
// opposite ways at the two ends: within 10 cm of it.
export const nearEndCm = 10;
export const endOf = (atCm: number): 'zero' | 'hundred' | null => (atCm <= nearEndCm ? 'zero' : atCm >= 100 - nearEndCm ? 'hundred' : null);
