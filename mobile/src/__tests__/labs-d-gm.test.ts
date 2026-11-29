import { absorptionTask, halfLifeTask } from '@/features/labs/bench/fixtures';
import { corrected, expected, isLate, isShort, lambda, reference, rowFor, rowsOf, separation, shown, slotOf, type GMCondition } from '@/features/labs/bench/gm';

// The GM counter's rules on the phone, ported from web/src/labs/gm.test.ts
// (vitest to jest) with the same numbers as internal/qbank/
// practical_lab_gm_test.go: the bench and the server's rules must agree.

const hlTask = halfLifeTask();
const hl = hlTask.lab!.gm_counter!;
const abTask = absorptionTask();
const ab = abTask.lab!.gm_counter!;
const at = (c: Partial<GMCondition>): GMCondition => ({ boxed: false, start_s: 0, seconds: 10, distance_cm: 2, al_mm: 0, paper_mm: 0, lead_mm: 0, ...c });
const ab60 = (c: Partial<GMCondition>): GMCondition => at({ seconds: 60, distance_cm: 3, ...c });

describe('the GM counter', () => {
  it('works the mean counts from the physics: A₀e^(−λt), C₀e^(−μx), the inverse square law, the background', () => {
    const l = Math.LN2 / 70;
    expect(lambda(hl)).toBeCloseTo(l, 15);
    expect(expected(hl, at({}))).toBeCloseTo(5 + (42 * (1 - Math.exp(-10 * l))) / l, 9);
    expect(expected(hl, at({ start_s: 40 }))).toBeCloseTo(5 + (42 * Math.exp(-40 * l) * (1 - Math.exp(-10 * l))) / l, 9);
    expect(expected(hl, at({ distance_cm: 2.1 }))).toBeCloseTo(5 + ((42 * (1 - Math.exp(-10 * l))) / l) * (3 / 3.1) ** 2, 9);
    expect(expected(hl, at({ boxed: true, seconds: 300 }))).toBeCloseTo(150, 9);
    expect(expected(ab, ab60({ al_mm: 1.5 }))).toBeCloseTo(25 + 1200 * Math.exp(-1.15 * 1.5), 9);
    expect(expected(ab, ab60({ paper_mm: 0.1 }))).toBeCloseTo(25 + 1200 * Math.exp(-0.035), 9);
    expect(expected(ab, ab60({ lead_mm: 10 }))).toBeCloseTo(25 + 1200 * Math.exp(-50), 9);
  });

  it('shows each stored count for its own reading, and works every other count from the nearest in rate', () => {
    [403, 282, 196, 122, 75, 54, 47].forEach((n, i) => expect(shown(hl, at({ start_s: i * 40 }))).toBe(n));
    expect(shown(hl, at({ boxed: true, seconds: 300 }))).toBe(139);
    expect(shown(hl, at({ boxed: true, seconds: 60 }))).toBe(28);
    expect(shown(hl, at({ seconds: 5 }))).toBe(206);
    expect(shown(hl, at({ start_s: 3 }))).toBe(391);
    expect(shown(ab, ab60({}))).toBe(1212);
    expect(shown(ab, ab60({ al_mm: 2.5 }))).toBe(84);
    expect(shown(ab, ab60({ paper_mm: 0.1 }))).toBe(1137);
    expect(shown(ab, ab60({ al_mm: 5 }))).toBe(28);
    expect(shown(ab, ab60({ lead_mm: 10 }))).toBe(27);
    expect(shown(ab, ab60({ seconds: 10 }))).toBe(202);
    expect(shown(ab, ab60({ distance_cm: 2.5, al_mm: 2 }))).toBe(173);
    // Through the lead for 300 s: the background's rate, worked from the background.
    expect(reference(ab, ab60({ seconds: 300, lead_mm: 10 }))).toBe(0);
    expect(shown(ab, ab60({ seconds: 300, lead_mm: 10 }))).toBe(140);
  });

  it('corrects a count by the background over the same time', () => {
    expect(corrected(hl, 403)).toBeCloseTo(403 - 139 / 30, 12);
    expect(corrected(ab, 1212)).toBeCloseTo(1184, 12);
  });

  it('puts a count in the row it was taken for, and the background in none', () => {
    const rows = rowsOf(hlTask, hl);
    expect(rowFor(hl, rows, at({}), 0.4)?.row).toBe(0);
    expect(rowFor(hl, rows, at({}), 43)?.row).toBe(1);
    expect(rowFor(hl, rows, at({}), 60)).toBeNull();
    expect(rowFor(hl, rows, at({}), null)).toBeNull();
    expect(rowFor(hl, rows, at({ boxed: true }), 0)).toBeNull();
    const abRows = rowsOf(abTask, ab);
    expect(rowFor(ab, abRows, ab60({ al_mm: 1.5 }), null)?.row).toBe(3);
    expect(rowFor(ab, abRows, ab60({ al_mm: 1.5, paper_mm: 0.1 }), null)).toBeNull();
    expect(rowFor(ab, abRows, ab60({ al_mm: 3 }), null)).toBeNull();
  });

  it('stacks the sheets in the slot, and knows a short count, a late one and the layers settling', () => {
    expect(slotOf(ab, new Set([1, 3]))).toEqual({ al_mm: 2.5, paper_mm: 0, lead_mm: 0 });
    expect(slotOf(ab, new Set([0, 5]))).toEqual({ al_mm: 0, paper_mm: 0.1, lead_mm: 10 });
    expect(isShort(ab, 60, true)).toBe(true);
    expect(isShort(ab, 300, true)).toBe(false);
    expect(isShort(ab, 10, false)).toBe(true);
    expect(isShort(hl, 10, false)).toBe(false);
    const rows = rowsOf(hlTask, hl);
    expect(isLate(rows, 0.8)).toBe(false);
    expect(isLate(rows, 41.5)).toBe(true);
    expect(separation(null)).toBeNull();
    expect(separation(10)).toBe(0);
    expect(separation(19)).toBe(0.5);
    expect(separation(30)).toBe(1);
  });
});
