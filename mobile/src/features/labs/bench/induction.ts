// Copied from web/src/labs/induction.ts; keep the two in step. Only the imports differ.
// The induction bench, apart from React (docs/labs-and-atlas.md), in two
// modes. A magnet and a coil: a bar magnet pushed into and pulled out of a
// coil joined to a centre-zero galvanometer. The transformer: a demountable
// transformer on a low-voltage a.c. supply, with a.c. meters and a load
// resistor. The physics is the server's (qbank.MagnetLinkage, MagnetMotion,
// NeedleStep, InductionKick, TransformerReadings, SupplyFor), worked the
// same way, and the same numbers are in both tests. Nothing here is
// random: a kick is read wrong because the needle was caught after its
// furthest or its zero never set; a transformer reading because the yoke
// was loose, Vp was read on the wrong meter or let fall when the load went
// on, or the load was left on.

import type { Practical as PublicPractical } from '@/api/prep';
import { readNumber } from './read';

export type InductionLab = NonNullable<NonNullable<PublicPractical['lab']>['induction']>;
export type MagnetCoilLab = NonNullable<InductionLab['magnet_coil']>;
export type TransformerLab = NonNullable<InductionLab['transformer']>;
export type Coil = NonNullable<MagnetCoilLab['coils']>[number];
export type Action = NonNullable<MagnetCoilLab['actions']>[number];
export type Pole = Action['pole'];
export type Motion = Action['motion'];

// ---------------------------------------------------------------- the magnet and the coil

const mu0 = 4e-7 * Math.PI;

// The needle's integration step, in s: the server's InductionStepS. Every
// push is stepped from its start on this grid, so the same push gives the
// same kick whatever the screen's frame rate.
export const stepS = 0.0005;

// dΛ/dz: how fast the flux linkage of a coil of `turns` changes with the
// position z (m, from the coil's middle) of the magnets' centre, their N
// poles towards the coil. A dipole's flux through each loop, summed over
// turns spread evenly along the coil. In Wb-turns per metre.
export function linkageSlope(ml: MagnetCoilLab, z: number, turns: number, magnets: number): number {
  const a = ml.coil_radius_cm / 100;
  const l = ml.coil_length_cm / 100;
  const g = (u: number) => (a * a) / (a * a + u * u) ** 1.5;
  return ((mu0 * ml.magnet_moment * magnets * turns) / (2 * l)) * (g(z + l / 2) - g(z - l / 2));
}

// Λ(z) itself, in Wb-turns.
export function linkage(ml: MagnetCoilLab, z: number, turns: number, magnets: number): number {
  const a = ml.coil_radius_cm / 100;
  const l = ml.coil_length_cm / 100;
  const f = (u: number) => u / Math.sqrt(a * a + u * u);
  return ((mu0 * ml.magnet_moment * magnets * turns) / (2 * l)) * (f(z + l / 2) - f(z - l / 2));
}

// Where the magnets' centre is (z, m, negative outside) and how fast it
// moves (m/s), t s into a push in or pull out at a mean speed of speedCmS.
// The hand starts and stops smoothly: 2v̄ sin²(πt/T) over T = travel/v̄.
export function motion(ml: MagnetCoilLab, t: number, speedCmS: number, into: boolean): { z: number; v: number } {
  const d = ml.travel_cm / 100;
  const T = d / (speedCmS / 100);
  const u = Math.min(1, Math.max(0, t / T));
  const s = u - Math.sin(2 * Math.PI * u) / (2 * Math.PI);
  const v = t > 0 && t < T ? (d / T) * (1 - Math.cos(2 * Math.PI * u)) : 0;
  return into ? { z: -d + d * s, v } : { z: -d * s, v: -v };
}

// How long a push or pull at speedCmS takes, in s.
export const motionTime = (ml: MagnetCoilLab, speedCmS: number): number => ml.travel_cm / speedCmS;

// The needle, in divisions from its rest (right positive), and its speed
// in divisions a second.
export interface Needle { at: number; speed: number }

// One step of the needle, a damped oscillator driven to drive(t)
// divisions: the server's NeedleStep, fourth-order Runge–Kutta.
export function needleStep(ml: MagnetCoilLab, n: Needle, t: number, drive: (t: number) => number): Needle {
  const w = (2 * Math.PI) / ml.period_s;
  const f = (tt: number, x: number, v: number): [number, number] => [v, w * w * (drive(tt) - x) - 2 * ml.damping * w * v];
  const h = stepS;
  const [a1, b1] = f(t, n.at, n.speed);
  const [a2, b2] = f(t + h / 2, n.at + (h / 2) * a1, n.speed + (h / 2) * b1);
  const [a3, b3] = f(t + h / 2, n.at + (h / 2) * a2, n.speed + (h / 2) * b2);
  const [a4, b4] = f(t + h, n.at + h * a3, n.speed + h * b3);
  return { at: n.at + (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4), speed: n.speed + (h / 6) * (b1 + 2 * b2 + 2 * b3 + b4) };
}

// The deflection the induced current would hold the needle at, t s into a
// push or pull: N dΦ/dt over the circuit's resistance, in microamps a
// division. An N pole's growing flux kicks it right.
export function motionDrive(ml: MagnetCoilLab, coil: Coil, magnets: number, pole: Pole, speedCmS: number, into: boolean): (t: number) => number {
  const sign = pole === 'S' ? -1 : 1;
  const per = (coil.ohms + ml.galvanometer_ohms) * ml.microamps_per_division * 1e-6;
  return (t) => {
    const { z, v } = motion(ml, t, speedCmS, into);
    return (sign * linkageSlope(ml, z, coil.turns, magnets) * v) / per;
  };
}

// The needle's furthest swing from rest (right positive) for a push or
// pull from rest, and when it gets there: the server's InductionKick.
export function kick(ml: MagnetCoilLab, coil: Coil, magnets: number, pole: Pole, speedCmS: number, into: boolean): { divisions: number; at: number } {
  const drive = motionDrive(ml, coil, magnets, pole, speedCmS, into);
  let n: Needle = { at: 0, speed: 0 };
  for (let i = 0; i < 20000; i += 1) {
    const t = i * stepS;
    const next = needleStep(ml, n, t, drive);
    if (Math.abs(n.at) > 0.01 && Math.abs(next.at) < Math.abs(n.at)) return { divisions: n.at, at: t };
    n = next;
  }
  return { divisions: 0, at: 0 };
}

// The steady deflection with the cell and its high resistance, current in
// at the + terminal.
export const testDivisions = (ml: MagnetCoilLab): number => (ml.test_emf / (ml.test_ohms + ml.galvanometer_ohms)) * 1e6 / ml.microamps_per_division;

export const coilOf = (ml: MagnetCoilLab, turns: number): Coil | undefined => (ml.coils ?? []).find((c) => c.turns === turns);

const speeds: Record<Exclude<Motion, 'still'>, ['slow_cm_s' | 'quick_cm_s', boolean]> = {
  in_slow: ['slow_cm_s', true], in_quick: ['quick_cm_s', true], out_slow: ['slow_cm_s', false], out_quick: ['quick_cm_s', false],
};

// A row's kick, in divisions, right positive.
export function actionKick(ml: MagnetCoilLab, a: Action): number {
  const coil = coilOf(ml, a.turns);
  if (!coil || a.motion === 'still') return 0;
  const [speed, into] = speeds[a.motion];
  return kick(ml, coil, a.magnets, a.pole, ml[speed], into).divisions;
}

// Lenz's law: the near face repels an approaching pole and holds back a departing one.
export function actionFace(a: Action): 'N' | 'S' | 'none' {
  if (a.motion === 'still') return 'none';
  if (a.motion.startsWith('in')) return a.pole;
  return a.pole === 'N' ? 'S' : 'N';
}

// How a kick is written.
export const kickWay = (d: number): 'right' | 'left' | 'none' => (d > 0.2 ? 'right' : d < -0.2 ? 'left' : 'none');

// The mean speed, in cm/s, of a drag of `cm` in `seconds`: the gesture
// turned into the bench's own smooth push, whole centimetres a second
// from 2 to 100, so the same stroke always gives the same kick.
export const dragSpeed = (cm: number, seconds: number): number =>
  Math.min(100, Math.max(2, Math.round(Math.abs(cm) / Math.max(seconds, 0.001))));

// The zero screw moves the needle's rest half a division a turn.
export const zeroStepDiv = 0.5;
// The eye cannot tell a needle a fifth of a division from zero.
export const readableDiv = 0.2;

// The bench as it runs: the clock in steps, the needle (from its rest),
// the magnet, what is moving it, and whether the test cell is joined.
export interface Move { from: number; speed: number; into: boolean }
export interface Swing { peak: number | null }
export interface Run {
  step: number;
  needle: Needle;
  z: number; // the magnets' centre, m (−travel outside, 0 in the middle)
  move: Move | null;
  testing: boolean;
  // The first turn of the needle since the last push or pull began, once
  // the needle has made it.
  swing: Swing;
  // The last push or pull to finish, and the step it finished on.
  last: 'push' | 'pull' | null;
  rested: number;
}

export const newRun = (ml: MagnetCoilLab): Run =>
  ({ step: 0, needle: { at: 0, speed: 0 }, z: -ml.travel_cm / 100, move: null, testing: false, swing: { peak: null }, last: null, rested: 0 });

export interface Setup { coil: Coil; magnets: number; pole: Pole }

// What holds the needle at each moment of the run, by the time since the
// push or pull began.
function driveOf(ml: MagnetCoilLab, run: Run, setup: Setup): (t: number) => number {
  if (run.testing) {
    const d = testDivisions(ml);
    return () => d;
  }
  const m = run.move;
  if (!m) return () => 0;
  return motionDrive(ml, setup.coil, setup.magnets, setup.pole, m.speed, m.into);
}

// The run stepped on to `step`. The step grid is the server's, each push
// timed from its own first step, so a needle at rest gives the server's
// own kick.
export function advance(ml: MagnetCoilLab, run: Run, setup: Setup, step: number): Run {
  if (step <= run.step) return run;
  let { needle, z, move, swing, last, rested } = run;
  let drive = driveOf(ml, run, setup);
  for (let i = run.step; i < step; i += 1) {
    if (move) {
      const local = (i - move.from) * stepS;
      z = motion(ml, local, move.speed, move.into).z;
      if (local >= motionTime(ml, move.speed)) {
        // The push is over: the magnet rests where it stopped.
        z = move.into ? 0 : -ml.travel_cm / 100;
        last = move.into ? 'push' : 'pull';
        rested = i;
        move = null;
        drive = () => 0;
      }
    }
    const next = needleStep(ml, needle, move ? (i - move.from) * stepS : 0, drive);
    if (swing.peak === null && Math.abs(needle.at) > 0.01 && Math.abs(next.at) < Math.abs(needle.at)) swing = { peak: needle.at };
    needle = next;
  }
  return { ...run, step, needle, z, move, swing, last, rested };
}

// A push in or pull out begun now.
export function begin(ml: MagnetCoilLab, run: Run, speedCmS: number, into: boolean): Run {
  return { ...run, move: { from: run.step, speed: speedCmS, into }, swing: { peak: null }, z: into ? -ml.travel_cm / 100 : 0 };
}

export const inside = (run: Run): boolean => run.move === null && run.z > -0.001;
export const outside = (ml: MagnetCoilLab, run: Run): boolean => run.move === null && run.z < -ml.travel_cm / 100 + 0.001;

// The needle's furthest in the swing under way: the turn it has made, or
// the one it is heading for (stepped on from a copy, nothing changed).
export function swingPeak(ml: MagnetCoilLab, run: Run, setup: Setup): number | null {
  if (run.swing.peak !== null) return run.swing.peak;
  if (!run.move) return null;
  let r = run;
  for (let k = 0; k < 40 && r.swing.peak === null; k += 1) r = advance(ml, r, setup, r.step + 100);
  return r.swing.peak;
}

// What freezing the needle now catches: its furthest (within half a
// division), after it (a division or more back), or neither.
export function caught(ml: MagnetCoilLab, run: Run, setup: Setup): 'peak' | 'late' | null {
  const peak = swingPeak(ml, run, setup);
  if (peak === null || Math.abs(peak) < 1) return null;
  const at = run.needle.at;
  if (Math.abs(at - peak) <= 0.5) return 'peak';
  return run.swing.peak !== null && Math.abs(at) < Math.abs(peak) - 1 ? 'late' : null;
}

export interface ActionRow { row: number; action: Action; shown: string }

export function actionRows(p: PublicPractical, ml: MagnetCoilLab): ActionRow[] {
  return (p.table?.rows ?? []).flatMap((row, i) => {
    const action = ml.actions?.[i];
    return action ? [{ row: i, action, shown: (row?.[ml.action_column] ?? '').trim() }] : [];
  });
}

// ---------------------------------------------------------------- the transformer

// Complex numbers, as pairs, for the transformer's equivalent circuit.
type Z = readonly [number, number];
const zadd = (a: Z, b: Z): Z => [a[0] + b[0], a[1] + b[1]];
const zmul = (a: Z, b: Z): Z => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const zinv = (a: Z): Z => { const d = a[0] * a[0] + a[1] * a[1]; return [a[0] / d, -a[1] / d]; };
const zabs = (a: Z): number => Math.hypot(a[0], a[1]);

export interface Reading { vp: number; ip: number; vs: number; is: number }

function primary(tl: TransformerLab, clamped: boolean): Z {
  return [tl.primary_ohms, clamped ? tl.leakage_ohms : tl.loose_leakage_ohms];
}

// The primary's impedance, and the secondary current per volt of E₁.
function input(tl: TransformerLab, sec: Coil, loaded: boolean, clamped: boolean): [Z, Z] {
  const x1 = clamped ? tl.leakage_ohms : tl.loose_leakage_ohms;
  const xm = clamped ? tl.magnetising_ohms : tl.loose_magnetising_ohms;
  const zm = zinv(zadd([1 / tl.core_loss_ohms, 0], zinv([0, xm])));
  const z1 = primary(tl, clamped);
  if (!loaded) return [zadd(z1, zm), [0, 0]];
  const ratio = tl.primary_turns / sec.turns;
  const z2 = zmul([sec.ohms + tl.load_ohms, x1 / (ratio * ratio)], [ratio * ratio, 0]);
  return [zadd(z1, zinv(zadd(zinv(zm), zinv(z2)))), zmul([ratio, 0], zinv(z2))];
}

// The meters with vp across the primary: the server's TransformerReadings.
export function readings(tl: TransformerLab, vp: number, sec: Coil, loaded: boolean, clamped: boolean): Reading {
  const [zin, gain] = input(tl, sec, loaded, clamped);
  const ip = zmul([vp, 0], zinv(zin));
  const e1 = zadd([vp, 0], zmul([-1, 0], zmul(ip, primary(tl, clamped))));
  if (!loaded) return { vp, ip: zabs(ip), vs: (zabs(e1) * sec.turns) / tl.primary_turns, is: 0 };
  const is = zabs(zmul(e1, gain));
  return { vp, ip: zabs(ip), vs: is * tl.load_ohms, is };
}

// The supply's e.m.f. that puts vp across the primary (qbank.SupplyFor),
// and the other way about: what reaches the primary from an e.m.f.
export function supplyFor(tl: TransformerLab, vp: number, sec: Coil, loaded: boolean, clamped: boolean): number {
  const [zin] = input(tl, sec, loaded, clamped);
  return (vp * zabs(zadd(zin, [tl.supply_ohms, 0]))) / zabs(zin);
}
export function primaryFrom(tl: TransformerLab, emf: number, sec: Coil, loaded: boolean, clamped: boolean): number {
  return emf / (supplyFor(tl, 1, sec, loaded, clamped));
}

// The supply's knob turns in fiftieths of a volt.
export const knobStep = 0.02;

// What the bench's meters show, with the supply's knob at emf: all zero
// with the supply off or tripped.
export function benchReading(tl: TransformerLab, on: boolean, emf: number, sec: Coil, loaded: boolean, clamped: boolean): Reading {
  if (!on) return { vp: 0, ip: 0, vs: 0, is: 0 };
  return readings(tl, primaryFrom(tl, emf, sec, loaded, clamped), sec, loaded, clamped);
}

// Whether the primary current trips the supply's cut-out.
export const trips = (tl: TransformerLab, r: Reading): boolean => r.ip >= tl.trip_amps;

export interface TransformerRow { row: number; turns: number; loaded: boolean; shown: string }

export function transformerRows(p: PublicPractical, tl: TransformerLab): TransformerRow[] {
  return (p.table?.rows ?? []).flatMap((row, i) => {
    const turns = readNumber(row?.[tl.turns_column] ?? '');
    const load = (row?.[tl.load_column] ?? '').trim();
    return turns === null ? [] : [{ row: i, turns, loaded: load !== 'none', shown: load === 'none' ? `${turns} turns, no load` : `${turns} turns, ${load} Ω load` }];
  });
}
