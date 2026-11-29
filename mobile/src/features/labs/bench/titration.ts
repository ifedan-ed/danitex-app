// Copied from web/src/labs/titration.ts; keep the two in step.
// The titration bench's rules, apart from React (docs/labs-and-atlas.md):
// a 50 cm³ burette that delivers acid a drop (0.05 cm³) at a time into a
// flask holding a pipetted portion of base and an indicator. The end point
// is the server's too (qbank.TitrationEndPoint, TitrationTitre); the same
// numbers are in both tests. Nothing is random: a titre is out only by
// how far past the colour change the learner lets the acid run, and by
// how they read the meniscus.

import type { Practical as PublicPractical } from '@/api/prep';

export type TitrationLab = NonNullable<NonNullable<PublicPractical['lab']>['titration']>;

export const buretteCm3 = 50;
export const dropCm3 = 0.05;
const full = Math.round(buretteCm3 / dropCm3); // drops in a full burette

// How fast the tap delivers, in drops a second: wide open (1 cm³ a second)
// and drop by drop.
export const rates = { closed: 0, slow: 2, open: 20 } as const;
export type Tap = keyof typeof rates;

// The volume of acid, in cm³, that just neutralises the base in the flask.
export function endPoint(lab: TitrationLab): number {
  return (lab.base_molarity * lab.pipette_cm3 * lab.acid_per_base) / lab.acid_molarity;
}

// The drop that reaches the end point: the first to bring the acid run in
// up to it.
export function endDrop(lab: TitrationLab): number {
  return Math.ceil(endPoint(lab) / dropCm3 - 1e-6);
}

// The flask: empty, or holding a portion of base, perhaps with indicator,
// and the drops of acid run into it so far.
export interface Flask { base: boolean; indicator: boolean; drops: number }

export interface Bench {
  wall: number;
  // The burette's level, in drops below the zero mark; null before it is filled.
  level: number | null;
  tap: Tap;
  // Seconds of flow not yet a whole drop.
  owed: number;
  flask: Flask;
}

export function newBench(wall: number): Bench {
  return { wall, level: null, tap: 'closed', owed: 0, flask: { base: false, indicator: false, drops: 0 } };
}

// The burette reading, in cm³.
export function reading(b: Bench): number | null {
  return b.level === null ? null : b.level * dropCm3;
}

export const acidIn = (b: Bench): number => b.flask.drops * dropCm3;

// Whether acid can run: a filled burette with acid left, and a flask of
// base under it.
export function canRun(b: Bench): boolean {
  return b.level !== null && b.level < full && b.flask.base;
}

function deliver(b: Bench, drops: number): Bench {
  if (b.level === null || drops <= 0) return b;
  const n = Math.min(drops, full - b.level);
  const level = b.level + n;
  // A burette run down to its last mark has no more to give.
  return { ...b, level, tap: level >= full ? 'closed' : b.tap, flask: { ...b.flask, drops: b.flask.drops + n } };
}

// advance brings the bench up to the wall clock: with the tap open, acid
// has been falling into the flask since it was last looked at.
export function advance(b: Bench, wall: number): Bench {
  const dt = Math.max(0, wall - b.wall) / 1000;
  if (b.tap === 'closed' || !canRun(b)) return { ...b, wall, owed: 0, tap: canRun(b) ? b.tap : 'closed' };
  const due = (b.owed + dt) * rates[b.tap];
  const drops = Math.floor(due + 1e-9);
  return deliver({ ...b, wall, owed: (due - drops) / rates[b.tap] }, drops);
}

export const fill = (b: Bench): Bench => ({ ...b, level: 0, tap: 'closed', owed: 0 });
export const pipette = (b: Bench): Bench => ({ ...b, tap: 'closed', owed: 0, flask: { base: true, indicator: false, drops: 0 } });
export const addIndicator = (b: Bench): Bench => (b.flask.base ? { ...b, flask: { ...b.flask, indicator: true } } : b);
export const setTap = (b: Bench, tap: Tap): Bench => (tap === 'closed' || canRun(b) ? { ...b, tap, owed: 0 } : b);
export const oneDrop = (b: Bench): Bench => (canRun(b) ? deliver({ ...b, tap: 'closed', owed: 0 }, 1) : b);

// What is seen in the flask.
export type Colour = 'none' | 'colourless' | 'yellow' | 'orange' | 'pink' | 'red';

export function colour(lab: TitrationLab, f: Flask): Colour {
  if (!f.base) return 'none';
  if (!f.indicator) return 'colourless';
  const past = f.drops - endDrop(lab);
  if (lab.indicator === 'phenolphthalein') return past < 0 ? 'pink' : 'colourless';
  // Methyl orange: yellow in alkali; orange for the drop that reaches the
  // end point and the one after; then the pink of acid in excess, turning
  // red as more goes in.
  if (past < 0) return 'yellow';
  if (past <= 1) return 'orange';
  return past < 20 ? 'pink' : 'red';
}

// Close to the end point (the last 1 cm³), the colour of the acid side
// shows for a moment where each drop lands and goes on swirling: the sign
// to slow down.
export function flashing(lab: TitrationLab, f: Flask): boolean {
  if (!f.base || !f.indicator) return false;
  const left = endDrop(lab) - f.drops;
  return left > 0 && left <= 20;
}

const names: Record<Colour, string> = { none: '', colourless: 'colourless', yellow: 'yellow', orange: 'orange', pink: 'pink', red: 'red' };

// What the learner sees in the flask, in words.
export function seen(lab: TitrationLab, f: Flask): string {
  if (!f.base) return 'The flask is empty.';
  if (!f.indicator) return 'The solution in the flask is colourless: no indicator has been added.';
  const c = names[colour(lab, f)];
  if (flashing(lab, f)) {
    const flash = lab.indicator === 'phenolphthalein' ? 'The pink colour fades where the acid lands and comes back on swirling.'
      : 'A flash of pink shows where the acid lands and disappears on swirling.';
    return `The solution in the flask is ${c}. ${flash}`;
  }
  return `The solution in the flask is ${c}.`;
}

// A burette reading as it is written: two decimal places.
export const shown = (cm3: number): string => cm3.toFixed(2);

// The titrations the table has a column for: the rough one first.
export interface Run { column: number; name: string }

export function runsOf(p: PublicPractical, lab: TitrationLab): Run[] {
  return (p.table?.columns ?? []).map((c, j) => ({ column: j, name: c.heading })).filter((r) => r.column >= lab.rough_column);
}
