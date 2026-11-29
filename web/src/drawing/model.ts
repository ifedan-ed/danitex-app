// The drawing pad's document and its rules, apart from any screen: what a
// drawing is, how a stroke is thinned, what the eraser touches, undo and
// redo, and the SVG path of every kind of item. The website's pad
// (DrawPad.tsx) and the phone apps' (mobile/src/features/drawing) draw from
// this one file, so a drawing made on a phone opens on a computer exactly
// as it was. It imports nothing, for the apps to read it across the repo as
// they read web/src/calc. Graph paper's drawing and its plotting maths are
// graph.ts's, which reads this file; this one keeps only the document and
// its coordinates.
//
// The server keeps the document beside the picture and checks only its
// shape (internal/drawings, CheckStrokes): keep the two in step.

/** Squared paper (a graph sketch), plain, or graph paper with axes and
 * plotted points (a WAEC "draw the graph of"). */
export type Background = 'grid' | 'plain' | 'graph';
export type Kind = 'pen' | 'line' | 'rect' | 'ellipse' | 'arrow' | 'text';
/** How a set of plotted points is joined: a smooth curve through them, a
 * straight line from each to the next, or the least-squares line of best
 * fit. None, when a set has no join. */
export type Join = 'curve' | 'line' | 'fit';
export const JOINS: readonly Join[] = ['curve', 'line', 'fit'];

/** One thing drawn. `p` holds x,y pairs in the page's own units: a pen's
 * whole stroke, two corners or two ends for the shapes, the label's place
 * for text. `l` is a label's leader line: the point it is drawn to. */
export interface Item {
  k: Kind;
  /** Stroke width, in page units. */
  s: number;
  p: number[];
  t?: string;
  l?: number[];
}

/** One set of plotted points: `p` holds x,y pairs in the graph's own
 * units (the table's values, not page units), so code can check a graph
 * against its table exactly; where they sit on the page follows from the
 * axes. */
export interface Series {
  p: number[];
  j?: Join;
}

/** A tangent drawn on graph paper: `p` the point it touches, as an x,y
 * pair in the graph's own units (on a joined curve or line, or on a
 * small-square corner), and `m` its gradient in those units, rise over
 * run as read off the axes' scales. Only these two are kept: where the
 * line runs on the page, its rise-and-run triangle and its "m =" label
 * all follow from them and the axes (graph.ts), so a marker checking by
 * code reads the two numbers a student would write down. */
export interface Tangent {
  p: number[];
  m: number;
}

/** Graph paper's axes and what is plotted on them. `o` is the origin in
 * page units, on a corner of a big square; `x` and `y` are the units one
 * big square stands for; `lx` and `ly` the axes' names; `t` the tangents
 * drawn, absent when there are none (a drawing with tangents is version
 * 3, see Drawing). */
export interface Graph {
  o: number[];
  x: number;
  y: number;
  lx: string;
  ly: string;
  s: Series[];
  t?: Tangent[];
}

/** The document. Version 1 is squared or plain paper with items; version 2
 * adds graph paper (`bg` 'graph' and `g`); version 3 is graph paper with
 * tangents (`g.t`). A drawing is written at the lowest version that holds
 * it (withPaper and withGraph keep this), so a drawing with no graph stays
 * version 1 and still opens in an app installed before graph paper, and a
 * graph with no tangent stays version 2 for an app installed before
 * tangents. An older app shows a later version as its picture instead
 * (readDrawing answers null for it there): it never opens a drawing it
 * would save again without the parts it does not know. */
export interface Drawing {
  v: 1 | 2 | 3;
  w: number;
  h: number;
  bg: Background;
  items: Item[];
  g?: Graph;
}

/** The page: 4:3, the shape of a sheet of answer booklet turned on its side,
 * and of most phones held either way once the toolbar takes its share. The
 * exported picture is this size, which the picture store serves as it is
 * (its display size is 1366 by 768). */
export const PAGE_W = 1024;
export const PAGE_H = 768;
/** Squares of the graph paper, in page units: 24 across a page. */
export const GRID = 32;
/** Graph paper: a big square is two of squared paper's (16 across the
 * page, 12 down), split into five small squares each way, as the bold
 * centimetre and fine 2 mm lines of an exam's graph sheet. A small square
 * is the finest a point snaps to: on a phone it is about 5 pixels, so the
 * pad shows a magnifier and the value while a point is placed. */
export const BIG = 2 * 32;
export const FINE = 5;
export const SMALL = BIG / FINE;
/** Pen thicknesses offered: fine, medium, bold. */
export const WIDTHS = [2, 4, 8] as const;
/** Labels' text size, in page units. */
export const LABEL_SIZE = 24;

/** The server's own limits (internal/drawings), checked here first so a
 * student is told on the pad rather than after a refused save. */
export const LIMITS = {
  strokesBytes: 64 * 1024,
  imageBytes: 300 * 1024,
  /** What the pad aims a picture at; a line drawing is far under it. */
  imageAim: 150 * 1024,
  items: 2000,
  points: 40000,
  label: 80,
  perExamAnswer: 4,
  perWork: 6,
  /** Sets of points on one graph: a curve and a line for simultaneous
   * equations, or two salts' solubility curves, with room to spare. */
  series: 4,
  /** Plotted points on one graph, all sets together. */
  graphPoints: 400,
  axisLabel: 24,
  /** The picture's longest side (drawings.MaxSide): a larger sheet's
   * picture is drawn smaller to fit. */
  pictureSide: 2048,
  /** A sheet's longest side in page units (drawings.MaxSheet): graph paper
   * grown to a stem's scale, 48 big squares (sheetFor). */
  sheetSide: 3072,
  /** The largest number a big square may stand for (and its inverse the
   * smallest). */
  scale: 1e6,
  /** Tangents on one graph: a gradient at a point or two, as a WAEC
   * question asks, with room to spare and never a page of them. */
  tangents: 4,
} as const;

/** The drawing has ink on it: something drawn or a label typed. Prep
 * theory sends a drawing to be marked only then (docs/theory.md,
 * "Drawings"); the server checks the picture for ink again. */
export function hasInk(d: Drawing | null | undefined): boolean {
  return !!d && (d.items.some((it) => it.p.length >= 2 && (it.k !== 'text' || !!it.t?.trim())) || plotted(d) > 0 || tangents(d) > 0);
}

/** How many tangents are drawn on the drawing's graph. */
export function tangents(d: Drawing): number {
  return d.g?.t?.length ?? 0;
}

/** How many points are plotted on the drawing's graph. */
export function plotted(d: Drawing): number {
  let n = 0;
  for (const s of d.g?.s ?? []) n += s.p.length / 2;
  return n;
}

/** The sheet a graph of `across` by `down` big squares needs: the ordinary
 * page when it fits (16 by 12), else graph paper grown to hold it, up to
 * LIMITS.sheetSide, a whole number of big squares each way. A grown sheet
 * scrolls in the pad; its picture is drawn smaller to fit (export.ts). */
export function sheetFor(across: number, down: number): { w: number; h: number } {
  const most = Math.floor(LIMITS.sheetSide / BIG);
  const w = Math.max(PAGE_W / BIG, Math.min(most, Math.ceil(across)));
  const h = Math.max(PAGE_H / BIG, Math.min(most, Math.ceil(down)));
  return { w: w * BIG, h: h * BIG };
}

export function emptyDrawing(bg: Background = 'grid'): Drawing {
  return withPaper({ v: 1, w: PAGE_W, h: PAGE_H, bg: 'grid', items: [] }, bg);
}

/** A new graph: the origin in the middle of the page, one unit a big
 * square each way, axes named x and y, one empty set of points. */
export function newGraph(w = PAGE_W, h = PAGE_H): Graph {
  return { o: snapOrigin(w / 2, h / 2, w, h), x: 1, y: 1, lx: 'x', ly: 'y', s: [{ p: [] }] };
}

/** The drawing on another paper, at the version that paper needs. Leaving
 * graph paper takes the graph with it (Undo brings it back): a drawing
 * never keeps data its page does not show. */
export function withPaper(d: Drawing, bg: Background): Drawing {
  if (bg === d.bg) return d;
  if (bg === 'graph') return { ...d, v: 2, bg, g: newGraph(d.w, d.h) };
  const { g: _graph, ...rest } = d;
  return { ...rest, v: 1, bg };
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const numbers = (a: unknown): a is number[] => Array.isArray(a) && a.every(finite);

/** The drawing with its graph changed, at the version that graph needs:
 * 3 with tangents, 2 without, the empty list left out so a graph with no
 * tangent is byte for byte what a version 2 pad wrote. Every change to a
 * graph's tangents goes through this, so the version never disagrees with
 * the data (the server refuses one that does). */
export function withGraph(d: Drawing, g: Graph): Drawing {
  if (g.t && !g.t.length) {
    const { t: _none, ...rest } = g;
    g = rest;
  }
  return { ...d, v: g.t ? 3 : 2, g };
}

/** A graph as stored, or null when it is not the pad's. */
export function readGraph(raw: unknown): Graph | null {
  if (!raw || typeof raw !== 'object') return null;
  const g = raw as Partial<Graph>;
  const scale = (n: unknown) => finite(n) && n > 0 && n >= 1 / LIMITS.scale && n <= LIMITS.scale;
  if (!numbers(g.o) || g.o.length !== 2 || !scale(g.x) || !scale(g.y) || typeof g.lx !== 'string' || typeof g.ly !== 'string' || !Array.isArray(g.s)) {
    return null;
  }
  const s: Series[] = [];
  for (const one of g.s.slice(0, LIMITS.series)) {
    if (!one || !numbers(one.p) || one.p.length % 2 !== 0) return null;
    s.push(one.j && JOINS.includes(one.j) ? { p: one.p, j: one.j } : { p: one.p });
  }
  if (!s.length) s.push({ p: [] });
  const out: Graph = { o: [g.o[0]!, g.o[1]!], x: g.x!, y: g.y!, lx: g.lx.slice(0, LIMITS.axisLabel), ly: g.ly.slice(0, LIMITS.axisLabel), s };
  if (g.t !== undefined) {
    if (!Array.isArray(g.t) || !g.t.length || g.t.length > LIMITS.tangents) return null;
    const t: Tangent[] = [];
    for (const one of g.t) {
      if (!one || !numbers(one.p) || one.p.length !== 2 || !finite(one.m)) return null;
      t.push({ p: [one.p[0]!, one.p[1]!], m: one.m });
    }
    out.t = t;
  }
  return out;
}

/** A drawing as the server returned it, or null when it is not the pad's
 * (a damaged one, or a later version than this copy of the pad knows): the
 * pad then shows its picture, or starts afresh, rather than failing. Both
 * versions open: version 1 as it always did, version 2 with its graph. */
export function readDrawing(raw: unknown): Drawing | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Partial<Drawing>;
  if (typeof d.w !== 'number' || typeof d.h !== 'number' || !Array.isArray(d.items)) return null;
  let g: Graph | null = null;
  if (d.v === 1) {
    if ((d.bg !== 'grid' && d.bg !== 'plain') || d.g !== undefined) return null;
  } else if (d.v === 2 || d.v === 3) {
    // Version 3 is exactly a graph with tangents, 2 one without: either
    // way round the drawing is not one this pad wrote.
    if (d.bg !== 'graph' || !(g = readGraph(d.g)) || !!g.t !== (d.v === 3)) return null;
  } else {
    return null;
  }
  const kinds: Kind[] = ['pen', 'line', 'rect', 'ellipse', 'arrow', 'text'];
  const items = d.items.filter(
    (it): it is Item => !!it && kinds.includes(it.k) && Array.isArray(it.p) && it.p.length >= 2 && it.p.length % 2 === 0 && typeof it.s === 'number',
  );
  return g ? { v: g.t ? 3 : 2, w: d.w, h: d.h, bg: 'graph', items, g } : { v: 1, w: d.w, h: d.h, bg: d.bg as Background, items };
}

/** A number as a graph keeps it: floating-point noise taken off, so the
 * point at three small squares of 0.5 a big square is 0.3, not
 * 0.30000000000000004, and a check against the table can be exact. */
export function clean(n: number): number {
  return Number(n.toPrecision(12)) || 0;
}

/** Where a value on the graph is on the page. */
export function graphToPage(g: Graph, vx: number, vy: number): [number, number] {
  return [g.o[0]! + (vx / g.x) * BIG, g.o[1]! - (vy / g.y) * BIG];
}

/** The value on the graph at a place on the page, unsnapped. */
export function pageToGraph(g: Graph, px: number, py: number): [number, number] {
  return [((px - g.o[0]!) / BIG) * g.x, ((g.o[1]! - py) / BIG) * g.y];
}

/** The value at the small-grid corner nearest a place on the page: a
 * whole number of small squares from the origin, each a fifth of the
 * scale, as a point is plotted on graph paper. */
export function snapPoint(g: Graph, px: number, py: number): [number, number] {
  const i = Math.round((px - g.o[0]!) / SMALL);
  const j = Math.round((g.o[1]! - py) / SMALL);
  return [clean((i * g.x) / FINE), clean((j * g.y) / FINE)];
}

/** The origin snapped to the nearest corner of a big square on the page,
 * so the axes run along bold lines and every tick falls on one. */
export function snapOrigin(px: number, py: number, w = PAGE_W, h = PAGE_H): number[] {
  const clamp = (n: number, hi: number) => Math.max(0, Math.min(Math.floor(hi / BIG) * BIG, Math.round(n / BIG) * BIG));
  return [clamp(px, w), clamp(py, h)];
}

/** How far a plotted point's mark reaches from its centre, in page units:
 * about 3 pixels on a phone, big enough that a second set's mark is seen
 * at a glance (at 7 the dot was missed on a phone, the owner 2026-11-15) and
 * still well inside a big square, so a mark covers no other point. */
export const MARK = 9;

/** How far a tangent runs each way from its point, in page units: three
 * big squares, as long as a student's ruler line usually is, clipped to
 * the page. */
export const TANGENT_HALF = 3 * BIG;

/** The page's unit direction of a line of gradient m on this graph: a big
 * square is g.x across and g.y up, so m in the graph's units is
 * m × g.x / g.y in page squares, and up on the page is minus y. */
export function tangentDirection(g: Graph, m: number): [number, number] {
  const s = (m * g.x) / g.y;
  const len = Math.hypot(1, s);
  return [1 / len, -s / len];
}

/** A tangent's two ends on a w by h page: `half` page units each way from
 * its point along its gradient, cut where it leaves the page
 * (Liang-Barsky), so neither the pad nor the picture draws past an edge.
 * Its point is always on the page, so some of it always is. */
export function tangentEnds(g: Graph, t: Tangent, w: number, h: number, half: number = TANGENT_HALF): [number, number, number, number] {
  const [px, py] = graphToPage(g, t.p[0]!, t.p[1]!);
  const [ux, uy] = tangentDirection(g, t.m);
  let lo = -half;
  let hi = half;
  const cut = (p: number, q: number) => {
    // Along the line x = px + k·ux the page's edge at q - p·k ≥ 0.
    if (p === 0) return;
    const k = q / p;
    if (p < 0) lo = Math.max(lo, k);
    else hi = Math.min(hi, k);
  };
  cut(-ux, px);
  cut(ux, w - px);
  cut(-uy, py);
  cut(uy, h - py);
  if (lo > hi) lo = hi = 0;
  return [px + lo * ux, py + lo * uy, px + hi * ux, py + hi * uy];
}

/** Which tangent the press at (x,y) is on, within reach of its line, or
 * -1: the nearest, so two tangents that cross are told apart. */
export function tangentAt(d: Drawing, x: number, y: number, reach: number): number {
  const g = d.g;
  let best = -1;
  let bestD = reach;
  g?.t?.forEach((t, i) => {
    const [ax, ay, bx, by] = tangentEnds(g, t, d.w, d.h);
    const dist = segmentDistance(x, y, ax, ay, bx, by);
    if (dist <= bestD) {
      bestD = dist;
      best = i;
    }
  });
  return best;
}

/** The graph with every point the eraser at (x,y) touches taken out, or
 * the same graph when it touches none. */
export function erasePoints(g: Graph, x: number, y: number, r: number): Graph {
  let changed = false;
  const s = g.s.map((one) => {
    const p: number[] = [];
    for (let i = 0; i < one.p.length; i += 2) {
      const [px, py] = graphToPage(g, one.p[i]!, one.p[i + 1]!);
      if (Math.hypot(px - x, py - y) <= r + MARK) changed = true;
      else p.push(one.p[i]!, one.p[i + 1]!);
    }
    return p.length === one.p.length ? one : { ...one, p };
  });
  return changed ? { ...g, s } : g;
}

/** Clear: every item, plotted point and tangent gone; the paper, the axes
 * and their scales stay, as a student who starts again keeps them. */
export function cleared(d: Drawing): Drawing {
  if (!d.g) return { ...d, items: [] };
  const { t: _gone, ...g } = d.g;
  return withGraph({ ...d, items: [] }, { ...g, s: [{ p: [] }] });
}

/** Rounds to a tenth of a page unit: finer than any screen shows, and a
 * third the characters of a float. */
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Thins a pen stroke (Ramer-Douglas-Peucker): a finger moving across a
 * phone reports a point every few pixels, most of them on a straight line
 * between their neighbours. Keeping only the corners makes the strokes a
 * fraction of the size with no difference anyone can see. */
export function thin(points: readonly number[], tolerance = 0.8): number[] {
  const n = points.length / 2;
  if (n <= 2) return points.map(r1);
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: Array<[number, number]> = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let worst = -1;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = segmentDistance(points[2 * i]!, points[2 * i + 1]!, points[2 * a]!, points[2 * a + 1]!, points[2 * b]!, points[2 * b + 1]!);
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (worst > tolerance && at > 0) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(r1(points[2 * i]!), r1(points[2 * i + 1]!));
  return out;
}

/** Distance from (px,py) to the segment (ax,ay)-(bx,by). */
export function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** An item finished on the pad, as it is kept: a pen stroke thinned, every
 * number rounded, a label's text trimmed to the limit. */
export function finish(it: Item): Item {
  const out: Item = { k: it.k, s: it.s, p: it.k === 'pen' ? thin(it.p) : it.p.map(r1) };
  if (it.k === 'text') out.t = (it.t ?? '').trim().slice(0, LIMITS.label);
  if (it.l && it.l.length === 2) out.l = it.l.map(r1);
  return out;
}

/** A shape too small to be meant (a tap with the line tool) is dropped. */
export function worthKeeping(it: Item): boolean {
  if (it.k === 'text') return !!it.t?.trim();
  if (it.k === 'pen') return it.p.length >= 2;
  return Math.hypot(it.p[2]! - it.p[0]!, it.p[3]! - it.p[1]!) >= 4;
}

/** How far a label's words sit from the end of its leader line. */
export const LABEL_GAP = 6;
/** The least room a label keeps from the page's edge, so no letter is
 * touched by it in the picture a marker sees. */
export const LABEL_MARGIN = 4;
/** The most lines a label is wrapped onto before it is made smaller. */
export const LABEL_LINES = 3;
/** Line spacing of a wrapped label, in text sizes. */
export const LABEL_LEADING = 1.2;

// Character widths, in hundredths of the text size, for the printable
// ASCII characters (space to ~): the wider of Inter (the website's font,
// measured in Chromium) and Arial, each rounded up. The pad has no font
// measure that agrees on all three surfaces (the apps' react-native-svg
// has none at all, and the picture is drawn on a canvas), so the website,
// both apps and the picture all use this one estimate and place labels
// alike. Erring wide is the safe way: a label placed for a little more
// width than it needs still fits.
const ASCII_WIDTHS = [
  29, 29, 47, 64, 65, 99, 67, 30, 37, 37, 51, 67, 29, 46, 29, 36, 64, 56, 61, 62, 65, 60, 62, 57, 62, 62, 29, 31, 67, 67, 67, 56,
  102, 69, 67, 73, 73, 67, 62, 78, 75, 28, 58, 68, 57, 91, 76, 78, 67, 78, 73, 67, 65, 75, 69, 99, 69, 68, 63, 37, 36, 37, 48, 56,
  34, 57, 62, 58, 62, 59, 37, 62, 60, 25, 25, 55, 25, 88, 60, 60, 62, 62, 38, 53, 33, 60, 57, 82, 55, 57, 56, 43, 34, 43, 67,
];
/** A little slack over the table for the phones' own system fonts (San
 * Francisco runs a touch wider than Inter in places; Roboto narrower). */
const WIDTH_SLACK = 1.06;

/** One character's estimated width, in text sizes. Anything outside ASCII
 * (−, ×, Greek, superscripts) is taken as wide as the widest of those in
 * Inter, about two thirds; East Asian scripts and emoji as a full square. */
function charWidth(code: number): number {
  if (code >= 32 && code < 127) return ASCII_WIDTHS[code - 32]! / 100;
  return code >= 0x2e80 ? 1 : 0.7;
}

/** The estimated width of a label's text at a size, in page units. */
export function labelWidth(text: string, size: number = LABEL_SIZE): number {
  let em = 0;
  for (const ch of text) em += charWidth(ch.codePointAt(0)!);
  return em * size * WIDTH_SLACK;
}

/** Which side of its place a label's text would read to, given its leader:
 * away from the thing it names, as a biology drawing's labels do. Only the
 * side the student meant: labelLayout moves it when the page has no room
 * there. */
export function labelAnchor(it: Item): 'start' | 'end' {
  return it.l && it.l[0]! > it.p[0]! ? 'end' : 'start';
}

/** How a label is drawn: its lines with their centres, the side of x the
 * text reads from (SVG's text-anchor), its size, and the room it was
 * fitted to (the picture's canvas squeezes a line to it, so a font wider
 * than the estimate is still kept on the page). */
export interface LabelLayout {
  a: 'start' | 'end';
  x: number;
  lines: string[];
  /** Each line's vertical centre. */
  y: number[];
  z: number;
  room: number;
}

/** The lines of words split into at most `n` lines, as evenly as they go:
 * the split whose widest line is narrowest. A label is at most 80
 * characters, so trying every split for three lines is a few hundred
 * sums. */
function wrap(words: readonly string[], n: number): { lines: string[]; widest: number } {
  const join = (a: number, b: number) => words.slice(a, b).join(' ');
  const one = (s: string) => labelWidth(s);
  const all = join(0, words.length);
  let best = { lines: [all], widest: one(all) };
  const k = words.length;
  if (n >= 2) {
    for (let i = 1; i < k; i++) {
      const lines = [join(0, i), join(i, k)];
      const widest = Math.max(...lines.map(one));
      if (widest < best.widest) best = { lines, widest };
      if (n >= 3) {
        for (let j = i + 1; j < k; j++) {
          const three = [join(0, i), join(i, j), join(j, k)];
          const w3 = Math.max(...three.map(one));
          if (w3 < best.widest) best = { lines: three, widest: w3 };
        }
      }
    }
  }
  return best;
}

/** Where a label is drawn on a w by h page so that all of it is on the
 * page. Worked out at draw time from the stored item, so a drawing saved
 * before this, with a long label near an edge, shows whole too, and its
 * data is never rewritten.
 *
 * In order, the first that fits: one line on the side the student meant
 * (away from the leader), one line on the other side, then two and three
 * lines on either; and last, three lines on the roomier side made smaller.
 * Text on the leader's own side is lifted off the line, above it or below
 * it as the leader leaves, so the line still runs clear to the point it
 * names. The leader itself is never moved. */
export function labelLayout(it: Item, w: number = PAGE_W, h: number = PAGE_H): LabelLayout {
  const text = (it.t ?? '').trim();
  const words = text.split(/\s+/).filter(Boolean);
  const px = Math.max(LABEL_MARGIN, Math.min(w - LABEL_MARGIN, it.p[0]!));
  const py = it.p[1]!;
  const meant = labelAnchor(it);
  const other: 'start' | 'end' = meant === 'start' ? 'end' : 'start';
  const xOf = (a: 'start' | 'end') => (a === 'start' ? Math.min(w - LABEL_MARGIN, px + LABEL_GAP) : Math.max(LABEL_MARGIN, px - LABEL_GAP));
  const roomOf = (a: 'start' | 'end') => (a === 'start' ? w - LABEL_MARGIN - xOf(a) : xOf(a) - LABEL_MARGIN);

  let a: 'start' | 'end' = meant;
  let lines = [text];
  let z = LABEL_SIZE;
  search: {
    for (let n = 1; n <= LABEL_LINES; n++) {
      const best = wrap(words, n);
      for (const side of [meant, other]) {
        if (best.widest <= roomOf(side)) {
          a = side;
          lines = best.lines;
          break search;
        }
      }
    }
    // Too long for either side even on three lines (one long run of
    // characters with no spaces): smaller, as the last resort.
    a = roomOf(meant) >= roomOf(other) ? meant : other;
    const best = wrap(words, LABEL_LINES);
    lines = best.lines;
    z = (LABEL_SIZE * roomOf(a)) / Math.max(1, best.widest);
  }

  const step = z * LABEL_LEADING;
  const block = (lines.length - 1) * step;
  // Lines' centres, the block centred on the label's place; on the
  // leader's side, the block's near edge a gap off the line, on the side
  // the leader does not go (above when it goes down to its point).
  let top = py - block / 2;
  if (a !== meant && it.l) {
    const above = py - LABEL_GAP - z / 2 - block;
    const below = py + LABEL_GAP + z / 2;
    const down = it.l[1]! >= py;
    const fitsAbove = above - z / 2 >= LABEL_MARGIN;
    const fitsBelow = below + block + z / 2 <= h - LABEL_MARGIN;
    top = (down ? fitsAbove || !fitsBelow : !fitsBelow && fitsAbove) ? above : below;
  }
  // And wholly on the page top to bottom, whatever the place.
  top = Math.max(LABEL_MARGIN + z / 2, Math.min(h - LABEL_MARGIN - z / 2 - block, top));
  return { a, x: xOf(a), lines, y: lines.map((_, i) => top + i * step), z, room: roomOf(a) };
}

/** The SVG path of an item's lines (a label's leader line; its text is drawn
 * apart). Shapes go corner to corner as drawn. */
export function itemPath(it: Item): string {
  const p = it.p;
  switch (it.k) {
    case 'pen': {
      if (p.length === 2) return `M${p[0]!} ${p[1]!}l0.01 0`; // a dot
      let d = `M${p[0]!} ${p[1]!}`;
      for (let i = 2; i < p.length; i += 2) d += `L${p[i]!} ${p[i + 1]!}`;
      return d;
    }
    case 'line':
      return `M${p[0]!} ${p[1]!}L${p[2]!} ${p[3]!}`;
    case 'rect': {
      const [x1, y1, x2, y2] = p as [number, number, number, number];
      return `M${x1} ${y1}H${x2}V${y2}H${x1}Z`;
    }
    case 'ellipse': {
      const cx = (p[0]! + p[2]!) / 2;
      const cy = (p[1]! + p[3]!) / 2;
      const rx = Math.abs(p[2]! - p[0]!) / 2;
      const ry = Math.abs(p[3]! - p[1]!) / 2;
      return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
    }
    case 'arrow': {
      const [x1, y1, x2, y2] = p as [number, number, number, number];
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const head = Math.max(14, it.s * 4);
      const a1 = ang + Math.PI - 0.45;
      const a2 = ang + Math.PI + 0.45;
      return `M${x1} ${y1}L${x2} ${y2}M${r1(x2 + head * Math.cos(a1))} ${r1(y2 + head * Math.sin(a1))}L${x2} ${y2}L${r1(x2 + head * Math.cos(a2))} ${r1(y2 + head * Math.sin(a2))}`;
    }
    case 'text':
      return it.l ? `M${p[0]!} ${p[1]!}L${it.l[0]!} ${it.l[1]!}` : '';
  }
}

/** The graph paper's lines as one path. */
export function gridPath(w = PAGE_W, h = PAGE_H, step = GRID): string {
  let d = '';
  for (let x = step; x < w; x += step) d += `M${x} 0V${h}`;
  for (let y = step; y < h; y += step) d += `M0 ${y}H${w}`;
  return d;
}

/** Whether the eraser at (x,y), of radius r, touches the item on a w by h
 * page. */
export function touches(it: Item, x: number, y: number, r: number, w: number = PAGE_W, h: number = PAGE_H): boolean {
  const reach = r + it.s / 2;
  const p = it.p;
  const near = (ax: number, ay: number, bx: number, by: number) => segmentDistance(x, y, ax, ay, bx, by) <= reach;
  switch (it.k) {
    case 'pen':
      if (p.length === 2) return Math.hypot(x - p[0]!, y - p[1]!) <= reach;
      for (let i = 2; i < p.length; i += 2) if (near(p[i - 2]!, p[i - 1]!, p[i]!, p[i + 1]!)) return true;
      return false;
    case 'line':
    case 'arrow':
      return near(p[0]!, p[1]!, p[2]!, p[3]!);
    case 'rect': {
      const [x1, y1, x2, y2] = p as [number, number, number, number];
      return near(x1, y1, x2, y1) || near(x2, y1, x2, y2) || near(x2, y2, x1, y2) || near(x1, y2, x1, y1);
    }
    case 'ellipse': {
      // On the outline, not inside: a circle drawn round something else
      // must not go when the eraser passes over what is inside it.
      const cx = (p[0]! + p[2]!) / 2;
      const cy = (p[1]! + p[3]!) / 2;
      const rx = Math.max(1, Math.abs(p[2]! - p[0]!) / 2);
      const ry = Math.max(1, Math.abs(p[3]! - p[1]!) / 2);
      const steps = 48;
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * 2 * Math.PI;
        const b = ((i + 1) / steps) * 2 * Math.PI;
        if (near(cx + rx * Math.cos(a), cy + ry * Math.sin(a), cx + rx * Math.cos(b), cy + ry * Math.sin(b))) return true;
      }
      return false;
    }
    case 'text': {
      // Where the words are drawn, not where they were placed: a label
      // moved off an edge is erased where the student sees it.
      const lay = labelLayout(it, w, h);
      const inText = lay.lines.some((line, i) => {
        const lw = labelWidth(line, lay.z);
        const left = lay.a === 'start' ? lay.x : lay.x - lw;
        return x >= left - r && x <= left + lw + r && Math.abs(y - lay.y[i]!) <= lay.z / 2 + r;
      });
      return inText || (!!it.l && near(p[0]!, p[1]!, it.l[0]!, it.l[1]!));
    }
  }
}

/** The drawing with every item the eraser touches at (x,y) taken out: an
 * eraser of whole strokes, which keeps the drawing a list of strokes that
 * can still be changed, never a picture with holes in it. */
export function erase(d: Drawing, x: number, y: number, r: number): Drawing {
  const items = d.items.filter((it) => !touches(it, x, y, r, d.w, d.h));
  let g = d.g && erasePoints(d.g, x, y, r);
  // A tangent goes whole when the eraser touches its line, as a stroke
  // does; its triangle and label are drawn from it, so they go with it.
  if (g?.t) {
    const kept = g.t.filter((t) => {
      const [ax, ay, bx, by] = tangentEnds(g!, t, d.w, d.h);
      return segmentDistance(x, y, ax, ay, bx, by) > r + 1;
    });
    if (kept.length !== g.t.length) g = { ...g, t: kept };
  }
  if (items.length === d.items.length && g === d.g) return d;
  return g ? withGraph({ ...d, items }, g) : { ...d, items };
}

/** How big the drawing is against the server's limits. */
export function measure(d: Drawing): { bytes: number; items: number; points: number } {
  let points = 0;
  for (const it of d.items) points += it.p.length / 2 + (it.l ? it.l.length / 2 : 0);
  points += plotted(d) + tangents(d);
  return { bytes: new TextEncoder().encode(JSON.stringify(d)).length, items: d.items.length, points };
}

/** Whether anything more may be drawn. */
export function full(d: Drawing): boolean {
  const m = measure(d);
  return m.bytes > LIMITS.strokesBytes * 0.95 || m.items >= LIMITS.items || m.points >= LIMITS.points;
}

/** Undo and redo: every change is a new drawing, kept whole. Drawings are a
 * few kilobytes, so whole copies are simpler and safer than a list of
 * changes to replay, and the pad keeps the last 100. */
export interface History {
  past: Drawing[];
  now: Drawing;
  future: Drawing[];
}

const DEPTH = 100;

export function startHistory(d: Drawing): History {
  return { past: [], now: d, future: [] };
}

export function change(h: History, next: Drawing): History {
  if (next === h.now) return h;
  return { past: [...h.past, h.now].slice(-DEPTH), now: next, future: [] };
}

export function undo(h: History): History {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), now: h.past[h.past.length - 1]!, future: [h.now, ...h.future] };
}

export function redo(h: History): History {
  if (!h.future.length) return h;
  return { past: [...h.past, h.now], now: h.future[0]!, future: h.future.slice(1) };
}

/** A key for a new drawing: the name its device gives it, so the same
 * drawing sent twice by a queue on a weak connection is saved once
 * (internal/drawings, CheckKey). `random` fills bytes: crypto.getRandomValues
 * in a browser, expo-crypto's in the apps. */
export function newKey(random: (bytes: Uint8Array) => Uint8Array): string {
  const bytes = random(new Uint8Array(12));
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let out = '';
  for (const b of bytes) out += abc[b & 63];
  return 'd' + out + Date.now().toString(36);
}

/** The pad's colours: pencil on paper. */
export const INK = '#1f2328';
export const GRID_INK = '#c9d6e3';
/** Graph paper's fine and bold lines: both far paler than the server's
 * test for ink (internal/drawings, HasInk), so a blank sheet is no
 * drawing; the axes are in INK. */
export const FINE_INK = '#dfe7ef';
export const BOLD_INK = '#a9bccd';
export const PAPER = '#ffffff';
