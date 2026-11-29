// Ported from web/src/labs/graphPaper.test.ts (vitest to jest); the bench's
// logic is the website's own, copied into features/labs/bench.
import { along, curve, fit, heightAt, inDegrees, ordered, rules, sortInto, tableValues, tangentEdge, through, triangle, type PaperGraph } from '@/features/labs/bench/graphPaper';

const f = (x: number) => x * x - 2 * x - 4;
const plotted = [-3, -2, -1, 0, 1, 2, 3, 4, 5].map((x) => ({ x, y: f(x) }));

// Where a drawn curve (or any function sampled finely) changes sign.
function zeros(c: { x: number; y: number }[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < c.length; i += 1) {
    const a = c[i - 1]!;
    const b = c[i]!;
    if (a.y === 0 || a.y * b.y < 0) out.push(a.x + ((b.x - a.x) * -a.y) / (b.y - a.y));
  }
  return out;
}

describe('the graph paper', () => {
  it('draws no curve through fewer than three points', () => {
    expect(curve([])).toEqual([]);
    expect(curve(plotted.slice(0, 2))).toEqual([]);
  });

  it('passes through every plotted point, in order of x, whatever order they were plotted in', () => {
    const c = curve([...plotted].reverse(), 4);
    for (const p of plotted) expect(c.some((q) => Math.abs(q.x - p.x) < 1e-9 && Math.abs(q.y - p.y) < 1e-9)).toBe(true);
    expect(c.map((q) => q.x)).toEqual([...c.map((q) => q.x)].sort((a, b) => a - b));
    expect(ordered([{ x: 1, y: 9 }, { x: 0, y: 0 }, { x: 1, y: -5 }])).toEqual([{ x: 0, y: 0 }, { x: 1, y: -5 }]);
  });

  it('crosses the axis where the quadratic’s roots are, near enough to read to one decimal place', () => {
    const c = curve(plotted, 40);
    const crossings = zeros(c);
    expect(crossings).toHaveLength(2);
    expect(crossings[0]).toBeCloseTo(1 - Math.sqrt(5), 1);
    expect(crossings[1]).toBeCloseTo(1 + Math.sqrt(5), 1);
    // The lowest point of the curve is the turning point (1, -5).
    const low = c.reduce((m, q) => (q.y < m.y ? q : m));
    expect(low.x).toBeCloseTo(1, 1);
    expect(low.y).toBeCloseTo(-5, 1);
  });

  it('draws a quadratic’s points as the parabola itself, to its last square', () => {
    // Not-a-knot ends: every drawn point is on y = x² − 2x − 4, the end
    // squares too, where a natural spline straightens off it.
    for (const q of curve(plotted, 10)) expect(q.y).toBeCloseTo(f(q.x), 9);
    // Three points are the parabola through them.
    for (const q of curve([{ x: 0, y: -4 }, { x: 1, y: -5 }, { x: 3, y: -1 }], 8)) expect(q.y).toBeCloseTo(f(q.x), 9);
  });

  it('draws a sine’s points every 30° within a hair of the sine', () => {
    const sin = [0, 0.5, 0.87, 1, 0.87, 0.5, 0, -0.5, -0.87, -1, -0.87, -0.5, 0].map((y, i) => ({ x: i * 30, y }));
    const c = curve(sin, 30);
    for (const q of c) expect(Math.abs(q.y - Math.sin((q.x * Math.PI) / 180))).toBeLessThan(0.02);
    // sin x = 0.6, read off the drawn curve, within a degree of the truth.
    const at = zeros(c.map((q) => ({ x: q.x, y: q.y - 0.6 })));
    expect(at[0]).toBeCloseTo(36.87, -0.3);
    expect(at[1]).toBeCloseTo(143.13, -0.3);
  });

  it('bends towards a point plotted wrongly, so a slip in the table shows', () => {
    const wrong = plotted.map((p) => (p.x === 2 ? { x: 2, y: 4 } : p));
    const c = curve(wrong, 4);
    expect(c.find((q) => Math.abs(q.x - 2) < 1e-9)?.y).toBeCloseTo(4, 9);
  });

  it('rules the paper in small squares with every fifth and tenth line heavier', () => {
    const x = rules(-3, 5, 0.1);
    expect(x).toHaveLength(81);
    expect(x.filter((r) => r.weight === 'big').map((r) => r.value)).toEqual([-3, -2, -1, 0, 1, 2, 3, 4, 5]);
    const y = rules(-6, 12, 0.2);
    expect(y).toHaveLength(91);
    expect(y.filter((r) => r.weight === 'big').map((r) => r.value)).toEqual([-6, -4, -2, 0, 2, 4, 6, 8, 10, 12]);
    expect(y.filter((r) => r.weight === 'mid')).toHaveLength(9);
  });

  it('rules a sheet in degrees as WAEC papers do: big squares at 30° (or 45°)', () => {
    expect(inDegrees('°')).toBe(true);
    expect(inDegrees(undefined)).toBe(false);
    const by30 = rules(0, 360, 3);
    expect(by30).toHaveLength(121);
    expect(by30.filter((r) => r.weight === 'big').map((r) => r.value)).toEqual([0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360]);
    expect(rules(0, 360, 4.5).filter((r) => r.weight === 'big').map((r) => r.value)).toEqual([0, 45, 90, 135, 180, 225, 270, 315, 360]);
    expect(rules(-1.2, 1.2, 0.05).filter((r) => r.weight === 'big').map((r) => r.value)).toEqual([-1, -0.5, 0, 0.5, 1]);
  });
});

describe('a ruled line', () => {
  const line = (x: number) => (5 - 3 * x) / 2;
  const pts = [-3, -2, -1, 0, 1, 2, 3, 4].map((x) => ({ x, y: line(x) }));

  it('is the line through points that are right, its gradient and intercepts as the relation has them', () => {
    const e = fit(pts)!;
    expect(e.m).toBeCloseTo(-1.5, 12);
    expect(e.c).toBeCloseTo(2.5, 12);
    expect(-e.c / e.m).toBeCloseTo(5 / 3, 12);
    expect(fit([{ x: 1, y: 1 }])).toBeNull();
    expect(fit([{ x: 1, y: 1 }, { x: 1, y: 3 }])).toBeNull();
  });

  it('tilts towards a point plotted wrongly, which then sits off it', () => {
    const e = fit(pts.map((p) => (p.x === 2 ? { x: 2, y: 1.5 } : p)))!;
    expect(e.m).not.toBeCloseTo(-1.5, 3);
    expect(Math.abs(along(e, 2) - 1.5)).toBeGreaterThan(0.5);
  });

  it('is ruled through any two points the learner picks, or stands upright through two above each other', () => {
    expect(through({ x: 0, y: 1 }, { x: 2, y: 5 })).toEqual({ m: 2, c: 1 });
    expect(through({ x: 2, y: 1 }, { x: 2, y: 5 })).toBeNull();
  });

  it('carries a triangle whose run and rise are the line’s', () => {
    const [a, b, c] = triangle({ m: -1.5, c: 2.5 }, -1, 4);
    expect(a).toEqual({ x: -1, y: 4 });
    expect(b).toEqual({ x: 3, y: 4 });
    expect(c).toEqual({ x: 3, y: -2 });
    expect((c.y - b.y) / (b.x - a.x)).toBe(-1.5);
  });
});

describe('a tangent ruler', () => {
  const q = (x: number) => 2 * x * x - 3 * x - 5;
  const drawn = curve([-3, -2, -1, 0, 1, 2, 3, 4].map((x) => ({ x, y: q(x) })), 40);

  it('touches the drawn curve where it is set, and turns on the page, not in the function’s units', () => {
    const level = tangentEdge(drawn, 2, 0, 0.1, 0.5)!;
    expect(level.m).toBe(0);
    expect(along(level, 2)).toBeCloseTo(q(2), 6);
    // 45° on the page is one small square up for one across: 0.5 / 0.1 = 5.
    const turned = tangentEdge(drawn, 2, 45, 0.1, 0.5)!;
    expect(turned.m).toBeCloseTo(5, 9);
    expect(along(turned, 2)).toBeCloseTo(q(2), 6);
    // Off the curve's ends there is nothing to touch.
    expect(tangentEdge(drawn, 9, 0, 0.1, 0.5)).toBeNull();
  });

  it('meets the curve only at the point when turned to the true gradient there, and cuts it when turned too far', () => {
    // dy/dx = 4x − 3 = 5 at x = 2: the turn that makes it, on this sheet.
    const right = Math.atan(5 * (0.1 / 0.5)) * (180 / Math.PI);
    const gaps = (turn: number) => {
      const e = tangentEdge(drawn, 2, turn, 0.1, 0.5)!;
      return [1.6, 1.8, 2.2, 2.4].map((x) => heightAt(drawn, x)! - along(e, x));
    };
    // The curve stays on one side (above) of the true tangent...
    expect(gaps(right).every((g) => g > 0)).toBe(true);
    // ...and a tangent turned too far crosses it.
    expect(gaps(right + 10).some((g) => g < 0)).toBe(true);
  });
});

describe('several graphs on one sheet', () => {
  const graphs: PaperGraph[] = [{ label: '$y = 2x^2 - 3x - 5$', column: 1, join: 'curve' }, { label: '$y = 2x + 1$', column: 2, join: 'line' }];
  const given = [['-3', '22', '-5'], ['-2', '', ''], ['-1', '', ''], ['0', '-5', ''], ['1', '', ''], ['2', '', ''], ['3', '', ''], ['4', '15', '9']];
  const typed = [['', '', ''], ['', '9', '-3'], ['', '0', '-1'], ['', '', '1'], ['', '-6', '3'], ['', '-3', '5'], ['', '4', '7'], ['', '', '']];

  it('reads each graph’s values from the given cells and the learner’s own', () => {
    expect(tableValues(graphs[1]!, given, typed)).toEqual([-3, -2, -1, 0, 1, 2, 3, 4].map((x) => ({ x, y: 2 * x + 1 })));
    expect(tableValues(graphs[0]!, given, typed).map((p) => p.y)).toEqual([22, 9, 0, -5, -6, -3, 4, 15]);
    // Rows the learner has not filled give nothing.
    expect(tableValues(graphs[0]!, given, [])).toHaveLength(3);
  });

  it('sorts the learner’s points into the graph each was plotted for, whatever order they were plotted in', () => {
    const pts = [...[-3, -2, -1, 0, 1, 2, 3, 4].map((x) => ({ x, y: 2 * x * x - 3 * x - 5 })), ...[-3, -2, -1, 0, 1, 2, 3, 4].map((x) => ({ x, y: 2 * x + 1 }))]
      .sort((a, b) => a.y - b.y);
    const [quad, line] = sortInto(graphs, given, typed, pts);
    expect(ordered(quad!).map((p) => p.y)).toEqual([22, 9, 0, -5, -6, -3, 4, 15]);
    expect(ordered(line!).map((p) => p.y)).toEqual([-5, -3, -1, 1, 3, 5, 7, 9]);
  });

  it('keeps a point plotted from a slip with the graph it was meant for, and hands a point between rows to the nearer', () => {
    const [quad, line] = sortInto(graphs, given, typed, [{ x: 2, y: -2 }, { x: 0.5, y: 2 }, { x: 0.5, y: -6 }]);
    expect(quad).toEqual([{ x: 2, y: -2 }, { x: 0.5, y: -6 }]);
    expect(line).toEqual([{ x: 0.5, y: 2 }]);
  });

  it('gives a point where two graphs meet to the one with no point there yet', () => {
    const sc: PaperGraph[] = [{ label: 'sin', column: 1, join: 'curve' }, { label: 'cos', column: 2, join: 'curve' }];
    const rows = [['0', '0', '1'], ['45', '0.71', '0.71'], ['90', '1', '0']];
    const [s, c] = sortInto(sc, rows, [], [{ x: 45, y: 0.71 }, { x: 45, y: 0.71 }]);
    expect(s).toHaveLength(1);
    expect(c).toHaveLength(1);
  });

  it('puts every point on the first graph while the table holds nothing for any', () => {
    const [a, b] = sortInto(graphs, [['0', '', '']], [], [{ x: 0, y: 1 }]);
    expect(a).toEqual([{ x: 0, y: 1 }]);
    expect(b).toEqual([]);
  });
});
