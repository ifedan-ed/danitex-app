// The calorimetry bench's rules on the phone, ported from
// web/src/labs/calorimetry.test.ts with the same numbers as
// internal/qbank/practical_lab_calorimetry_test.go: the phone, the website
// and the server must agree.
import { calorimetryTask } from '@/features/labs/bench/fixtures';
import { addIce, advance, balance, carried, emptied, happening, heaterReading, iceLowest, lift, lower, minutesOf, mixturePeak, newBench, pour,
  startWatch, stopwatch, thermometer, trialsOf, type Bench } from '@/features/labs/bench/calorimetry';

const mixtures = calorimetryTask('mixtures').lab!.calorimetry!;
const ice = calorimetryTask('ice').lab!.calorimetry!;
const electrical = calorimetryTask('electrical').lab!.calorimetry!;

describe('the calorimetry bench', () => {
  it('works the careful runs to the server’s numbers', () => {
    expect(mixturePeak(mixtures, 80)).toBeCloseTo(40.50057712292197, 9);
    expect(mixturePeak(mixtures, 100)).toBeCloseTo(38.48621662720351, 9);
    expect(mixturePeak(mixtures, 120)).toBeCloseTo(37.03166237067953, 9);
    expect(iceLowest(ice)).toBeCloseTo(18.080585096748298, 9);
    expect(heaterReading(electrical, 0)).toBe(27);
    expect(heaterReading(electrical, 60)).toBeCloseTo(29.1577317430952, 9);
    expect(heaterReading(electrical, 120)).toBeCloseTo(32.24252066970476, 9);
    expect(heaterReading(electrical, 600)).toBeCloseTo(56.491080680904936, 9);
    expect(carried(100, 28, 10)).toBeCloseTo(28 + 72 * Math.exp(-0.12), 12);
  });

  // The bench worked by hand, its clock run from the wall: the same peak as
  // the careful run when the block is carried in two seconds.
  const run = (b: Bench, from: number, seconds: number, lab = mixtures) => advance(lab, b, from + seconds * 1000);
  const mixed = (carry: number, set: (b: Bench) => Bench = (b) => b) => {
    let b = set({ ...pour(mixtures, newBench(mixtures, 0), 80), place: 'jacket', lid: true, stir: true });
    b = run(b, 0, 30);
    b = lift(b, 30_000);
    b = run(b, 30_000, carry);
    b = lower(mixtures, b, (30 + carry) * 1000).bench;
    b = { ...set(b), lid: true };
    let best = 0;
    for (let s = 1; s <= 300; s += 1) {
      b = run(b, (30 + carry + s - 1) * 1000, 1);
      best = Math.max(best, thermometer(mixtures, b));
    }
    return { best, b };
  };

  it('reaches the careful peak at the bench, and less after a slow carry or with no stirring', () => {
    const { best, b } = mixed(2);
    // The water stood thirty seconds first, and lost nothing at room temperature.
    expect(best).toBeCloseTo(mixturePeak(mixtures, 80), 2);
    expect(happening(mixtures, b).highest).toBe(true);
    expect(best - mixed(10).best).toBeGreaterThan(0.8);
    // Unstirred, two minutes in, the bulb still reads cooler water.
    let still: Bench = { ...pour(mixtures, newBench(mixtures, 0), 80), place: 'jacket', lid: true };
    still = lower(mixtures, lift(still, 0), 2000).bench;
    still = advance(mixtures, still, 120_000);
    expect(mixturePeak(mixtures, 80) - thermometer(mixtures, still)).toBeGreaterThan(2);
  });

  it('weighs the calorimeter and all in it, and empties it for the next trial', () => {
    let b: Bench = { ...newBench(mixtures, 0), place: 'balance' };
    expect(balance(mixtures, b)).toBe(50);
    b = pour(mixtures, b, 80);
    expect(balance(mixtures, b)).toBe(130);
    b = emptied(lower(mixtures, lift(b, 0), 1500).bench);
    expect(b.block).toBe('boiling');
    expect(b.pot).toBeNull();
    expect(trialsOf(calorimetryTask('mixtures'), mixtures.mixtures!).map((t) => t.grams)).toEqual([80, 100, 120]);
  });

  it('cools the warm water to the careful lowest with dried ice, and lower with wet ice that weighs more', () => {
    const melt = (dry: boolean) => {
      let b: Bench = { ...pour(ice, newBench(ice, 0), 100.4), place: 'jacket', lid: true, stir: true };
      // The thermometer comes up from the room's temperature to the water's in its own time.
      expect(thermometer(ice, b)).toBe(28);
      b = { ...b, pot: { ...b.pot!, thermo: 38 } };
      let low = 99;
      for (let i = 0; i < 4; i += 1) {
        b = addIce(ice, { ...b, dried: dry }).bench;
        b = advance(ice, b, (i + 1) * 10_000);
      }
      for (let s = 40; s < 600; s += 1) {
        b = advance(ice, b, s * 1000);
        low = Math.min(low, thermometer(ice, b));
      }
      return { low, b };
    };
    const dry = melt(true);
    expect(dry.low).toBeCloseTo(iceLowest(ice), 2);
    expect(happening(ice, dry.b)).toMatchObject({ melted: true, lowest: true });
    expect(balance(ice, { ...dry.b, place: 'balance' })).toBeCloseTo(62.4 + 100.4 + 21.8, 9);
    const wet = melt(false);
    expect(dry.low - wet.low).toBeGreaterThan(0.25);
    expect(balance(ice, { ...wet.b, place: 'balance' })).toBeCloseTo(62.4 + 100.4 + 21.8 + 2.4, 9);
  });

  it('heats the block from the switch, and runs the stopwatch on the bench’s time', () => {
    let b: Bench = { ...newBench(electrical, 0), oil: true, lagged: true, on: true };
    b = startWatch(b);
    b = advance(electrical, b, 60_000);
    expect(stopwatch(b)).toBeCloseTo(60, 9);
    expect(thermometer(electrical, b)).toBeCloseTo(heaterReading(electrical, 60), 6);
    // Paused, nothing moves; at 10× a minute passes in six seconds.
    const paused = advance(electrical, { ...b, paused: true }, 120_000);
    expect(stopwatch(paused)).toBeCloseTo(60, 9);
    const fast = advance(electrical, { ...b, speed: 10 }, 66_000);
    expect(stopwatch(fast)).toBeCloseTo(120, 6);
    expect(thermometer(electrical, fast)).toBeCloseTo(heaterReading(electrical, 120), 6);
    expect(minutesOf(calorimetryTask('electrical'), electrical.electrical!).map((m) => m.minutes)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
});
