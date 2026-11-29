// Ported from web/src/labs/chromatography.test.ts (vitest to jest); the
// fixture is web/src/labs/fixtures.ts's, inlined.
import type { Practical as PublicPractical } from '@/api/prep';
import { advance, cover, depthsFor, drawLine, dry, frontNow, markFront, minutesFor, newBench, pour, rise, seen, spot, spoiled, spotOfRow, stand, takeOut,
  type Bench } from '@/features/labs/bench/chromatography';

const bare = { apparatus: [], procedure: [], graph: null as unknown as PublicPractical['graph'], steps: [], asks_precautions: false, auto_marks: 0, hand_marks: 0 };

// Paper chromatography: the four food dyes and two sweets (internal/qbank/testdata/lab_chromatography.json).
function chromatographyTask(): PublicPractical {
  const rows: [string, number, number][] = [['Tartrazine (E102)', 0, 0], ['Sunset yellow (E110)', 1, 1], ['Allura red (E129)', 2, 2], ['Brilliant blue (E133)', 3, 3],
    ['S, lower spot', 4, 2], ['S, upper spot', 4, 0], ['G, lower spot', 5, 0], ['G, upper spot', 5, 3]];
  return {
    ...bare, aim: 'To identify the dyes in two sweets by paper chromatography.',
    lab: { kind: 'chromatography', intro: 'This is the bench.',
      chromatography: { distance_column: 1, solvent_column: 2, rf_column: 3, paper_cm: 12, base_line_cm: 1.5, wick_cm2_per_min: 5, solvent: '1% sodium chloride solution',
        dyes: [{ name: 'Tartrazine (E102)', colour: 'yellow', rf: 0.7 }, { name: 'Sunset yellow (E110)', colour: 'orange', rf: 0.5 },
          { name: 'Allura red (E129)', colour: 'red', rf: 0.35 }, { name: 'Brilliant blue (E133)', colour: 'blue', rf: 0.82 }],
        lanes: [{ label: 'E102', dyes: [0] }, { label: 'E110', dyes: [1] }, { label: 'E129', dyes: [2] }, { label: 'E133', dyes: [3] },
          { label: 'S', dyes: [2, 0] }, { label: 'G', dyes: [0, 3] }],
        spots: rows.map(([, lane, dye]) => ({ lane, dye })) } },
    table: { columns: [{ heading: 'Spot', kind: 'text' }, { heading: 'Distance moved by the spot, $d$', unit: 'cm' }, { heading: 'Distance moved by the solvent, $d_s$', unit: 'cm' }, { heading: '$R_f$' }],
      rows: rows.map(([name]) => [name, '', '', '']), marks: 8 },
  };
}

const lab = chromatographyTask().lab!.chromatography!;
const ready = (b: Bench) => stand(spot(drawLine(b, 'pencil'), 'small'));
// Minutes in the tank, as the bench clock counts them at 1× (the speed multiplies the wall clock).
const after = (b: Bench, minutes: number) => advance({ ...b, speed: 1 }, b.wall + minutes * 60000);

describe('paper chromatography', () => {
  it('raises the front as the square root of time, as the server does (qbank.ChromatographyMinutes)', () => {
    expect(minutesFor(lab, 10)).toBeCloseTo(20, 12);
    expect(minutesFor(lab, 5)).toBeCloseTo(5, 12);
    expect(rise(lab, 20, true)).toBeCloseTo(10, 12);
    // Uncovered, the front stalls about 5 cm above the pool.
    expect(rise(lab, 20, false)).toBeLessThan(5);
    expect(rise(lab, 600, false)).toBeCloseTo(5, 3);
    expect(depthsFor(lab)).toEqual([0.5, 1, 2]);
  });

  it('moves each dye its R_f of the front, so R_f is the same however long the run', () => {
    for (const minutes of [8, 20]) {
      const b = takeOut(lab, after(ready(newBench(0)), minutes));
      const f = frontNow(lab, b);
      expect(f).toBeCloseTo(Math.sqrt(5 * minutes) + 1 - 1.5, 9);
      for (let row = 0; row < 8; row += 1) {
        const s = spotOfRow(lab, b, row)!;
        expect(s.centre / f).toBeCloseTo([0.7, 0.5, 0.35, 0.82, 0.35, 0.7, 0.7, 0.82][row]!, 12);
      }
    }
    // At 20 minutes the front is 9.5 cm from the base line; tartrazine at 6.65, its spot about 0.94 cm tall.
    const b = takeOut(lab, after(ready(newBench(0)), 20));
    expect(spotOfRow(lab, b, 0)!.centre).toBeCloseTo(6.65, 9);
    expect(spotOfRow(lab, b, 0)!.height).toBeCloseTo(0.3 + 0.06 * 6.65 * 1.6, 9);
  });

  it('spoils a sheet for what the precautions warn against', () => {
    const drowned = stand(spot(drawLine(pour(newBench(0), 2), 'pencil'), 'small'));
    expect(spoiled(lab, drowned)).toBe('drowned');
    expect(spotOfRow(lab, after(drowned, 20), 0)!.centre).toBe(0);
    const felt = after(stand(spot(drawLine(newBench(0), 'felt'), 'small')), 5);
    expect(spoiled(lab, felt)).toBe('ink');
    expect(spoiled(lab, after(ready(newBench(0)), 40))).toBe('top');
    expect(seen(lab, after(ready(newBench(0)), 40))).toMatch(/reached the top edge/);
    const unmarked = dry(takeOut(lab, after(ready(newBench(0)), 20)));
    expect(spoiled(lab, unmarked)).toBe('lost');
    const marked = dry(markFront(takeOut(lab, after(ready(newBench(0)), 20))));
    expect(spoiled(lab, marked)).toBeNull();
    // No lid: the run creeps and stalls, and the bench says why.
    const open = after(cover(ready(newBench(0)), false), 60);
    expect(frontNow(lab, open)).toBeLessThan(4.5);
    expect(seen(lab, open)).toMatch(/uncovered/);
  });
});
