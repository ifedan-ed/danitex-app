// Graph paper (docs/exams.md, "Drawings in answers"): what the page shows
// for a graph, and the maths of joining plotted points. Like model.ts it is
// apart from any screen and imports nothing but model.ts, so the website's
// pad and the apps' draw one graph the same way: the website as SVG and a
// canvas picture, the apps through react-native-svg.
//
// What is drawn comes back as a Scene, a list of stroked paths and words in
// page units, so each of the three renderers is a short loop over it and
// none of them knows about ticks or splines.

import {
  BIG, BOLD_INK, FINE_INK, FINE, INK, LABEL_GAP, LABEL_SIZE, LIMITS, MARK, SMALL, clean, graphToPage, labelLayout, labelWidth, plotted,
  snapOrigin, snapPoint, tangentAt, tangentDirection, tangentEnds, withGraph,
  type Drawing, type Graph, type Join, type Series, type Tangent,
} from './model';

/** A stroked path: its SVG path, colour and width, in page units. Every
 * renderer draws with round caps and joins, which also turns a zero-length
 * path into a dot. */
export interface Line {
  d: string;
  c: string;
  w: number;
  /** A dash pattern (SVG's stroke-dasharray), for a tangent's rise-and-
   * run triangle: dashed, as a student draws construction lines, so it
   * is never taken for part of the graph. */
  dash?: string;
}

/** Words on the page, vertically centred on y. */
export interface Words {
  x: number;
  y: number;
  t: string;
  a: 'start' | 'middle' | 'end';
  z: number;
  /** The width the words were fitted to (model.labelLayout), which the
   * picture's canvas squeezes them to, as it does a label. */
  room?: number;
}

export interface Scene {
  lines: Line[];
  words: Words[];
}

/** Tick numbers' and axis names' sizes, in page units. */
const TICK_SIZE = 15;
const NAME_SIZE = 20;

/** A tenth of a page unit, as model.ts keeps strokes: finer than any
 * screen shows, and short paths. */
const r1 = (n: number) => Math.round(n * 10) / 10;

/** A number as a student writes it on an axis or reads it off a point: a
 * true minus sign, no trailing zeros, no floating-point noise. */
export function formatNumber(n: number): string {
  const v = clean(n);
  const s = Math.abs(v) >= 1e6 || (v !== 0 && Math.abs(v) < 1e-4) ? v.toExponential(2).replace(/\.?0+e/, 'e') : String(v);
  return s.replace('-', '−');
}

/** The point being placed, as the pad shows it beside the magnifier. */
export function readout(x: number, y: number): string {
  return `(${formatNumber(x)}, ${formatNumber(y)})`;
}

/** A gradient as a student writes it: one decimal place (9.0), two below
 * 1 (0.25), where one place would round most of it away; a true minus. */
export function formatGradient(m: number): string {
  const v = clean(m);
  return v.toFixed(v !== 0 && Math.abs(v) < 1 ? 2 : 1).replace('-', '−');
}

// ---------------------------------------------------------------- joins

/** One piece of a smooth curve, a cubic Hermite segment from (x0,y0) to
 * (x1,y1) with slopes m0 and m1 at its ends, in the graph's units. */
export interface Segment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  m0: number;
  m1: number;
}

/** A set's points as (x, y) pairs sorted by x; equal x keep the order they
 * were plotted in. */
export function sortedPoints(p: readonly number[]): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i + 1 < p.length; i += 2) pts.push([p[i]!, p[i + 1]!]);
  return pts.sort((a, b) => a[0] - b[0]);
}

const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);

/** The slopes of the smooth curve at each point (xs strictly increasing).
 *
 * Each slope is that of the parabola through the point and its two
 * neighbours (at the ends, through the first or last three), so a table of
 * a quadratic, the commonest exam graph, is joined by exactly that
 * quadratic: its maximum and its roots read off the curve are the true
 * ones. A natural spline would bend the ends straight; a plain
 * Catmull-Rom would be off at the ends.
 *
 * Where the data rise or fall steadily the slope is held to three times the
 * smaller neighbouring step (the Fritsch-Carlson bound), and set flat beside
 * a level step, so a physics table that rises then levels off is joined
 * without the bump past its last value that an unguarded spline draws. At a
 * turning point (the steps change sign) the parabola's slope is kept, so a
 * maximum between two plotted points is drawn above them, as it is. */
export function slopes(xs: readonly number[], ys: readonly number[]): number[] {
  const n = xs.length;
  if (n < 2) return n ? [0] : [];
  const h: number[] = [];
  const s: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    h.push(xs[i + 1]! - xs[i]!);
    s.push((ys[i + 1]! - ys[i]!) / h[i]!);
  }
  if (n === 2) return [s[0]!, s[0]!];
  const m = new Array<number>(n);
  for (let i = 1; i < n - 1; i++) {
    const a = s[i - 1]!;
    const b = s[i]!;
    const bessel = (h[i]! * a + h[i - 1]! * b) / (h[i - 1]! + h[i]!);
    if (a * b > 0) {
      m[i] = sign(bessel) * Math.min(Math.abs(bessel), 3 * Math.min(Math.abs(a), Math.abs(b)));
    } else if (a === 0 && b === 0) {
      m[i] = 0;
    } else if (a === 0 || b === 0) {
      // Beside a level step: a turning point when the data go back the way
      // they came on its far side (as a parabola's two equal values either
      // side of its vertex), which must dip or bulge between them; a step
      // or a levelling off otherwise (a boiling point reached), which must
      // stay flat.
      const other = b === 0 ? s[i + 1] : s[i - 2];
      const steady = other === undefined || sign(other) !== -sign(a || b);
      m[i] = steady ? 0 : bessel;
    } else {
      m[i] = bessel;
    }
  }
  const end = (i: number, k: number, hi: number, hk: number) => {
    // The slope at an end of the parabola through the end three points.
    const q = ((2 * hi + hk) * s[i]! - hi * s[k]!) / (hi + hk);
    if (s[i]! * s[k]! > 0) {
      // Steady at the end: never turn back against the data.
      if (sign(q) !== sign(s[i]!)) return 0;
      return sign(q) * Math.min(Math.abs(q), 3 * Math.abs(s[i]!));
    }
    const cap = 3 * Math.max(Math.abs(s[i]!), Math.abs(s[k]!));
    return Math.max(-cap, Math.min(cap, q));
  };
  m[0] = end(0, 1, h[0]!, h[1]!);
  m[n - 1] = end(n - 2, n - 3, h[n - 2]!, h[n - 3]!);
  return m;
}

/** The smooth curve through points sorted by x, as Hermite segments. Points
 * that share an x (a student who plotted twice at one x) split the curve,
 * and the two pieces are joined straight, since no curve of y against x
 * goes through both. */
export function curve(pts: ReadonlyArray<readonly [number, number]>): Segment[] {
  const out: Segment[] = [];
  let run: Array<readonly [number, number]> = [];
  const flush = () => {
    if (run.length >= 2) {
      const xs = run.map((p) => p[0]);
      const ys = run.map((p) => p[1]);
      const m = slopes(xs, ys);
      for (let i = 0; i < run.length - 1; i++) out.push({ x0: xs[i]!, y0: ys[i]!, x1: xs[i + 1]!, y1: ys[i + 1]!, m0: m[i]!, m1: m[i + 1]! });
    }
  };
  for (const p of pts) {
    const last = run[run.length - 1];
    if (last && p[0] === last[0]) {
      flush();
      // The straight piece between the two at this x, then a fresh run.
      out.push({ x0: last[0], y0: last[1], x1: p[0], y1: p[1], m0: NaN, m1: NaN });
      run = [p];
    } else {
      run.push(p);
    }
  }
  flush();
  return out;
}

/** The curve's value at x within a segment (for tests and checks). */
export function segmentAt(sg: Segment, x: number): number {
  const h = sg.x1 - sg.x0;
  const t = (x - sg.x0) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * sg.y0 + (t3 - 2 * t2 + t) * h * sg.m0 + (-2 * t3 + 3 * t2) * sg.y1 + (t3 - t2) * h * sg.m1;
}

/** The least-squares line y = m x + c through the points, or null when
 * there is none (fewer than two points, or all at one x). */
export function bestFit(pts: ReadonlyArray<readonly [number, number]>): { m: number; c: number } | null {
  const n = pts.length;
  if (n < 2) return null;
  let sx = 0;
  let sy = 0;
  for (const [x, y] of pts) {
    sx += x;
    sy += y;
  }
  const mx = sx / n;
  const my = sy / n;
  // About the means: the textbook sums of x² and xy lose their digits for
  // readings such as 1000.1, 1000.2.
  let sxx = 0;
  let sxy = 0;
  for (const [x, y] of pts) {
    sxx += (x - mx) * (x - mx);
    sxy += (x - mx) * (y - my);
  }
  if (sxx === 0) return null;
  const m = sxy / sxx;
  return { m, c: my - m * mx };
}

/** A set's join as a path in page units, or '' when there is nothing to
 * join. A Hermite segment is a cubic Bézier with control points a third of
 * the way along each end's slope; the page is the graph scaled and flipped,
 * which takes a Bézier to a Bézier, so the control points are mapped as
 * the points are. */
export function joinPath(g: Graph, set: Series): string {
  if (!set.j) return '';
  const pts = sortedPoints(set.p);
  const at = (x: number, y: number) => graphToPage(g, x, y).map(r1).join(' ');
  if (set.j === 'fit') {
    const fit = bestFit(pts);
    if (!fit) return '';
    const x0 = pts[0]![0];
    const x1 = pts[pts.length - 1]![0];
    return `M${at(x0, fit.m * x0 + fit.c)}L${at(x1, fit.m * x1 + fit.c)}`;
  }
  if (pts.length < 2) return '';
  if (set.j === 'line') return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${at(x, y)}`).join('');
  let d = '';
  let pen: [number, number] | null = null;
  for (const sg of curve(pts)) {
    if (!pen || pen[0] !== sg.x0 || pen[1] !== sg.y0) d += `M${at(sg.x0, sg.y0)}`;
    if (Number.isNaN(sg.m0)) {
      d += `L${at(sg.x1, sg.y1)}`;
    } else {
      const k = (sg.x1 - sg.x0) / 3;
      d += `C${at(sg.x0 + k, sg.y0 + sg.m0 * k)} ${at(sg.x1 - k, sg.y1 - sg.m1 * k)} ${at(sg.x1, sg.y1)}`;
    }
    pen = [sg.x1, sg.y1];
  }
  return d;
}

/** Each set's own mark, so two graphs on one pair of axes stay apart: a
 * cross, a dot, a plus, a ring. The cross and the plus meet exactly at
 * the point and the ring is centred on it, so each still shows where the
 * point is to a small square. */
export function markPath(set: number, px: number, py: number): string {
  const x = r1(px);
  const y = r1(py);
  const r = MARK - 1;
  switch (set % 4) {
    case 0:
      return `M${x - r} ${y - r}L${x + r} ${y + r}M${x - r} ${y + r}L${x + r} ${y - r}`;
    case 1:
      return `M${x} ${y}l0.01 0`;
    case 2:
      return `M${x - r} ${y}H${x + r}M${x} ${y - r}V${y + r}`;
    default:
      return `M${x - r + 2} ${y}A${r - 2} ${r - 2} 0 1 0 ${x + r - 2} ${y}A${r - 2} ${r - 2} 0 1 0 ${x - r + 2} ${y}`;
  }
}

/** Each set's mark's stroke width. The dot is a zero-length path whose
 * round cap is the dot, so its width is its diameter: 13, the size of a
 * small square, where 10 was too small to notice on a phone. The strokes
 * of the others are a little bolder than the paper's lines for the same
 * reason. */
export function markWidth(set: number): number {
  return set % 4 === 1 ? 13 : 2.75;
}

// ---------------------------------------------------------------- the page

/** Graph paper's fine lines (every small square, the bold ones left out)
 * and bold lines (every big square). */
export function paperPaths(w: number, h: number): { fine: string; bold: string } {
  let fine = '';
  let bold = '';
  const along = (size: number, draw: (at: number, boldLine: boolean) => void) => {
    for (let i = 1; i * SMALL < size; i++) draw(r1(i * SMALL), i % 5 === 0);
  };
  along(w, (x, b) => (b ? (bold += `M${x} 0V${h}`) : (fine += `M${x} 0V${h}`)));
  along(h, (y, b) => (b ? (bold += `M0 ${y}H${w}`) : (fine += `M0 ${y}H${w}`)));
  return { fine, bold };
}

/** A rough estimate of a tick number's or an axis name's width (labels
 * use model.labelWidth's finer one): no font's own measure is available
 * off screen in the apps. */
const wordsWidth = (t: string, z: number) => t.length * z * 0.56;

/** Everything graph paper shows under the student's own items: the paper,
 * the axes with their arrows, ticks, numbers and names, each set's join,
 * then its points on top. */
export function graphScene(d: Drawing): Scene {
  const g = d.g;
  const { w, h } = d;
  const paper = paperPaths(w, h);
  const lines: Line[] = [
    { d: paper.fine, c: FINE_INK, w: 1 },
    { d: paper.bold, c: BOLD_INK, w: 1.5 },
  ];
  const words: Words[] = [];
  if (!g) return { lines, words };
  const [ox, oy] = [g.o[0]!, g.o[1]!];

  // The axes, with an arrow at each one's positive end.
  let axes = `M0 ${oy}H${w}M${ox} 0V${h}`;
  axes += `M${w - 12} ${oy - 6}L${w} ${oy}L${w - 12} ${oy + 6}M${ox - 6} 12L${ox} 0L${ox + 6} 12`;

  // Which big squares get a number: all, unless the numbers are too wide
  // for a square, then every second or fifth.
  const xs: number[] = [];
  for (let i = Math.ceil(-ox / BIG); i * BIG + ox <= w; i++) if (i) xs.push(i);
  const ys: number[] = [];
  for (let j = Math.ceil((oy - h) / BIG); oy - j * BIG >= 0; j++) if (j) ys.push(j);
  const widest = Math.max(0, ...xs.map((i) => wordsWidth(formatNumber(i * g.x), TICK_SIZE)));
  const every = [1, 2, 5, 10].find((k) => k * BIG >= widest + 10) ?? 10;

  // Numbers sit below the x-axis and left of the y-axis, as in a textbook,
  // unless the axis is at that edge of the page.
  const below = oy + 30 <= h;
  const yWidest = Math.max(0, ...ys.map((j) => wordsWidth(formatNumber(j * g.y), TICK_SIZE)));
  const left = ox - yWidest - 12 >= 0;
  for (const i of xs) {
    const x = ox + i * BIG;
    axes += `M${x} ${oy - 5}V${oy + 5}`;
    if (i % every === 0 && x > 10 && x < w - 10) words.push({ x, y: below ? oy + 17 : oy - 15, t: formatNumber(i * g.x), a: 'middle', z: TICK_SIZE });
  }
  for (const j of ys) {
    const y = oy - j * BIG;
    axes += `M${ox - 5} ${y}H${ox + 5}`;
    if (y > 10 && y < h - 10) words.push({ x: left ? ox - 9 : ox + 9, y, t: formatNumber(j * g.y), a: left ? 'end' : 'start', z: TICK_SIZE });
  }
  if (ox > 10 && oy < h - 10) words.push({ x: left ? ox - 9 : ox + 9, y: below ? oy + 17 : oy - 15, t: '0', a: left ? 'end' : 'start', z: TICK_SIZE });
  lines.push({ d: axes, c: INK, w: 2 });

  // The axes' names at their arrows: x above the axis's right end (below
  // it at the top of the page), y beside the top of its axis.
  if (g.lx) words.push({ x: w - 16, y: oy - 22 >= 12 ? oy - 22 : oy + 40, t: g.lx, a: 'end', z: NAME_SIZE });
  if (g.ly) {
    const right = ox + 14 + wordsWidth(g.ly, NAME_SIZE) <= w;
    words.push({ x: right ? ox + 14 : ox - 14, y: 16, t: g.ly, a: right ? 'start' : 'end', z: NAME_SIZE });
  }

  g.s.forEach((set) => {
    const d = joinPath(g, set);
    if (d) lines.push({ d, c: INK, w: 2.5 });
  });
  g.s.forEach((set, k) => {
    let marks = '';
    for (let i = 0; i + 1 < set.p.length; i += 2) {
      const [px, py] = graphToPage(g, set.p[i]!, set.p[i + 1]!);
      marks += markPath(k, px, py);
    }
    if (marks) lines.push({ d: marks, c: INK, w: markWidth(k) });
  });
  if (g.t?.length) {
    const tris = g.t.map((t) => tangentLines(d, t, lines));
    const walls = obstacles(d);
    g.t.forEach((t, i) => words.push(...tangentLabel(d, t, tris[i]!, walls, words)));
  }
  return { lines, words };
}

// ---------------------------------------------------------------- tangents

/** A tangent's rise-and-run triangle on the page: the hypotenuse on the
 * line from (ax,ay) to (bx,by), the right angle at (cx,cy), and the rise
 * and run in the graph's units. */
export interface Triangle {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  cx: number;
  cy: number;
  run: number;
  rise: number;
}

/** The longest the triangle's hypotenuse may be, in page units: inside the
 * tangent's own six big squares, with room either side. */
const TRIANGLE_MAX = 5 * BIG;

/** The rise-and-run triangle a student draws under a tangent to read its
 * gradient, worked out from the tangent alone so the pad, the picture and
 * a drawing opened again all show the same one.
 *
 * Its run is a whole number of big squares (up to three) where that fits
 * on the tangent, else of small squares, so the run is read off the x-axis
 * exactly and the rise is m times it; only a nearly upright tangent gets
 * a shorter run. It hangs under the line: the right angle below the higher
 * end. It is centred on the tangent's point if it fits on the page there,
 * else starts or ends at the point. Null for a level tangent, whose rise
 * is nothing to draw. */
export function tangentTriangle(d: Drawing, t: Tangent): Triangle | null {
  const g = d.g!;
  if (clean(t.m) === 0) return null;
  const [px, py] = graphToPage(g, t.p[0]!, t.p[1]!);
  const s = (t.m * g.x) / g.y; // page squares up per square across
  const per = Math.hypot(1, s); // hypotenuse per unit of run, on the page
  const fits = (run: number) => run * per <= TRIANGLE_MAX;
  let run = [3 * BIG, 2 * BIG, BIG].find(fits);
  if (run === undefined) run = [4, 3, 2, 1].map((n) => n * SMALL).find(fits) ?? TRIANGLE_MAX / per;
  const rise = -run * s; // page units, y down
  const margin = 2;
  const make = (start: number): Triangle => {
    const ax = px + start;
    const ay = py + start * -s;
    const bx = ax + run!;
    const by = ay + rise;
    // The right angle under the line: at the higher end's x (smaller page
    // y) and the lower end's y.
    const [cx, cy] = by < ay ? [bx, ay] : [ax, by];
    return { ax, ay, bx, by, cx, cy, run: clean((run! / BIG) * g.x), rise: clean((run! / BIG) * g.x * t.m) };
  };
  const onPage = (tr: Triangle) =>
    Math.min(tr.ax, tr.bx) >= margin && Math.max(tr.ax, tr.bx) <= d.w - margin && Math.min(tr.ay, tr.by) >= margin && Math.max(tr.ay, tr.by) <= d.h - margin;
  return [-run / 2, 0, -run].map(make).find(onPage) ?? make(-run / 2);
}

/** A straight piece of something drawn, x0 y0 x1 y1 in page units: what
 * a tangent's label is kept off. */
type Seg = readonly [number, number, number, number];

/** A box on the page: left, top, right, bottom. */
type Box = readonly [number, number, number, number];

/** Whether a segment crosses or lies in a box (Liang-Barsky, as the
 * tangent is clipped to the page). */
function crosses(sg: Seg, b: Box): boolean {
  const [x0, y0, x1, y1] = sg;
  const dx = x1 - x0;
  const dy = y1 - y0;
  let lo = 0;
  let hi = 1;
  for (const [p, q] of [[-dx, x0 - b[0]], [dx, b[2] - x0], [-dy, y0 - b[1]], [dy, b[3] - y0]] as const) {
    if (p === 0) {
      if (q < 0) return false;
    } else if (p < 0) {
      lo = Math.max(lo, q / p);
    } else {
      hi = Math.min(hi, q / p);
    }
  }
  return lo <= hi;
}

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

/** Everything a tangent's label should not sit on, as segments: the axes,
 * each join walked a small square at a time, each plotted point's mark
 * (its box's diagonals), and every tangent's line and triangle. Worked out
 * once a scene, for all of its tangents' labels. */
function obstacles(d: Drawing): Seg[] {
  const g = d.g!;
  const [ox, oy] = [g.o[0]!, g.o[1]!];
  const out: Seg[] = [[0, oy, d.w, oy], [ox, 0, ox, d.h]];
  for (const set of g.s) {
    const pts = sortedPoints(set.p);
    for (const [x, y] of pts) {
      const [px, py] = graphToPage(g, x, y);
      out.push([px - MARK, py - MARK, px + MARK, py + MARK], [px - MARK, py + MARK, px + MARK, py - MARK]);
    }
    if (!set.j || pts.length < 2) continue;
    const x0 = pts[0]![0];
    const x1 = pts[pts.length - 1]![0];
    const step = g.x / FINE;
    let prev: [number, number] | null = null;
    for (let k = 0; ; k++) {
      const vx = Math.min(x1, x0 + k * step);
      const vy = joinAt(set, vx);
      const here = vy === null ? null : graphToPage(g, vx, vy);
      if (prev && here) out.push([prev[0], prev[1], here[0], here[1]]);
      prev = here;
      if (vx >= x1) break;
    }
  }
  for (const t of g.t ?? []) {
    out.push(tangentEnds(g, t, d.w, d.h));
    const tr = tangentTriangle(d, t);
    if (tr) out.push([tr.ax, tr.ay, tr.cx, tr.cy], [tr.cx, tr.cy, tr.bx, tr.by]);
  }
  return out;
}

/** Where a tangent's "m =" label goes: the first of a few places a student
 * might write it that is clearest of the rest of the graph. In order:
 * beside the triangle's upright side, half way up it, reading away from
 * the triangle; under the triangle's level side; and across the line from
 * the triangle, by the tangent's point. A level tangent has no triangle,
 * so only places above and below its point. Each is placed by
 * model.labelLayout, as a label is, so it is wrapped or moved and never
 * cut off at the page's edge; then scored by what it would sit on (lines
 * it crosses, words it covers), and the lowest score wins, earlier on a
 * tie. The live case: beside the upright side the words lay over the
 * y-axis's numbers. */
function tangentLabel(d: Drawing, t: Tangent, tr: Triangle | null, walls: readonly Seg[], words: readonly Words[]): Words[] {
  const g = d.g!;
  const [px, py] = graphToPage(g, t.p[0]!, t.p[1]!);
  const text = `m = ${formatGradient(t.m)}`;
  const width = labelWidth(text);
  const half = LABEL_SIZE / 2;
  // Each place as labelLayout takes it: `p` where the words start (or end,
  // for 'end'), the anchor told by which side the leader `l` comes from.
  const places: Array<{ p: [number, number]; a: 'start' | 'end' }> = [];
  if (tr) {
    const rightSide = tr.cx >= Math.max(tr.ax, tr.bx) - 1e-9;
    places.push({ p: [tr.cx + (rightSide ? LABEL_GAP : -LABEL_GAP), (tr.ay + tr.by) / 2], a: rightSide ? 'start' : 'end' });
    places.push({ p: [(tr.ax + tr.bx) / 2 - width / 2, tr.cy + LABEL_GAP + half], a: 'start' });
    // Across the line from the triangle: along the line's normal n on the
    // side the right angle is not, the words reading on away from it. The
    // words' nearest corner to the line is half their height up or down
    // from the place, which brings it |n.y| × half nearer; the rest of the
    // words run further off, so that much and a gap clears the line.
    const [ux, uy] = tangentDirection(g, t.m);
    let [nx, ny] = [uy, -ux];
    if ((tr.cx - px) * nx + (tr.cy - py) * ny > 0) [nx, ny] = [-nx, -ny];
    const off = LABEL_GAP + half * Math.abs(ny);
    places.push({ p: [px + nx * off, py + ny * off], a: nx < 0 ? 'end' : 'start' });
  } else {
    places.push({ p: [px - width / 2, py + LABEL_GAP + half], a: 'start' });
    places.push({ p: [px - width / 2, py - LABEL_GAP - half], a: 'start' });
  }
  const taken: Box[] = words.map((w) => {
    const ww = w.room !== undefined ? labelWidth(w.t, w.z) : wordsWidth(w.t, w.z);
    const left = w.a === 'start' ? w.x : w.a === 'end' ? w.x - ww : w.x - ww / 2;
    return [left, w.y - w.z / 2, left + ww, w.y + w.z / 2];
  });
  let best: { words: Words[]; score: number } | null = null;
  for (const { p, a } of places) {
    const lay = labelLayout({ k: 'text', s: 1.5, p, l: [p[0] + (a === 'start' ? -1 : 1), p[1]], t: text }, d.w, d.h);
    let score = 0;
    for (const [i, line] of lay.lines.entries()) {
      const lw = labelWidth(line, lay.z);
      const left = lay.a === 'start' ? lay.x : lay.x - lw;
      // A little room round the words, as a student leaves.
      const box: Box = [left - 3, lay.y[i]! - lay.z / 2 - 2, left + lw + 3, lay.y[i]! + lay.z / 2 + 2];
      for (const sg of walls) if (crosses(sg, box)) score += 1;
      for (const b of taken) score += overlap(box, b) / 40;
    }
    const out = lay.lines.map((line, i) => ({ x: lay.x, y: lay.y[i]!, t: line, a: lay.a, z: lay.z, room: lay.room }));
    if (!best || score < best.score) best = { words: out, score };
  }
  return best!.words;
}

/** A tangent's line and its dashed triangle, added to a scene; its label
 * is added after every tangent's lines, so each label keeps off all of
 * them (tangentLabel). */
function tangentLines(d: Drawing, t: Tangent, lines: Line[]): Triangle | null {
  const g = d.g!;
  const [ax, ay, bx, by] = tangentEnds(g, t, d.w, d.h).map(r1) as [number, number, number, number];
  lines.push({ d: `M${ax} ${ay}L${bx} ${by}`, c: INK, w: 2.5 });
  const tr = tangentTriangle(d, t);
  if (tr) {
    // The two legs only: the hypotenuse is the tangent itself.
    lines.push({ d: `M${r1(tr.ax)} ${r1(tr.ay)}L${r1(tr.cx)} ${r1(tr.cy)}L${r1(tr.bx)} ${r1(tr.by)}`, c: INK, w: 1.5, dash: '7 6' });
  }
  return tr;
}

/** The path of a tangent's line on the page, for the pad to mark the one
 * that is chosen. */
export function tangentPath(d: Drawing, i: number): string {
  const t = d.g?.t?.[i];
  if (!t) return '';
  const [ax, ay, bx, by] = tangentEnds(d.g!, t, d.w, d.h).map(r1);
  return `M${ax} ${ay}L${bx} ${by}`;
}

// ---------------------------------------------------------------- the tangent tool

/** A joined set's value at x, within the x range it is joined over, or
 * null: what a tangent's point is put on when it is pressed near a join. */
export function joinAt(set: Series, x: number): number | null {
  if (!set.j) return null;
  const pts = sortedPoints(set.p);
  if (pts.length < 2 || x < pts[0]![0] || x > pts[pts.length - 1]![0]) return null;
  if (set.j === 'fit') {
    const fit = bestFit(pts);
    return fit ? fit.m * x + fit.c : null;
  }
  if (set.j === 'line') {
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1]!;
      const [x1, y1] = pts[i]!;
      if (x >= x0 && x <= x1 && x1 > x0) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
    return null;
  }
  // A curve's straight pieces between two points at one x are upright:
  // no tangent touches there, so only the Hermite pieces are read.
  for (const sg of curve(pts)) if (!Number.isNaN(sg.m0) && x >= sg.x0 && x <= sg.x1) return segmentAt(sg, x);
  return null;
}

/** The place on a joined set nearest the press at (x,y) on the page, as a
 * value of x, and how far it is in page units; null for a set with no
 * join. The join is walked a quarter of a small square at a time and the
 * press measured to each straight step between, so a steep curve, whose
 * samples are far apart up the page, is still found where it passes. */
function nearestOnJoin(g: Graph, set: Series, x: number, y: number): { x: number; dist: number } | null {
  const pts = sortedPoints(set.p);
  if (!set.j || pts.length < 2) return null;
  const x0 = pts[0]![0];
  const x1 = pts[pts.length - 1]![0];
  const step = g.x / FINE / 4;
  let best: { x: number; dist: number } | null = null;
  let prev: [number, number, number] | null = null;
  for (let k = 0; ; k++) {
    const vx = Math.min(x1, x0 + k * step);
    const vy = joinAt(set, vx);
    if (vy !== null) {
      const [qx, qy] = graphToPage(g, vx, vy);
      if (prev) {
        const [ax, ay, avx] = prev;
        const dx = qx - ax;
        const dy = qy - ay;
        const len = dx * dx + dy * dy;
        const u = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
        const dist = Math.hypot(x - (ax + u * dx), y - (ay + u * dy));
        if (!best || dist < best.dist) best = { x: avx + u * (vx - avx), dist };
      }
      prev = [qx, qy, vx];
    } else {
      prev = null;
    }
    if (vx >= x1) break;
  }
  return best;
}

/** Where a tangent pressed at (x,y) touches: on the nearest joined curve
 * or line when one passes within reach, else the small-square corner
 * nearest, as a point is plotted.
 *
 * On a join, x is taken to the nearest small square's line, as a question
 * asks for the gradient "at x = −1", and y is the join's own value there
 * (−2.5 on the WAEC quadratic, exactly), so the point is truly on the
 * curve. Where the curve is so steep that the nearest whole x is more
 * than a small square off along it, x is kept as pressed, to a tenth of a
 * small square, rather than the point jumping along the curve. */
export function touchPoint(g: Graph, x: number, y: number, reach: number): [number, number] {
  let best: { set: Series; x: number; dist: number } | null = null;
  for (const set of g.s) {
    const near = nearestOnJoin(g, set, x, y);
    if (near && near.dist <= reach && (!best || near.dist < best.dist)) best = { set, ...near };
  }
  if (!best) return snapPoint(g, x, y);
  const unit = g.x / FINE;
  const on = (vx: number): [number, number] | null => {
    const vy = joinAt(best!.set, vx);
    return vy === null ? null : [clean(vx), clean(vy)];
  };
  const exact = graphToPage(g, best.x, joinAt(best.set, best.x)!);
  const column = on(Math.round(best.x / unit) * unit);
  if (column) {
    const [cx, cy] = graphToPage(g, column[0], column[1]);
    if (Math.hypot(cx - exact[0], cy - exact[1]) <= SMALL) return column;
  }
  return on(Math.round(best.x / (unit / 10)) * (unit / 10)) ?? on(best.x)!;
}

/** A tangent being drawn or turned while the finger or pointer is down.
 * `drawing` is the page as it will be if let go here; `page` where the
 * magnifier looks (the point at first, then the finger's corner); `guide`
 * the line laid right across the page while it is turned, as a ruler is,
 * so the student sees where it crosses the grid by the finger. */
export interface Turning {
  /** The tangent's place in g.t: the end of the list for a new one. */
  i: number;
  fresh: boolean;
  /** Whether it has been turned yet: a tap only picks a tangent. */
  turned: boolean;
  /** Its point, in the graph's units. */
  p: [number, number];
  m: number | null;
  from: [number, number];
  page: [number, number];
  guide: string;
  drawing: Drawing;
  base: Drawing;
}

function withTangent(d: Drawing, i: number, t: Tangent): Drawing {
  const list = (d.g!.t ?? []).slice();
  list[i] = t;
  return withGraph(d, { ...d.g!, t: list });
}

/** The page with tangent i taken off. */
export function removeTangent(d: Drawing, i: number): Drawing {
  const list = d.g?.t;
  if (!list || i < 0 || i >= list.length) return d;
  return withGraph(d, { ...d.g!, t: list.filter((_, k) => k !== i) });
}

/** A press with the tangent tool. On a tangent's line it picks that one
 * up to turn about its own point; elsewhere it starts a new one, touching
 * where touchPoint puts it. `reach` is as for placeBegin. Null when there
 * is no graph, or no room for another tangent. */
export function turnBegin(d: Drawing, x: number, y: number, reach: number): Turning | null {
  const g = d.g;
  if (!g) return null;
  const hit = tangentAt(d, x, y, reach);
  if (hit >= 0) {
    const t = g.t![hit]!;
    const p: [number, number] = [t.p[0]!, t.p[1]!];
    return { i: hit, fresh: false, turned: false, p, m: t.m, from: [x, y], page: graphToPage(g, p[0], p[1]), guide: '', drawing: d, base: d };
  }
  if ((g.t?.length ?? 0) >= LIMITS.tangents) return null;
  const p = touchPoint(g, x, y, reach);
  return { i: g.t?.length ?? 0, fresh: true, turned: false, p, m: null, from: [x, y], page: graphToPage(g, p[0], p[1]), guide: '', drawing: d, base: d };
}

/** The finger moved while turning. The line goes through the tangent's
 * point and the small-square corner nearest the finger, so its gradient
 * is a rise over a run read where it crosses the grid, as a student reads
 * one off a ruler laid on the graph: exact in the axes' units, and finer
 * the further out the finger goes. A finger straight above or below the
 * point (no run) leaves the gradient as it was. A press that has not yet
 * gone a small square from where it began has not turned anything, so a
 * tap that picks a tangent never moves it. */
export function turnMove(tr: Turning, x: number, y: number): Turning {
  if (!tr.turned && Math.hypot(x - tr.from[0], y - tr.from[1]) < SMALL) return tr;
  const g = tr.base.g!;
  const q = snapPoint(g, x, y);
  const qp = graphToPage(g, q[0], q[1]);
  const pp = graphToPage(g, tr.p[0], tr.p[1]);
  if (Math.abs(qp[0] - pp[0]) < SMALL / 2) return { ...tr, page: qp };
  const m = clean((q[1] - tr.p[1]) / (q[0] - tr.p[0]));
  const t: Tangent = { p: tr.p, m };
  const [ax, ay, bx, by] = tangentEnds(g, t, tr.base.w, tr.base.h, 4 * Math.max(tr.base.w, tr.base.h)).map(r1);
  return { ...tr, turned: true, m, page: qp, guide: `M${ax} ${ay}L${bx} ${by}`, drawing: withTangent(tr.base, tr.i, t) };
}

/** The page once let go, and the tangent then chosen: the one turned or
 * tapped, or none for a new one let go unturned (it has no gradient to
 * keep). */
export function turnEnd(tr: Turning): { drawing: Drawing; chosen: number | null } {
  if (!tr.turned) return { drawing: tr.base, chosen: tr.fresh ? null : tr.i };
  return { drawing: tr.drawing, chosen: tr.i };
}

/** What the pad shows beside the magnifier while a tangent is turned: its
 * gradient once it has one, its point before. */
export function turnReadout(tr: Turning): string {
  return tr.m === null ? readout(tr.p[0], tr.p[1]) : `gradient ${formatGradient(tr.m)}`;
}

// ---------------------------------------------------------------- the pad

/** A point being placed or moved, or the axes being moved, while the
 * finger or pointer is down. `drawing` is the page as it will be if let go
 * here; `value` the point's (x, y) on the graph, for the readout. */
export interface Placing {
  tool: 'point' | 'axes';
  /** The set and index of the point being moved; for a new point, its
   * place once added (the end of the last set). */
  at: { s: number; i: number };
  value: [number, number];
  /** Page units of the place shown, snapped: where the magnifier looks. */
  page: [number, number];
  drawing: Drawing;
  base: Drawing;
}

/** The plotted point nearest (x,y) on the page within reach, if any. */
export function pointAt(g: Graph, x: number, y: number, reach: number): { s: number; i: number } | null {
  let best: { s: number; i: number } | null = null;
  let bestD = reach + MARK;
  g.s.forEach((set, s) => {
    for (let i = 0; i + 1 < set.p.length; i += 2) {
      const [px, py] = graphToPage(g, set.p[i]!, set.p[i + 1]!);
      const dist = Math.hypot(px - x, py - y);
      if (dist <= bestD) {
        bestD = dist;
        best = { s, i: i / 2 };
      }
    }
  });
  return best;
}

function withPoint(d: Drawing, at: { s: number; i: number }, v: [number, number]): Drawing {
  const g = d.g!;
  const s = g.s.map((set, k) => {
    if (k !== at.s) return set;
    const p = set.p.slice();
    p.splice(at.i * 2, 2, v[0], v[1]);
    return { ...set, p };
  });
  return { ...d, g: { ...g, s } };
}

function place(base: Drawing, tool: Placing['tool'], at: Placing['at'], x: number, y: number): Placing {
  const g = base.g!;
  if (tool === 'axes') {
    const o = snapOrigin(x, y, base.w, base.h);
    const drawing = o[0] === g.o[0] && o[1] === g.o[1] ? base : { ...base, g: { ...g, o } };
    return { tool, at, value: [0, 0], page: [o[0]!, o[1]!], drawing, base };
  }
  const value = snapPoint(g, x, y);
  const page = graphToPage(g, value[0], value[1]);
  return { tool, at, value, page, drawing: withPoint(base, at, value), base };
}

/** A press on graph paper with the point or axes tool. A press on a point
 * picks it up to move; elsewhere it starts a new point in the last set.
 * `reach` is how near a press must be to a point to pick it up, in page
 * units (a fingertip on a phone, less for a mouse). Null when there is no
 * graph, or no room for another point. */
export function placeBegin(d: Drawing, tool: Placing['tool'], x: number, y: number, reach: number): Placing | null {
  const g = d.g;
  if (!g) return null;
  if (tool === 'axes') return place(d, tool, { s: 0, i: 0 }, x, y);
  const hit = pointAt(g, x, y, reach);
  if (hit) return place(d, tool, hit, x, y);
  if (plotted(d) >= LIMITS.graphPoints) return null;
  const s = g.s.length - 1;
  return place(d, tool, { s, i: g.s[s]!.p.length / 2 }, x, y);
}

export function placeMove(pl: Placing, x: number, y: number): Placing {
  return place(pl.base, pl.tool, pl.at, x, y);
}

/** The page once let go. A point let go where its set already has one is
 * not plotted twice. */
export function placeEnd(pl: Placing): Drawing {
  if (pl.tool === 'axes') return pl.drawing;
  const set = pl.drawing.g!.s[pl.at.s]!;
  for (let i = 0; i + 1 < set.p.length; i += 2) {
    if (i / 2 !== pl.at.i && set.p[i] === pl.value[0] && set.p[i + 1] === pl.value[1]) {
      const p = set.p.slice();
      p.splice(pl.at.i * 2, 2);
      const g = pl.drawing.g!;
      return { ...pl.drawing, g: { ...g, s: g.s.map((one, k) => (k === pl.at.s ? { ...one, p } : one)) } };
    }
  }
  return pl.drawing;
}

/** The last set joined this way (or not joined, for null). */
export function setJoin(d: Drawing, j: Join | null): Drawing {
  const g = d.g;
  if (!g) return d;
  const last = g.s.length - 1;
  const set = g.s[last]!;
  if ((set.j ?? null) === j) return d;
  const next: Series = j ? { p: set.p, j } : { p: set.p };
  return { ...d, g: { ...g, s: g.s.map((one, k) => (k === last ? next : one)) } };
}

/** The join of the set being plotted. */
export function currentJoin(d: Drawing): Join | null {
  const s = d.g?.s;
  return s?.[s.length - 1]?.j ?? null;
}

/** Whether a new set may start: the last has points and there is room. */
export function canAddSet(d: Drawing): boolean {
  const s = d.g?.s ?? [];
  return s.length > 0 && s.length < LIMITS.series && s[s.length - 1]!.p.length > 0;
}

/** A new, empty set of points: what is plotted next goes in it, with its
 * own mark and its own join. */
export function addSet(d: Drawing): Drawing {
  if (!canAddSet(d)) return d;
  return { ...d, g: { ...d.g!, s: [...d.g!.s, { p: [] }] } };
}

/** The axes' scale and names changed. A scale must be a positive number
 * within the limits; a name is trimmed to its limit. Plotted points keep
 * their values, so they move on the page with a new scale, as they would
 * be plotted again. */
export function setAxes(d: Drawing, change: { x?: number; y?: number; lx?: string; ly?: string }): Drawing {
  const g = d.g;
  if (!g) return d;
  const ok = (n: number | undefined) => n !== undefined && Number.isFinite(n) && n >= 1 / LIMITS.scale && n <= LIMITS.scale;
  const next: Graph = {
    ...g,
    x: ok(change.x) ? clean(change.x!) : g.x,
    y: ok(change.y) ? clean(change.y!) : g.y,
    lx: change.lx !== undefined ? change.lx.trim().slice(0, LIMITS.axisLabel) : g.lx,
    ly: change.ly !== undefined ? change.ly.trim().slice(0, LIMITS.axisLabel) : g.ly,
  };
  return next.x === g.x && next.y === g.y && next.lx === g.lx && next.ly === g.ly ? d : { ...d, g: next };
}

/** A scale as typed ("2.5", "0.5", "1/2", "10"), or null when it is not
 * a positive number. */
export function readScale(text: string): number | null {
  const t = text.trim().replace(/\s+/g, '');
  const frac = /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(t);
  const n = frac ? Number(frac[1]) / Number(frac[2]) : /^\d*\.?\d+$/.test(t) ? Number(t) : NaN;
  return Number.isFinite(n) && n >= 1 / LIMITS.scale && n <= LIMITS.scale ? clean(n) : null;
}

/** Where the magnifier looks while placing: a square of page units centred
 * on the point, kept on the page. */
export const LOUPE_SPAN = 96;
export function loupeView(page: readonly [number, number], w: number, h: number): [number, number, number, number] {
  const half = LOUPE_SPAN / 2;
  const x = Math.max(0, Math.min(w - LOUPE_SPAN, page[0] - half));
  const y = Math.max(0, Math.min(h - LOUPE_SPAN, page[1] - half));
  return [x, y, LOUPE_SPAN, LOUPE_SPAN];
}
