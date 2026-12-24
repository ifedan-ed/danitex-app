import { blockTask, prismTask } from '@/features/labs/bench/fixtures';
import {
  airAngle, aim, criticalAngle, deviation, drawn, emergence, incidentPins, inLine, leaving, meets, minimumDeviation, offAt, places, prismShape, rowsOf,
  shares, thetaAt, trace, tracks, truePath, trueSighting, view,
} from '@/features/labs/bench/prism';

// The prism and the semicircular block's rules on the phone, ported from
// web/src/labs/prism.test.ts (vitest to jest) with the same numbers as
// internal/qbank/practical_lab_prism_test.go: the phone, the website and
// the server must agree.

describe('the prism', () => {
  const lab = prismTask().lab!.prism!;
  const tri = lab.triangle!;
  const is = [30, 40, 50, 60, 70];

  it('bends the ray at both faces as the server does (r₁ + r₂ = A, D = i + e − A)', () => {
    expect(emergence(1.5, 30)).toBeCloseTo(77.0958, 3);
    expect(emergence(1.5, 50)).toBeCloseTo(47.2093, 3);
    expect(emergence(1.5, 70)).toBeCloseTo(32.8671, 3);
    expect(deviation(1.5, 50)).toBeCloseTo(50 + 47.2093 - 60, 3);
    expect(minimumDeviation(1.5)).toBeCloseTo(37.1808, 3);
    const iMin = (60 + minimumDeviation(1.5)) / 2;
    expect(emergence(1.5, iMin)).toBeCloseTo(iMin, 9);
    expect(emergence(1.5, 27.5)).toBeNull();
  });

  it('sets the prism apex up with the ray entering at the middle of AB and leaving AC about halfway down', () => {
    const { A, B, C, O } = prismShape(tri);
    expect(C.x - B.x).toBeCloseTo(6, 12);
    expect(Math.hypot(A.x - B.x, A.y - B.y)).toBeCloseTo(6, 12);
    expect(O).toEqual({ x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 });
    // 62% of the way down AC at 30°, 42% at 70° (qbank.PrismExitAlong).
    const along = (i: number) => (truePath(1.5, tri, i)!.E.y - A.y) / (C.y - A.y);
    expect(along(30)).toBeCloseTo(0.6203, 3);
    expect(along(70)).toBeCloseTo(0.4179, 3);
    // P₁ and P₂ are 6 cm apart on the incident ray, at i to the normal.
    const { p1, p2 } = incidentPins(tri, 40);
    expect(Math.hypot(p1.x - p2.x, p1.y - p2.y)).toBeCloseTo(6, 12);
  });

  it('shows a far pin in line only on the emergent ray, and higher up the page further right', () => {
    const s = trueSighting(1.5, tri, is, 50);
    const v = view(1.5, tri, is, 50, s);
    expect(inLine(v.p3) && inLine(v.p4)).toBe(true);
    // One step either way is out of line for P₄, and up the page is to the right.
    expect(view(1.5, tri, is, 50, { ...s, p4: s.p4 + 1 }).p4).toBeGreaterThan(0.025);
    expect(view(1.5, tri, is, 50, { ...s, p4: s.p4 - 1 }).p4).toBeLessThan(-0.025);
    // Every pin stays on the paper.
    for (const i of is) {
      const t = trueSighting(1.5, tri, is, i);
      expect(t.p4).toBeGreaterThan(0);
      expect(t.p4).toBeLessThan(tracks(1.5, tri, is).steps);
    }
  });

  it('draws the rays through the pins where they stand: e and D within a third of a degree when sighted, and D = i + e − A always', () => {
    for (const i of is) {
      const d = drawn(1.5, tri, is, i, trueSighting(1.5, tri, is, i));
      expect(Math.abs(d.e - emergence(1.5, i)!)).toBeLessThan(0.3);
      expect(Math.abs(d.D - deviation(1.5, i)!)).toBeLessThan(0.3);
      expect(d.D).toBeCloseTo(i + d.e - 60, 9);
    }
    // P₄ guessed 10 mm (50 steps) up the page: the drawn ray is turned by
    // about 1.6°, and e and D with it.
    const s = trueSighting(1.5, tri, is, 50);
    const off = drawn(1.5, tri, is, 50, { ...s, p4: s.p4 + 50 });
    expect(Math.abs(off.D - deviation(1.5, 50)!)).toBeGreaterThan(1);
    expect(off.D).toBeCloseTo(50 + off.e - 60, 9);
    // E is on AC, and X where the incident ray produced meets the emergent ray produced back.
    const { A, C } = prismShape(tri);
    const at = drawn(1.5, tri, is, 50, s);
    expect((at.E.x - A.x) / (C.x - A.x)).toBeCloseTo((at.E.y - A.y) / (C.y - A.y), 9);
    const { p3 } = places(1.5, tri, is, s);
    if (!at.X) throw new Error('the sighted rays must cross');
    expect((p3.y - at.X.y) / (p3.x - at.X.x)).toBeCloseTo(Math.tan(((at.e - 30) * Math.PI) / 180), 6);
  });

  it('has no point X when the two lines are parallel', () => {
    const level = drawn(1.5, tri, is, 30, { p3: 50, p4: 50 });
    expect(level.X).toBeNull();
    expect(level.e).toBeCloseTo(30);
    expect(level.D).toBeCloseTo(0);
    expect(Number.isFinite(level.E.x) && Number.isFinite(level.E.y)).toBe(true);
    const changed = drawn(1.5, tri, is, 30, { p3: 50, p4: 51 });
    expect(changed.X).not.toBeNull();
  });

  it('takes the rows from the table', () => {
    expect(rowsOf(prismTask(), lab).map((r) => r.degrees)).toEqual(is);
  });
});

describe('the semicircular block', () => {
  const lab = blockTask().lab!.prism!;

  it('has the server’s critical angle and angle in the air', () => {
    expect(criticalAngle(1.5)).toBeCloseTo(41.8103, 3);
    expect(airAngle(1.5, 30)).toBeCloseTo(48.5904, 3);
    expect(airAngle(1.5, 41.9)).toBeNull();
  });

  it('sends a ray aimed at O straight along the radius, so the angle in the air is the law’s own', () => {
    for (const t of [10, 20, 30, 35, 40]) {
      const r = trace(1.5, 5, t, 0);
      expect(Math.abs(r.P.x)).toBeLessThan(1e-12);
      expect(r.reading).toBeCloseTo(airAngle(1.5, t)!, 9);
      expect(meets(r)).toBe('at');
    }
    // It grazes one step of the turn below where it vanishes, as gen_physlabs.py asserts.
    expect(leaving(trace(1.5, 5, 41.8, 0))).toBe('graze');
    expect(leaving(trace(1.5, 5, 41.9, 0))).toBe('none');
    expect(leaving(trace(1.5, 5, 40.5, 0))).toBe('close');
    expect(leaving(trace(1.5, 5, 30, 0))).toBe('clear');
  });

  it('bends a ray not aimed at O at the curved face: 2.0° off, every angle in the air 3° or more out and C 1.4° early', () => {
    const e = [10, 20, 30, 35, 40].map((t) => trace(1.5, 5, t, 2).reading as number);
    expect(e[0]).toBeCloseTo(18.4431, 3);
    expect(e[4]).toBeCloseTo(82.4030, 3);
    expect(meets(trace(1.5, 5, 30, 2))).toBe('right');
    expect(meets(trace(1.5, 5, 30, -2))).toBe('left');
    expect(trace(1.5, 5, 40.4, 2).reading).not.toBeNull();
    expect(trace(1.5, 5, 40.5, 2).reading).toBeNull();
    // A tenth of a degree off is not "at O".
    expect(meets(trace(1.5, 5, 30, 0.1))).toBe('right');
    expect(offAt(aim.start)).toBeCloseTo(2, 12);
    expect(offAt(aim.zero)).toBe(0);
    expect(thetaAt(118)).toBeCloseTo(41.8, 12);
  });

  it('lets less light out and reflects more as the critical angle comes near, all of it beyond', () => {
    const at = (t: number) => trace(1.5, 5, t, 0).light;
    expect(at(10).back).toBeCloseTo(0.0401, 3);
    expect(at(10).out + at(10).back).toBeCloseTo(1, 12);
    expect(at(30).back).toBeGreaterThan(at(10).back);
    expect(at(41.8).back).toBeGreaterThan(0.85);
    expect(at(42)).toEqual({ out: 0, back: 1 });
    expect(shares(1.5, 1, 1).back).toBeCloseTo(0.04, 12);
  });

  it('takes the rows from the table, the critical angle’s row last', () => {
    expect(rowsOf(blockTask(), lab).map((r) => [r.shown, r.degrees])).toEqual([['10', 10], ['30', 30], ['40', 40], ['C', null]]);
  });
});
