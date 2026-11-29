// Copied from web/src/labs/gm.ts; keep the two in step. Only the imports differ.
// The GM counter, apart from React (docs/labs-and-atlas.md): a GM tube on a
// stand, its window a set distance from the source along a rule, wired to
// a scaler that counts for a preset time and shows its count. Half-life
// mode: a protactinium generator shaken so that its top layer holds
// protactinium-234, counted for 10 s at set times on a stopwatch.
// Absorption mode: a strontium-90 beta source in a holder, with sheets of
// paper, aluminium and lead slid into a slot in front of it. The sums are
// the server's (qbank.GMExpected, GMShown); the same numbers are in both
// tests.
//
// Decay is random, but nothing here is. The practical stores one count for
// every reading it asks for, drawn once from the Poisson spread when it
// was written (internal/qbank/testdata/gen_physlabs.py). Counted as a
// reading says, the scaler shows that count; counted any other way (for
// another time, the tube moved, another absorber, a late start), it shows
// the stored count of the reading nearest in rate, scaled by the true
// ratio of the two mean counts. A reading is out because of what the
// learner did: the background not subtracted, a count too short, the tube
// moved between readings, a count begun late.

import type { Practical as PublicPractical } from '@/api/prep';
import { readNumber } from './read';

export type GMLab = NonNullable<NonNullable<PublicPractical['lab']>['gm_counter']>;
export type GMReading = NonNullable<GMLab['readings']>[number];
export type GMAbsorber = NonNullable<GMLab['absorbers']>[number];

// How a count is taken: the source boxed or not (a generator not yet
// shaken sends nothing from its top layer, and counts as boxed), when it
// starts (s after the layers separated) and for how long, where the tube's
// window stands, and what is in the slot, in mm of each material.
export interface GMCondition {
  boxed: boolean;
  start_s: number;
  seconds: number;
  distance_cm: number;
  al_mm: number;
  paper_mm: number;
  lead_mm: number;
}

// The scaler's preset counting times, in s (qbank.GMGates).
export const gates = [10, 60, 100, 300] as const;

// The stand's reach, in cm from the source's face to the window, moved a
// millimetre at a time (qbank.GMNearestCm, GMFarthestCm).
export const nearestCm = 0.5;
export const farthestCm = 10;
export const stepCm = 0.1;
export const tubeAt = (step: number): number => Math.round(step) * stepCm + nearestCm;
export const stepFor = (cm: number): number => Math.round((cm - nearestCm) / stepCm);
export const steps = stepFor(farthestCm);

// The decay constant, per s: ln 2 / t½.
export const lambda = (lab: GMLab): number => Math.LN2 / (lab.half_life_s ?? 1);

// The stored readings (never null on a lab the bank accepted).
export const readingsOf = (lab: GMLab): readonly GMReading[] => lab.readings ?? [];

// A reading's own condition: at the stated distance.
export function conditionOf(lab: GMLab, r: GMReading): GMCondition {
  return { boxed: Boolean(r.boxed), start_s: r.start_s ?? 0, seconds: r.seconds, distance_cm: lab.distance_cm,
    al_mm: r.al_mm ?? 0, paper_mm: r.paper_mm ?? 0, lead_mm: r.lead_mm ?? 0 };
}

// The mean count in a condition: the background over its time and, with
// the source out, the source's counts reaching the tube. Half-life: the
// integral of A₀e^(−λt) over the count. Absorption: the rate times
// e^(−μx) for each absorber. Either, times the inverse square law for a
// tube moved from the stated distance, counted from h behind the faces.
export function expected(lab: GMLab, c: GMCondition): number {
  const n = (lab.background_per_min / 60) * c.seconds;
  if (c.boxed) return n;
  const geometry = ((lab.distance_cm + lab.hidden_cm) / (c.distance_cm + lab.hidden_cm)) ** 2;
  let source: number;
  if (lab.mode === 'half_life') {
    const l = lambda(lab);
    source = (lab.rate_per_s * Math.exp(-l * c.start_s) * (1 - Math.exp(-l * c.seconds))) / l;
  } else {
    source = lab.rate_per_s * c.seconds
      * Math.exp(-((lab.mu_al_per_mm ?? 0) * c.al_mm + (lab.mu_paper_per_mm ?? 0) * c.paper_mm + (lab.mu_lead_per_mm ?? 0) * c.lead_mm));
  }
  return n + geometry * source;
}

// Whether a condition is a stored reading's own.
function same(lab: GMLab, c: GMCondition, r: GMReading): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const own = conditionOf(lab, r);
  if (c.boxed !== own.boxed || !near(c.seconds, own.seconds)) return false;
  if (c.boxed) return true;
  return near(c.distance_cm, lab.distance_cm) && near(c.al_mm, own.al_mm) && near(c.paper_mm, own.paper_mm) && near(c.lead_mm, own.lead_mm)
    && (lab.mode !== 'half_life' || near(c.start_s, own.start_s));
}

// The stored reading a count is worked from: its own, or the one nearest
// in mean rate (by ratio), the first of equals.
export function reference(lab: GMLab, c: GMCondition): number {
  const own = readingsOf(lab).findIndex((r) => same(lab, c, r));
  if (own >= 0) return own;
  const rate = expected(lab, c) / c.seconds;
  let best = 0;
  let gap = Infinity;
  readingsOf(lab).forEach((r, i) => {
    const d = Math.abs(Math.log((rate * r.seconds) / expected(lab, conditionOf(lab, r))));
    if (d < gap) { best = i; gap = d; }
  });
  return best;
}

// The count in a condition worked from reading i: its stored count times
// the ratio of the mean counts, to a whole count. Part-way through a count
// the scaler shows this for the time so far, its reference fixed at the
// start by the whole count it was set for.
export function scaled(lab: GMLab, i: number, c: GMCondition): number {
  const r = readingsOf(lab)[i];
  if (!r || c.seconds <= 0) return 0;
  return Math.round((r.count * expected(lab, c)) / expected(lab, conditionOf(lab, r)));
}

// What the scaler shows after counting in a condition.
export const shown = (lab: GMLab, c: GMCondition): number => scaled(lab, reference(lab, c), c);

// The background reading: the source in its box.
export const backgroundOf = (lab: GMLab): GMReading | undefined => readingsOf(lab).find((r) => r.boxed);

// A count less the background over the table's counting time.
export function corrected(lab: GMLab, count: number): number {
  const b = backgroundOf(lab);
  return b ? count - (b.count * lab.count_s) / b.seconds : count;
}

// One row of the table: its given time (s) or thickness (mm).
export interface GMRow { row: number; shown: string; x: number }

export function rowsOf(p: PublicPractical, lab: GMLab): GMRow[] {
  const out: GMRow[] = [];
  (p.table?.rows ?? []).forEach((row, i) => {
    const shownX = row?.[lab.x_column] ?? '';
    const x = readNumber(shownX);
    if (x !== null) out.push({ row: i, shown: shownX, x });
  });
  return out;
}

// The row a finished count belongs in, or null. Half-life: the row whose
// time is nearest the stopwatch's reading when the count began, within
// 10 s. Absorption: the row whose thickness is the aluminium in the slot,
// with nothing else in it. A count with the source boxed is the
// background, which no row holds.
export function rowFor(lab: GMLab, rows: readonly GMRow[], c: GMCondition, watchAt: number | null): GMRow | null {
  if (c.boxed) return null;
  if (lab.mode === 'half_life') {
    if (watchAt === null) return null;
    const near = rows.reduce<GMRow | null>((a, b) => (a === null || Math.abs(b.x - watchAt) < Math.abs(a.x - watchAt) ? b : a), null);
    return near && Math.abs(near.x - watchAt) <= 10 ? near : null;
  }
  if (c.paper_mm > 0 || c.lead_mm > 0) return null;
  return rows.find((r) => Math.abs(r.x - c.al_mm) < 1e-6) ?? null;
}

// What is in the slot, by material, in mm.
export function slotOf(lab: GMLab, slot: ReadonlySet<number>): { al_mm: number; paper_mm: number; lead_mm: number } {
  const mm = { aluminium: 0, paper: 0, lead: 0 } as Record<string, number>;
  (lab.absorbers ?? []).forEach((a, i) => { if (slot.has(i)) mm[a.material] = (mm[a.material] ?? 0) + a.mm; });
  // Stacked sheets add in tenths of a millimetre exactly, as written on them.
  const tenth = (v: number) => Math.round((v ?? 0) * 1000) / 1000;
  return { al_mm: tenth(mm.aluminium ?? 0), paper_mm: tenth(mm.paper ?? 0), lead_mm: tenth(mm.lead ?? 0) };
}

// Shorter than the practical asks for what is being counted: the
// background's time with the source boxed, the table's otherwise.
export function isShort(lab: GMLab, seconds: number, boxed: boolean): boolean {
  const want = boxed ? (backgroundOf(lab)?.seconds ?? lab.count_s) : lab.count_s;
  return seconds < want - 1e-6;
}

// The protactinium generator: shaken for 15 s, then stood upright, its
// layers separating over 8 s more. Its top layer's protactinium decays
// from the moment they have separated.
export const shakeS = 15;
export const settleS = 8;

// How far the layers have separated, from 0 (just stood up, cloudy) to 1,
// `since` seconds after the shake began; null before any shake.
export function separation(since: number | null): number | null {
  if (since === null) return null;
  if (since < shakeS) return 0;
  return Math.min(1, (since - shakeS) / settleS);
}

// Begun more than a second after the row's time: the source has decayed
// further than the reading means.
export const lateS = 1;
export function isLate(rows: readonly GMRow[], startS: number): boolean {
  const near = rows.reduce<GMRow | null>((a, b) => (a === null || Math.abs(b.x - startS) < Math.abs(a.x - startS) ? b : a), null);
  return near !== null && startS - near.x > lateS && startS - near.x < 10;
}

// The scaler's face: the count to four figures at least.
export const digits = (n: number): string => String(Math.max(0, Math.round(n))).padStart(4, '0');
