// Copied from web/src/labs/graphPaper.ts; keep the two in step.
// The graph paper's rules, apart from React (docs/labs-and-atlas.md): how
// a learner's plotted points are sorted into the sheet's graphs and joined
// (a smooth curve as a careful hand draws it, or a line ruled through
// them), and the geometry of the tools laid on the paper. The paper
// computes nothing about the functions: it only joins the points the
// learner plotted, so a wrong point bends the curve or tilts the line, and
// every tool sits where the learner put it.

import type { Practical as PublicPractical } from '@/api/prep';
type Point = { x: number; y: number };

export type GraphPaperLab = NonNullable<NonNullable<PublicPractical['lab']>['graph_paper']>;
export type PaperGraph = NonNullable<GraphPaperLab['graphs']>[number];

// The points in order of x, one per x (the last plotted wins).
export function ordered(points: readonly Point[]): Point[] {
  const byX = new Map<number, Point>();
  for (const p of points) byX.set(p.x, p);
  return [...byX.values()].sort((a, b) => a.x - b.x);
}

// Solves A m = b by elimination with partial pivoting. The systems here are
// a spline's, one row per plotted point (fifty at most), so a dense solve
// is quick and keeps the not-a-knot rows, which are not tridiagonal, plain.
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  for (let c = 0; c < n; c += 1) {
    let piv = c;
    for (let k = c + 1; k < n; k += 1) if (Math.abs(A[k]![c]!) > Math.abs(A[piv]![c]!)) piv = k;
    [A[c], A[piv]] = [A[piv]!, A[c]!];
    [b[c], b[piv]] = [b[piv]!, b[c]!];
    for (let k = c + 1; k < n; k += 1) {
      const f = A[k]![c]! / A[c]![c]!;
      if (f === 0) continue;
      for (let j = c; j < n; j += 1) A[k]![j]! -= f * A[c]![j]!;
      b[k]! -= f * b[c]!;
    }
  }
  const m = new Array<number>(n).fill(0);
  for (let c = n - 1; c >= 0; c -= 1) {
    let s = b[c]!;
    for (let j = c + 1; j < n; j += 1) s -= A[c]![j]! * m[j]!;
    m[c] = s / A[c]![c]!;
  }
  return m;
}

// A smooth curve through the points: a cubic spline that passes through
// every point with no kink, as a free-hand curve should. Its ends are
// "not-a-knot" (the first two pieces are one cubic, and so are the last
// two), not "natural" (straightened at the ends): a natural spline pulls a
// quadratic's end squares off the parabola, which moved a root or a
// crossing read there, while not-a-knot draws a quadratic's points as the
// parabola itself and a sine's within a hair of it. Three points make the
// parabola through them; fewer make no curve. `per` is how many pieces
// each gap between two points is drawn in.
export function curve(points: readonly Point[], per = 16): Point[] {
  const p = ordered(points);
  const n = p.length;
  if (n < 3) return [];
  const x = p.map((q) => q.x);
  const y = p.map((q) => q.y);
  const h = x.slice(1).map((v, i) => v - x[i]!);
  let m: number[];
  if (n === 3) {
    const a = ((y[2]! - y[1]!) / h[1]! - (y[1]! - y[0]!) / h[0]!) / (h[0]! + h[1]!);
    m = [2 * a, 2 * a, 2 * a];
  } else {
    // Second derivatives m: the continuity rows inside, and at each end the
    // third derivative made continuous across the first (last) knot.
    const A = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const b = new Array<number>(n).fill(0);
    A[0]![0] = h[1]!; A[0]![1] = -(h[0]! + h[1]!); A[0]![2] = h[0]!;
    A[n - 1]![n - 3] = h[n - 2]!; A[n - 1]![n - 2] = -(h[n - 3]! + h[n - 2]!); A[n - 1]![n - 1] = h[n - 3]!;
    for (let i = 1; i < n - 1; i += 1) {
      A[i]![i - 1] = h[i - 1]!; A[i]![i] = 2 * (h[i - 1]! + h[i]!); A[i]![i + 1] = h[i]!;
      b[i] = 6 * ((y[i + 1]! - y[i]!) / h[i]! - (y[i]! - y[i - 1]!) / h[i - 1]!);
    }
    m = solve(A, b);
  }
  const out: Point[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    const hi = h[i]!;
    for (let k = 0; k < per; k += 1) {
      const t = x[i]! + (hi * k) / per;
      const da = t - x[i]!;
      const db = x[i + 1]! - t;
      out.push({ x: t, y: (m[i]! * db ** 3 + m[i + 1]! * da ** 3) / (6 * hi) + (y[i]! / hi - (m[i]! * hi) / 6) * db + (y[i + 1]! / hi - (m[i + 1]! * hi) / 6) * da });
    }
  }
  out.push(p[n - 1]!);
  return out;
}

// A straight line y = m x + c, as the paper holds a ruled edge.
export interface Edge { m: number; c: number }
export const along = (e: Edge, x: number) => e.m * x + e.c;

// The line a student rules through their points: the best fit by least
// squares, so points that are right give the exact line and one that is
// wrong tilts it a little and sits off it, as on paper. Fewer than two
// points at different x make no line.
export function fit(points: readonly Point[]): Edge | null {
  const p = ordered(points);
  if (p.length < 2) return null;
  const n = p.length;
  const mx = p.reduce((s, q) => s + q.x, 0) / n;
  const my = p.reduce((s, q) => s + q.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const q of p) {
    sxx += (q.x - mx) ** 2;
    sxy += (q.x - mx) * (q.y - my);
  }
  if (sxx === 0) return null;
  const m = sxy / sxx;
  return { m, c: my - m * mx };
}

// The line through two points the learner picked, or null when they are
// one above the other (a vertical edge has no y = mx + c; the bench draws
// it as it is, and no triangle can ride on it).
export function through(a: Point, b: Point): Edge | null {
  if (a.x === b.x) return null;
  const m = (b.y - a.y) / (b.x - a.x);
  return { m, c: a.y - m * a.x };
}

// The height of a drawn curve (its points in order of x) at x, between the
// two drawn points either side; null off its ends.
export function heightAt(drawn: readonly Point[], x: number): number | null {
  if (drawn.length < 2 || x < drawn[0]!.x || x > drawn[drawn.length - 1]!.x) return null;
  let i = 1;
  while (i < drawn.length - 1 && drawn[i]!.x < x) i += 1;
  const a = drawn[i - 1]!;
  const b = drawn[i]!;
  return b.x === a.x ? b.y : a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
}

// The values the table gives a graph's column, in each row with a number
// for x and for it: a cell the practical gives as it is, else the
// learner's own entry.
export function tableValues(graph: PaperGraph, given: readonly (readonly string[] | null)[], typed: readonly (readonly string[])[]): Point[] {
  const read = (s: string | undefined) => {
    const t = (s ?? '').trim().replace('−', '-').replace(/°$/, '');
    return t === '' || !Number.isFinite(Number(t)) ? null : Number(t);
  };
  const out: Point[] = [];
  given.forEach((row, i) => {
    const x = read(row?.[0] || typed[i]?.[0]);
    const y = read(row?.[graph.column] || typed[i]?.[graph.column]);
    if (x !== null && y !== null) out.push({ x, y });
  });
  return out.sort((a, b) => a.x - b.x);
}

// Sorts the learner's plotted points into the sheet's graphs. A point
// belongs to the graph whose value in the learner's own table it is
// nearest at its x: their own table, not the answers, so a point plotted
// from a wrong value still goes with the graph it was meant for, and bends
// it. Between two rows a graph's value is taken on the straight line
// between them, beyond its rows as at the nearest. Where two graphs are
// equally near (where they cross), the point goes to the one with no point
// at that x yet. With no table values at all, points go to the first.
export function sortInto(graphs: readonly PaperGraph[], given: readonly (readonly string[] | null)[], typed: readonly (readonly string[])[],
  points: readonly Point[]): Point[][] {
  const out = graphs.map(() => [] as Point[]);
  if (graphs.length === 0) return out;
  const refs = graphs.map((g) => tableValues(g, given, typed));
  const refAt = (k: number, x: number): number | null => {
    const r = refs[k]!;
    if (r.length === 0) return null;
    if (x <= r[0]!.x) return r[0]!.y;
    if (x >= r[r.length - 1]!.x) return r[r.length - 1]!.y;
    return heightAt(r, x);
  };
  const has = (k: number, x: number) => out[k]!.some((q) => q.x === x);
  for (const p of points) {
    let best = 0;
    let gap = Infinity;
    graphs.forEach((_, k) => {
      const v = refAt(k, p.x);
      if (v === null) return;
      const d = Math.abs(v - p.y);
      if (d < gap - 1e-9 || (Math.abs(d - gap) <= 1e-9 && has(best, p.x) && !has(k, p.x))) {
        best = k;
        gap = d;
      }
    });
    out[best]!.push(p);
  }
  return out;
}

// The paper's lines along one axis: one per small square, every fifth
// heavier, every tenth heaviest and numbered.
export interface Rule { value: number; weight: 'small' | 'mid' | 'big' }

export function rules(min: number, max: number, small: number): Rule[] {
  const n = Math.round((max - min) / small);
  // Counted from zero where the axis has one, so the heavy lines fall on
  // whole numbers (on whole 30s or 45s of degrees).
  const first = Math.round(min / small);
  return Array.from({ length: n + 1 }, (_, i) => {
    const k = first + i;
    return { value: Number((k * small).toFixed(9)), weight: k % 10 === 0 ? 'big' : k % 5 === 0 ? 'mid' : 'small' };
  });
}

// An axis in degrees: its unit is the degree sign. Its numbers carry the
// sign, its x-ruler steps a whole degree, and the unit circle is offered.
export const inDegrees = (unit: string | undefined) => unit === '°';

// The tangent the learner lays against a curve: a straight edge touching
// the curve's drawn height at x = a, turned `turn` degrees on the page
// (anticlockwise from level, as a ruler is turned by hand). The paper's two
// scales differ, so the edge turns on the page, not in the function's
// units, and its gradient is the learner's to read with the triangle.
export function tangentEdge(drawn: readonly Point[], a: number, turn: number, smallX: number, smallY: number): Edge | null {
  const y = heightAt(drawn, a);
  if (y === null) return null;
  const m = Math.tan((turn * Math.PI) / 180) * (smallY / smallX);
  return { m, c: y - m * a };
}

// The gradient triangle on an edge: from x to x + run along it, its run
// level and its rise upright, as a student draws one under a line. Only
// its corners: the lengths are the learner's to count on the squares.
export function triangle(e: Edge, x: number, run: number): [Point, Point, Point] {
  return [{ x, y: along(e, x) }, { x: x + run, y: along(e, x) }, { x: x + run, y: along(e, x + run) }];
}
