import { springTask } from '@/features/labs/bench/fixtures';
import { counted, leavesAt, letGo, loadsOf, newRun, passTime, period, pullN, restAt, slottedFor, start, staticCm, stiffness, stop, stopwatch, tick,
  timesAbout } from '@/features/labs/bench/spring';

// The loaded spring's rules on the phone, ported from
// web/src/labs/spring.test.ts with the same numbers as
// internal/qbank/practical_lab_spring_test.go: the phone, the website and
// the server must agree.

describe('the loaded spring', () => {
  const lab = springTask().lab!.spring_oscillation!;
  const T50 = period(20, 0.05, 0.036);

  it('oscillates with the period the server gives (2π√((m + s/3)/k))', () => {
    expect(T50).toBeCloseTo(0.34983295238371703, 12);
    expect(period(20, 0.15, 0.036)).toBeCloseTo(2 * Math.PI * 0.09, 12);
    expect(period(20, 0.3, 0.036)).toBeCloseTo(0.7847695933380548, 12);
    // T² against m cuts the m axis at −s/3.
    const [a, b] = [period(20, 0.1, 0.036) ** 2, period(20, 0.3, 0.036) ** 2];
    expect(0.1 - a / ((b - a) / 0.2)).toBeCloseTo(-0.012, 12);
  });

  it('hangs mg/k down; a pull deeper than that throws the hanger off at the top of its first swing', () => {
    expect(staticCm(lab, 0.05, 20)).toBeCloseTo(2.45, 12);
    expect(restAt(lab, 0.05, 20)).toBeCloseTo(10.45, 12);
    expect(leavesAt(2.0, 2.45, T50)).toBeNull();
    const off = leavesAt(2.5, 2.45, T50) as number;
    // Slack just before the top of the swing, half a period after release.
    expect(off).toBeGreaterThan(T50 / 4);
    expect(off).toBeLessThan(T50 / 2);
    expect(off).toBeCloseTo((T50 / (2 * Math.PI)) * Math.acos(-0.98), 12);
  });

  it('is softer for good once pulled past its elastic limit', () => {
    expect(stiffness(lab, 3.9)).toBe(20);
    // 0.300 kg pulled 8 cm: 2.94 + 1.60 = 4.54 N, 0.54 N past the 4.0 N limit.
    const most = pullN(lab, 0.3, 20, 8);
    expect(most).toBeCloseTo(4.54, 12);
    expect(stiffness(lab, most)).toBeCloseTo(20 / 1.135, 12);
    // 2 cm on every load stays inside it.
    for (const m of [0.05, 0.1, 0.15, 0.2, 0.25, 0.3]) expect(pullN(lab, m, 20, 2)).toBeLessThan(4);
  });

  it('passes a pin at the rest position going down three quarters of a period after release, and once a period after that', () => {
    expect(passTime(2, 0, T50, 0)).toBeCloseTo(0.75 * T50, 9);
    expect(passTime(2, 0, T50, 19)).toBeCloseTo(19.75 * T50, 9);
    // A pin 1 cm below the rest position is passed later in the fall; one 3 cm below, never.
    expect(passTime(2, 1, T50, 0)!).toBeGreaterThan(0.75 * T50);
    expect(passTime(2, 3, T50, 0)).toBeNull();
  });

  it('counts the pass the watch is started on as zero, and a watch started at release from the first pass', () => {
    const passes = (from: number, to: number) => {
      let r = tick(letGo(newRun(0)), 0);
      r = start(tick(r, from * 1000));
      r = stop(tick(r, to * 1000));
      return { n: counted(r, 2, 0, T50), t: stopwatch(r), r };
    };
    // Started a hair late or early for the pass at ¾T, stopped on the twentieth after it.
    expect(passes(0.75 * T50 + 0.02, 20.75 * T50 + 0.001).n).toBe(20);
    expect(passes(0.75 * T50 - 0.02, 20.75 * T50 + 0.001).n).toBe(20);
    // Started at release: the first pass is one, and the twentieth comes 19¾ periods in.
    const atRelease = passes(0, 19.75 * T50 + 0.001);
    expect(atRelease.n).toBe(20);
    expect(atRelease.t).toBeCloseTo(19.75 * T50 + 0.001, 9);
    // A time within one oscillation of 20 is a time to record (and to be marked); after five, not.
    expect(timesAbout(atRelease.r, T50, 20)).toBe(true);
    expect(timesAbout(passes(0.75 * T50, 19.75 * T50).r, T50, 20)).toBe(true);
    expect(timesAbout(passes(0, 5 * T50).r, T50, 20)).toBe(false);
  });

  it('reads the loads off the table, the hanger and its slotted masses', () => {
    const loads = loadsOf(springTask(), lab);
    expect(loads.map((l) => l.kg)).toEqual([0.05, 0.1, 0.15, 0.2, 0.25, 0.3]);
    expect(loads.map((l) => slottedFor(lab, l.kg))).toEqual([0, 1, 2, 3, 4, 5]);
  });
});
