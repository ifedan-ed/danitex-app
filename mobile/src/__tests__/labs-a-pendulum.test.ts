// Ported from web/src/labs/pendulum.test.ts (vitest to jest); the bench's
// logic is the website's own, copied into features/labs/bench.
import { advance, angleAt, catchBob, counted, lengthsOf, newBench, period, reading, release, resetWatch, startWatch, stopWatch, stopwatch, type PendulumLab } from '@/features/labs/bench/pendulum';
import { pendulumTask } from '@/features/labs/bench/fixtures';

const lab: PendulumLab = { length_column: 0, length_unit: 'cm', time_column: 1, oscillations: 20, g: 9.79, amplitude_deg: 8 };

describe('the pendulum', () => {
  // The same numbers as internal/qbank/practical_lab_test.go.
  it('has the period the server marks by', () => {
    expect(period(1.0, 9.79, 8)).toBeCloseTo(2.01056, 5);
    expect(period(0.2, 9.79, 8)).toBeCloseTo(0.89915, 5);
    expect(period(0.6, 9.81, 5)).toBeCloseTo(1.55463, 5);
    expect(period(1.0, 1.62, 10)).toBeCloseTo(4.94595, 5);
  });

  it('starts at its amplitude, passes the middle a quarter period on and comes back a little lower', () => {
    const T = period(1, 9.79, 8);
    const a = (8 * Math.PI) / 180;
    expect(angleAt(0, T, 8)).toBeCloseTo(a, 9);
    expect(angleAt(T / 4, T, 8)).toBeCloseTo(0, 9);
    expect(angleAt(T / 2, T, 8)).toBeLessThan(-0.99 * a);
    expect(angleAt(20 * T, T, 8)).toBeLessThan(a);
    expect(angleAt(20 * T, T, 8)).toBeGreaterThan(0.8 * a);
  });

  it('takes its lengths from the table’s given cells, in metres', () => {
    expect(lengthsOf(pendulumTask(), lab)).toEqual([
      { row: 0, shown: '100', metres: 1 }, { row: 1, shown: '80', metres: 0.8 }, { row: 2, shown: '60', metres: 0.6 },
    ]);
    expect(lengthsOf(pendulumTask(), { ...lab, length_unit: 'm' })[0]?.metres).toBe(100);
  });
});

describe('the bench', () => {
  it('keeps the pendulum’s time: twice as fast, the stopwatch reads the same for the same swings', () => {
    const T = period(1, 9.79, 8);
    for (const speed of [1, 2, 4]) {
      let b = { ...newBench(1000), speed };
      b = release(b);
      b = startWatch(advance(b, 1500));
      // Twenty oscillations of bench time take 20T/speed on the wall.
      b = stopWatch(advance(b, 1500 + (20 * T * 1000) / speed));
      expect(reading(stopwatch(b))).toBe('40.21');
      expect(counted(b, T)).toBe(20);
    }
  });

  it('runs the stopwatch on, holds it when stopped, and clears it', () => {
    let b = startWatch(newBench(0));
    b = advance(b, 2500);
    expect(stopwatch(b)).toBeCloseTo(2.5, 9);
    b = stopWatch(b);
    b = advance(b, 9000);
    expect(reading(stopwatch(b))).toBe('2.50');
    // Started again, it carries on from what it held.
    b = stopWatch(advance(startWatch(b), 10000));
    expect(reading(stopwatch(b))).toBe('3.50');
    expect(stopwatch(resetWatch(b))).toBe(0);
    expect(catchBob(release(b)).released).toBeNull();
  });

  it('counts only complete oscillations, from when the stopwatch started', () => {
    const T = 2;
    let b = startWatch(advance(release(newBench(0)), 700));
    b = advance(b, 700 + 3990);
    expect(counted(b, T)).toBe(1);
    b = advance(b, 700 + 4000);
    expect(counted(b, T)).toBe(2);
  });
});
