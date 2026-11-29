// Ported from web/src/photosynthesis/rate.test.ts (vitest to jest); keep the two in step.
import { activity, air, compensation, curve, explain, limiting, limits, optimum, rate, ranges, respiration, shares, type Conditions } from '@/features/labs/photosynthesis/rate';

// The limiting-factor model against what every Biology textbook's graphs
// show: the rate rises with light and levels off; the level is set by
// CO₂ and temperature; in dim light warmth makes no difference; above the
// optimum the rate falls steeply; and the factor named as limiting is the
// one whose increase raises the rate.

const at = (light: number, co2: number, temp: number): Conditions => ({ light, co2, temp });

describe('the rate of photosynthesis', () => {
  it('is zero without light, without CO₂, and when the enzymes are destroyed', () => {
    expect(rate(at(0, air, 25))).toBe(0);
    expect(rate(at(80, 0, 25))).toBe(0);
    expect(rate(at(80, 0.1, 50))).toBeLessThan(6);
  });

  it('rises in proportion to light in dim light, then levels off: the plateau', () => {
    const c = at(0, air, 25);
    const r = (light: number) => rate({ ...c, light });
    // The first part of the curve is a straight line through the origin.
    expect(r(4) / r(2)).toBeCloseTo(2, 1);
    expect(r(8) / r(4)).toBeCloseTo(2, 1);
    // Never falls as the light rises.
    const pts = curve(c, 'light').map((p) => p.rate);
    pts.slice(1).forEach((v, i) => expect(v).toBeGreaterThanOrEqual(pts[i]!));
    // The plateau: from 60% to full sun the rate changes by under 2%.
    expect(r(100) / r(60)).toBeLessThan(1.02);
    // And it is well below the enzymes' best: in air, CO₂ holds it down.
    expect(r(100)).toBeGreaterThan(30);
    expect(r(100)).toBeLessThan(40);
  });

  it('reaches a higher plateau with more CO₂, until the enzymes cap it', () => {
    const plateau = (co2: number) => rate(at(100, co2, 30));
    expect(plateau(0.08)).toBeGreaterThan(plateau(0.04) * 1.6);
    expect(plateau(0.12)).toBeGreaterThan(plateau(0.08));
    // From 0.15% to 0.2% hardly any gain: the rate is near the cap.
    expect(plateau(0.2) / plateau(0.15)).toBeLessThan(1.1);
  });

  it('rises with CO₂ and levels off, as the CO₂ curve in the books', () => {
    const pts = curve(at(100, air, 30), 'co2').map((p) => p.rate);
    pts.slice(1).forEach((v, i) => expect(v).toBeGreaterThanOrEqual(pts[i]!));
    expect(pts[pts.length - 1]! - pts[pts.length - 11]!).toBeLessThan(2);
  });

  it('has an optimum temperature near 33 °C and falls steeply above it', () => {
    expect(optimum).toBeGreaterThan(30);
    expect(optimum).toBeLessThan(35);
    expect(activity(optimum)).toBeCloseTo(1, 6);
    // Q10 of about 2 in the cool: 10 °C warmer, about twice as fast.
    expect(activity(20) / activity(10)).toBeGreaterThan(1.9);
    expect(activity(20) / activity(10)).toBeLessThan(2.05);
    // Steeper on the hot side than on the cold.
    expect(activity(optimum + 10)).toBeLessThan(activity(optimum - 10));
    expect(activity(50)).toBeLessThan(0.08);
    // The rate in bright light and plenty of CO₂ peaks at the optimum.
    const pts = curve(at(100, 0.2, 25), 'temp', 501);
    const best = pts.reduce((a, b) => (b.rate > a.rate ? b : a));
    expect(Math.abs(best.x - optimum)).toBeLessThan(0.3);
  });

  it('is hardly changed by warmth in dim light, but much changed in bright light', () => {
    const dim = rate(at(10, air, 30)) / rate(at(10, air, 20));
    const bright = rate(at(100, 0.2, 30)) / rate(at(100, 0.2, 20));
    expect(dim).toBeLessThan(1.03);
    expect(bright).toBeGreaterThan(1.5);
  });

  it('is never above the smallest of the three limits', () => {
    for (const light of [5, 30, 100]) for (const co2 of [0.01, 0.04, 0.2]) for (const temp of [5, 25, 45]) {
      const c = at(light, co2, temp);
      const l = limits(c);
      expect(rate(c)).toBeLessThanOrEqual(Math.min(l.light, l.co2, l.temp) + 1e-9);
    }
  });
});

describe('the limiting factor', () => {
  it('is light in dim light', () => {
    expect(limiting(at(10, air, 25))).toEqual({ factor: 'light', with: null, temp: null });
  });

  it('is CO₂ on the plateau in ordinary air', () => {
    expect(limiting(at(100, air, 25)).factor).toBe('co2');
  });

  it('is temperature, cold, with plenty of light and CO₂ on a cool morning', () => {
    expect(limiting(at(100, 0.15, 12))).toEqual({ factor: 'temp', with: null, temp: 'cold' });
  });

  it('is temperature, hot, above the optimum, even in bright light and rich CO₂', () => {
    expect(limiting(at(100, 0.15, 46))).toMatchObject({ factor: 'temp', temp: 'hot' });
  });

  it('is shared at the bend, where the light and CO₂ limits are equal', () => {
    const l = limiting(at(30, air, 25));
    expect([l.factor, l.with].sort()).toEqual(['co2', 'light']);
  });

  it('has shares that add up to 1', () => {
    for (const c of [at(10, air, 25), at(30, air, 25), at(100, 0.15, 12), at(70, 0.1, 40)]) {
      const s = shares(c);
      expect(s.light + s.co2 + s.temp).toBeCloseTo(1, 9);
    }
  });

  it('is the factor whose increase raises the rate; raising the others does not', () => {
    // Three conditions, each limited by a different factor.
    const cases: [Conditions, keyof Conditions][] = [[at(10, air, 25), 'light'], [at(100, air, 25), 'co2'], [at(100, 0.2, 12), 'temp']];
    const step: Record<keyof Conditions, number> = { light: 10, co2: 0.02, temp: 5 };
    for (const [c, f] of cases) {
      expect(limiting(c).factor).toBe(f);
      const gain = (g: keyof Conditions) => rate({ ...c, [g]: c[g] + step[g] }) / rate(c) - 1;
      expect(gain(f)).toBeGreaterThan(0.1);
      for (const g of ['light', 'co2', 'temp'] as const) if (g !== f) expect(gain(g)).toBeLessThan(0.03);
    }
  });

  it('colours the light curve: light first, then the factor that sets the plateau', () => {
    const pts = curve(at(0, air, 25), 'light');
    expect(pts[5]!.limiting).toBe('light');
    expect(pts[100]!.limiting).toBe('co2');
    // It changes once only, at the bend.
    const changes = pts.slice(1).filter((p, i) => p.limiting !== pts[i]!.limiting).length;
    expect(changes).toBe(1);
  });

  it('is explained in words that name it and say what would raise the rate', () => {
    expect(explain(at(10, air, 25))).toMatch(/^Light is limiting.*More light would raise the rate/);
    expect(explain(at(100, air, 25))).toMatch(/^Carbon\(IV\) oxide is limiting/);
    expect(explain(at(100, 0.2, 46))).toMatch(/denatured/);
    expect(explain(at(0, air, 25))).toMatch(/no light/);
  });
});

describe('respiration and the compensation point', () => {
  it('respires day and night, faster when warm', () => {
    expect(respiration(25)).toBeCloseTo(5, 1);
    expect(respiration(35) / respiration(25)).toBeGreaterThan(1.8);
  });

  it('finds the light at which photosynthesis just balances respiration', () => {
    const c = { co2: air, temp: 25 };
    const point = compensation(c)!;
    expect(point).toBeGreaterThan(2);
    expect(point).toBeLessThan(8);
    expect(rate({ ...c, light: point })).toBeCloseTo(respiration(25), 3);
    // Warmer: respiration is faster, so more light is needed to balance it.
    expect(compensation({ co2: air, temp: 35 })!).toBeGreaterThan(point);
  });

  it('has no compensation point when the plant can never make up for its respiration', () => {
    expect(compensation({ co2: 0.002, temp: 25 })).toBeNull();
  });

  it('keeps every slider within its range', () => {
    expect(ranges.light).toEqual({ min: 0, max: 100, step: 1 });
    expect(ranges.co2.max).toBeGreaterThan(air * 4);
  });
});
