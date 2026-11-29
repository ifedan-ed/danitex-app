// Ported from web/src/labs/titration.test.ts (vitest to jest); the bench's
// logic is the website's own, copied into features/labs/bench.
import { titrationTask } from '@/features/labs/bench/fixtures';
import { acidIn, addIndicator, advance, canRun, colour, endDrop, endPoint, fill, flashing, newBench, oneDrop, pipette, reading, runsOf, seen, setTap,
  type Bench, type TitrationLab } from '@/features/labs/bench/titration';

const lab = titrationTask().lab!.titration!;
const ready = (): Bench => addIndicator(pipette(fill(newBench(0))));
// Run the tap for some seconds, a frame at a time.
function run(b: Bench, seconds: number): Bench {
  let out = b;
  for (let t = 16; t <= seconds * 1000 + 0.5; t += 16) out = advance(out, b.wall + t);
  return advance(out, b.wall + seconds * 1000);
}

describe('the titration bench', () => {
  // The same numbers as internal/qbank/practical_labs2_test.go.
  it('puts the end point where the server puts it', () => {
    expect(endPoint(lab)).toBeCloseTo(23.25, 9);
    expect(endDrop(lab)).toBe(465);
    expect(endDrop({ ...lab, base_molarity: 0.09304 } as TitrationLab)).toBe(466);
    expect(endPoint({ ...lab, base_molarity: 0.05, acid_per_base: 2, pipette_cm3: 20 } as TitrationLab)).toBeCloseTo(20, 9);
  });

  it('delivers nothing until the burette is filled and a flask of base is under it', () => {
    let b = newBench(0);
    expect(reading(b)).toBeNull();
    expect(canRun(b)).toBe(false);
    b = setTap(fill(b), 'open');
    expect(b.tap).toBe('closed');
    b = setTap(pipette(b), 'open');
    expect(b.tap).toBe('open');
    expect(reading(b)).toBe(0);
  });

  it('runs a cubic centimetre a second wide open and a drop every half second drop by drop', () => {
    let b = run(setTap(ready(), 'open'), 10);
    expect(reading(b)).toBeCloseTo(10, 9);
    expect(acidIn(b)).toBeCloseTo(10, 9);
    b = run(setTap(b, 'slow'), 5);
    expect(reading(b)).toBeCloseTo(10.5, 9);
    b = oneDrop(b);
    expect(reading(b)).toBeCloseTo(10.55, 9);
    expect(b.tap).toBe('closed');
  });

  it('turns methyl orange from yellow to orange on the drop that reaches the end point, and pink past it', () => {
    let b = ready();
    expect(colour(lab, pipette(fill(newBench(0))).flask)).toBe('colourless');
    expect(colour(lab, b.flask)).toBe('yellow');
    b = run(setTap(b, 'open'), 22);
    expect(colour(lab, b.flask)).toBe('yellow');
    expect(flashing(lab, b.flask)).toBe(false);
    b = run(setTap(b, 'slow'), 6);
    expect(reading(b)).toBeCloseTo(22.6, 9);
    expect(flashing(lab, b.flask)).toBe(true);
    expect(seen(lab, b.flask)).toBe('The solution in the flask is yellow. A flash of pink shows where the acid lands and disappears on swirling.');
    while (colour(lab, b.flask) === 'yellow') b = oneDrop(b);
    expect(reading(b)).toBeCloseTo(23.25, 9);
    expect(colour(lab, b.flask)).toBe('orange');
    expect(seen(lab, b.flask)).toBe('The solution in the flask is orange.');
    expect(colour(lab, oneDrop(b).flask)).toBe('orange');
    expect(colour(lab, oneDrop(oneDrop(b)).flask)).toBe('pink');
    expect(colour(lab, run(setTap(b, 'open'), 2).flask)).toBe('red');
  });

  it('shows no change without the indicator, and phenolphthalein going colourless', () => {
    const b = run(setTap(pipette(fill(newBench(0))), 'open'), 30);
    expect(colour(lab, b.flask)).toBe('colourless');
    const ph = { ...lab, indicator: 'phenolphthalein' } as TitrationLab;
    expect(colour(ph, ready().flask)).toBe('pink');
    expect(colour(ph, run(setTap(ready(), 'open'), 23.25).flask)).toBe('colourless');
  });

  it('carries on from the last reading without a refill, and closes when the burette is empty', () => {
    let b = run(setTap(ready(), 'open'), 23.25);
    b = addIndicator(pipette(setTap(b, 'closed')));
    expect(reading(b)).toBeCloseTo(23.25, 9);
    expect(acidIn(b)).toBe(0);
    b = run(setTap(b, 'open'), 40);
    expect(reading(b)).toBe(50);
    expect(b.tap).toBe('closed');
    expect(canRun(b)).toBe(false);
    expect(reading(fill(b))).toBe(0);
  });

  it('takes its titrations from the table, the rough one first', () => {
    expect(runsOf(titrationTask(), lab)).toEqual([{ column: 1, name: 'Rough' }, { column: 2, name: '1st' }, { column: 3, name: '2nd' }]);
  });
});
