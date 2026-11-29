// Copied from web/src/labs/spring.ts; keep the two in step. Only the imports differ.
// The loaded spring set oscillating, apart from React
// (docs/labs-and-atlas.md): the Hooke's law spring with a pin at the rest
// position as the fiducial mark, pulled down, let go and timed by hand.
// The period is the server's too (qbank.SpringPeriod); the same numbers are
// in both tests, so the bench never gives a time the marker calls wrong.
//
// Nothing here is random. A time is out because of the learner's hand on
// the stopwatch, a count started on the wrong pass (or at release, a
// quarter of an oscillation before the first pass of the pin), or a spring
// they spoiled by pulling it too far. The stopwatch's clock is the
// pendulum's: at 2× the load and the watch run twice as fast together.

import type { Practical as PublicPractical } from '@/api/prep';
import { readNumber } from './read';
import { advance, newBench, resetWatch, startWatch, stopWatch, stopwatch, type Bench } from './pendulum';

export type SpringLab = NonNullable<NonNullable<PublicPractical['lab']>['spring_oscillation']>;

// The half-metre rule beside the spring, and how far the hanger can be
// pulled down: 8 cm in half-centimetre steps (qbank: springRuleCm, springPullMax).
export const ruleCm = 50;
export const pullMaxCm = 8;
export const pullStepCm = 0.5;

// The period, in seconds, of a load of massKg on a spring of constant k
// (N m⁻¹) whose own mass is springKg: 2π√((m + s/3)/k). A third of the
// spring moves with the load, its top coil still and its bottom one going
// all the way.
export function period(k: number, massKg: number, springKg: number): number {
  return 2 * Math.PI * Math.sqrt((massKg + springKg / 3) / k);
}

// The spring constant now, in N m⁻¹, when the most the spring has ever been
// pulled with is mostN: past the elastic limit its coils open for good and
// it is softer, k ÷ (1 + soften for every newton past the limit).
export function stiffness(lab: SpringLab, mostN: number): number {
  return lab.spring_constant / (1 + lab.soften_per_n * Math.max(0, mostN - lab.limit_n));
}

// How far the load hangs below the spring's unstretched length, in cm: mg/k.
export const staticCm = (lab: SpringLab, kg: number, k: number): number => ((kg * lab.g) / k) * 100;

// Where the pointer rests on the rule, in cm.
export const restAt = (lab: SpringLab, kg: number, k: number): number => lab.zero_cm + staticCm(lab, kg, k);

// The pull on the spring, in newtons, with the load held pullCm below its
// rest position: the weight and k × the pull. Its greatest is at the bottom
// of the swing, which is where the hand holds it before letting go.
export const pullN = (lab: SpringLab, kg: number, k: number, pullCm: number): number => kg * lab.g + (k * pullCm) / 100;

// A swing in air on a steel spring loses a little each time: the amplitude
// falls to 1/e in this many seconds. Twenty oscillations are over before it
// has lost a quarter, and the period is not changed by it that one could see.
export const fadeSeconds = 60;

// How far the pointer is below its rest position, in cm, t seconds after
// the load was let go from pullCm below it.
export function displacement(pullCm: number, t: number, T: number): number {
  return pullCm * Math.exp(-t / fadeSeconds) * Math.cos((2 * Math.PI * t) / T);
}

// When the hanger leaves its hook, in seconds after release, or null if it
// stays on: pulled down further than its static extension, the load rises
// above the spring's unstretched length at the top of its first swing, the
// spring goes slack and can no longer hold it, and it flies off the hook.
export function leavesAt(pullCm: number, staticExtension: number, T: number): number | null {
  if (pullCm <= staticExtension) return null;
  return (T / (2 * Math.PI)) * Math.acos(-staticExtension / pullCm);
}

// The time, in seconds after release, of the pointer's jth pass (from 0)
// of a pin pinCm below the rest position (negative above it) going down,
// or null once the swing no longer reaches the pin. Going down is the half
// of each oscillation from the top of the swing to the bottom; the swing
// dies away so slowly that two corrections find the moment to a
// microsecond.
export function passTime(pullCm: number, pinCm: number, T: number, j: number): number | null {
  const w = (2 * Math.PI) / T;
  let t = (j + 0.75) * T;
  for (let i = 0; i < 3; i += 1) {
    const reach = pullCm * Math.exp(-t / fadeSeconds);
    if (Math.abs(pinCm) > reach) return null;
    t = (2 * Math.PI * (j + 1) - Math.acos(pinCm / reach)) / w;
  }
  return t;
}

// The bench's clock (the pendulum's, pendulum.ts) and, for counting, when
// the watch was first started since it was reset (`from`) and when it was
// last stopped (`until`), in bench time.
export interface Run extends Bench { from: number | null; until: number | null }

export const newRun = (wall: number): Run => ({ ...newBench(wall), from: null, until: null });
export const tick = (r: Run, wall: number): Run => ({ ...r, ...advance(r, wall) });
export const letGo = (r: Run): Run => ({ ...r, released: r.time });
export const hold = (r: Run): Run => ({ ...r, released: null });
export const start = (r: Run): Run => (r.started !== null ? r : { ...r, ...startWatch(r), from: r.from ?? r.time, until: null });
export const stop = (r: Run): Run => (r.started === null ? r : { ...r, ...stopWatch(r), until: r.time });
export const reset = (r: Run): Run => ({ ...r, ...resetWatch(r), from: null, until: null });
// What the watch shows, in seconds.
export { stopwatch };

// How many oscillations the watch has seen, as a learner counts them at
// the pin: each pass going down since Start is one more. The pass the watch
// was started on is zero, whether the hand was a little early for it or a
// little late; a pass within a quarter of an oscillation after Start is
// taken to be that one. A watch started anywhere else (at release, at the
// bottom of the swing) counts from the next pass, as a learner would.
export function counted(r: Run, pullCm: number, pinCm: number, T: number): number {
  if (r.released === null || r.from === null) return 0;
  const from = r.from - r.released + T / 4;
  const to = (r.until ?? r.time) - r.released;
  let n = 0;
  for (let j = 0; ; j += 1) {
    const at = passTime(pullCm, pinCm, T, j);
    if (at === null || at > to) return n;
    if (at > from) n += 1;
  }
}

// Whether a stopped watch holds a time for about n oscillations: within one
// of n, so a miscount by one is the learner's to record (and be marked
// for), while a watch stopped after a handful is not a reading for n at all.
export function timesAbout(r: Run, T: number, n: number): boolean {
  return r.started === null && Math.abs(Math.round(stopwatch(r) / T) - n) <= 1;
}

// One load the table asks for and the row its time goes in.
export interface Load { row: number; shown: string; kg: number }

export function loadsOf(p: PublicPractical, lab: SpringLab): Load[] {
  const out: Load[] = [];
  (p.table?.rows ?? []).forEach((row, i) => {
    const shown = row?.[lab.mass_column] ?? '';
    const v = readNumber(shown);
    if (v !== null && v > 0) out.push({ row: i, shown, kg: lab.mass_unit === 'g' ? v / 1000 : v });
  });
  return out;
}

// How many slotted masses sit on the hanger for a load.
export const slottedFor = (lab: SpringLab, kg: number): number => Math.max(0, Math.round((kg * 1000 - lab.hanger_g) / lab.step_g));

// A stopwatch reads to a hundredth of a second.
export const reading = (seconds: number): string => seconds.toFixed(2);
