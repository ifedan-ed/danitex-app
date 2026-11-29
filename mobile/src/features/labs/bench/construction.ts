// Copied from web/src/labs/construction.ts; keep the two in step (the
// test labs-e-construction.test.ts fails when they part).
// The construction sheet's geometry, apart from React
// (docs/labs-and-atlas.md, "Geometrical construction"): what a pencil, a
// ruler, a pair of compasses and a protractor do on paper. Lines and arcs
// are kept exactly as drawn; where they cross is worked out here, and so is
// where a pencil or a compass point comes to rest when it is put down near
// something. Nothing in this file says a length or an angle to the learner:
// the measuring functions are what the instruments' drawn scales show, and
// are used by the bench only to place a mark on a scale.
//
// Lengths are in millimetres and angles in radians, in the sheet's own
// frame: x to the right, y down the page, as SVG has it.

import type { Practical as PublicPractical } from '@/api/prep';

export type ConstructionLab = NonNullable<NonNullable<PublicPractical['lab']>['construction']>;

export interface Pt { x: number; y: number }

// What the pencil has left on the paper, in the order it was drawn. An arc
// runs from the angle `from` through `sweep` (signed, never more than a
// whole turn). A label names the point at `p`; it is an item of its own so
// that Undo takes back a name the same way it takes back a line.
export type Item =
  | { kind: 'line'; a: Pt; b: Pt }
  | { kind: 'arc'; c: Pt; r: number; from: number; sweep: number }
  | { kind: 'point'; p: Pt }
  | { kind: 'label'; p: Pt; text: string };
export type Line = Extract<Item, { kind: 'line' }>;
export type Arc = Extract<Item, { kind: 'arc' }>;

// A ruler lying on the sheet: its zero mark at `zero`, its edge along `dir`.
export interface Ruler { zero: Pt; dir: number }
// A protractor: its centre mark, the direction of its 0° line, and which
// side of that line its semicircle lies (turned over, the other).
export interface Protractor { centre: Pt; dir: number; flipped: boolean }

export const TURN = 2 * Math.PI;
export const RULER_MM = 200;
export const PROTRACTOR_MM = 50;
// Two places closer than this are one place: far below anything an eye or
// a pencil can tell apart, far above floating-point noise.
const SAME = 0.02;
// A line or an arc is taken to reach a crossing this far past its end: a
// pencil line is half a millimetre wide, and an arc drawn "just to" a line
// touches it on paper.
const REACH_PAST_END = 0.4;

export const dist = (a: Pt, b: Pt): number => Math.hypot(b.x - a.x, b.y - a.y);
export const angleTo = (from: Pt, to: Pt): number => Math.atan2(to.y - from.y, to.x - from.x);
export const along = (from: Pt, dir: number, d: number): Pt => ({ x: from.x + d * Math.cos(dir), y: from.y + d * Math.sin(dir) });
const same = (a: Pt, b: Pt): boolean => dist(a, b) < SAME;
// An angle brought into (−π, π].
export const wrap = (a: number): number => {
  const w = ((a + Math.PI) % TURN + TURN) % TURN - Math.PI;
  return w === -Math.PI ? Math.PI : w;
};

// The end of an arc, and whether a direction from its centre falls on the
// drawn part of it (a little past either end counts, as above).
export const arcEnd = (a: Arc): Pt => along(a.c, a.from + a.sweep, a.r);
export function onArc(a: Arc, angle: number): boolean {
  if (Math.abs(a.sweep) >= TURN - 1e-9) return true;
  const slack = REACH_PAST_END / a.r;
  // How far round from the start, in the direction the arc was drawn.
  const turned = ((a.sweep >= 0 ? angle - a.from : a.from - angle) % TURN + TURN) % TURN;
  return turned <= Math.abs(a.sweep) + slack || turned >= TURN - slack;
}

// Where a point lies along a line, as a fraction of it (0 at a, 1 at b),
// and whether that is on the drawn part.
function fraction(l: Line, p: Pt): number {
  const dx = l.b.x - l.a.x;
  const dy = l.b.y - l.a.y;
  return ((p.x - l.a.x) * dx + (p.y - l.a.y) * dy) / (dx * dx + dy * dy);
}
function onLine(l: Line, t: number): boolean {
  const slack = REACH_PAST_END / dist(l.a, l.b);
  return t >= -slack && t <= 1 + slack;
}

// Where two drawn lines cross, if they do.
export function lineLine(p: Line, q: Line): Pt[] {
  const rx = p.b.x - p.a.x;
  const ry = p.b.y - p.a.y;
  const sx = q.b.x - q.a.x;
  const sy = q.b.y - q.a.y;
  const cross = rx * sy - ry * sx;
  // Parallel, or as near as makes the crossing meaningless.
  if (Math.abs(cross) < 1e-9 * Math.hypot(rx, ry) * Math.hypot(sx, sy)) return [];
  const t = ((q.a.x - p.a.x) * sy - (q.a.y - p.a.y) * sx) / cross;
  const u = ((q.a.x - p.a.x) * ry - (q.a.y - p.a.y) * rx) / cross;
  return onLine(p, t) && onLine(q, u) ? [{ x: p.a.x + t * rx, y: p.a.y + t * ry }] : [];
}

// Where a whole line through a and b meets a whole circle: none, one (a
// tangent) or two.
function lineCircle(a: Pt, b: Pt, c: Pt, r: number): Pt[] {
  const len = dist(a, b);
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  // The foot of the perpendicular from the centre, and how far it is.
  const t = (c.x - a.x) * ux + (c.y - a.y) * uy;
  const foot = { x: a.x + t * ux, y: a.y + t * uy };
  const off = dist(foot, c);
  if (off > r + SAME) return [];
  const half = Math.sqrt(Math.max(0, r * r - off * off));
  if (half < SAME) return [foot];
  return [{ x: foot.x - half * ux, y: foot.y - half * uy }, { x: foot.x + half * ux, y: foot.y + half * uy }];
}

// Where a drawn line crosses a drawn arc.
export function lineArc(l: Line, a: Arc): Pt[] {
  return lineCircle(l.a, l.b, a.c, a.r).filter((p) => onLine(l, fraction(l, p)) && onArc(a, angleTo(a.c, p)));
}

// Where two drawn arcs cross.
export function arcArc(p: Arc, q: Arc): Pt[] {
  const d = dist(p.c, q.c);
  // The same centre (never a single crossing), too far apart, or one inside the other.
  if (d < SAME || d > p.r + q.r + SAME || d < Math.abs(p.r - q.r) - SAME) return [];
  // From p's centre towards q's: `a` to the chord between the crossings, `h` half that chord.
  const a = (d * d + p.r * p.r - q.r * q.r) / (2 * d);
  const h = Math.sqrt(Math.max(0, p.r * p.r - a * a));
  const ux = (q.c.x - p.c.x) / d;
  const uy = (q.c.y - p.c.y) / d;
  const mid = { x: p.c.x + a * ux, y: p.c.y + a * uy };
  const both = h < SAME ? [mid] : [{ x: mid.x - h * uy, y: mid.y + h * ux }, { x: mid.x + h * uy, y: mid.y - h * ux }];
  return both.filter((x) => onArc(p, angleTo(p.c, x)) && onArc(q, angleTo(q.c, x)));
}

// The drawing as the instruments meet it: its lines and arcs, every place
// a pencil has made a point of (a marked point, or the end of a line), and
// every place two drawn things cross. Worked out once for a drawing, not on
// every movement of the pointer.
export interface Figure {
  lines: Line[];
  arcs: Arc[];
  points: Pt[];
  crossings: Pt[];
  // The point each name is on now: a name given again has moved, and a
  // point named again has been renamed.
  labels: { p: Pt; text: string }[];
}

function addOnce(list: Pt[], p: Pt): void {
  if (!list.some((q) => same(p, q))) list.push(p);
}

export function figureOf(items: readonly Item[]): Figure {
  const lines: Line[] = [];
  const arcs: Arc[] = [];
  const points: Pt[] = [];
  const crossings: Pt[] = [];
  let labels: { p: Pt; text: string }[] = [];
  for (const it of items) {
    if (it.kind === 'line') {
      lines.push(it);
      addOnce(points, it.a);
      addOnce(points, it.b);
    } else if (it.kind === 'arc') arcs.push(it);
    else if (it.kind === 'point') addOnce(points, it.p);
    else labels = [...labels.filter((l) => l.text !== it.text && !same(l.p, it.p)), { p: it.p, text: it.text }];
  }
  lines.forEach((l, i) => {
    for (const m of lines.slice(i + 1)) lineLine(l, m).forEach((p) => addOnce(crossings, p));
    for (const a of arcs) lineArc(l, a).forEach((p) => addOnce(crossings, p));
  });
  arcs.forEach((a, i) => {
    for (const b of arcs.slice(i + 1)) arcArc(a, b).forEach((p) => addOnce(crossings, p));
  });
  return { lines, arcs, points, crossings, labels };
}

// The nearest place on a drawn line or arc.
function nearestOnLine(l: Line, p: Pt): Pt {
  const t = Math.min(1, Math.max(0, fraction(l, p)));
  return { x: l.a.x + t * (l.b.x - l.a.x), y: l.a.y + t * (l.b.y - l.a.y) };
}
function nearestOnArc(a: Arc, p: Pt): Pt {
  const angle = angleTo(a.c, p);
  if (onArc(a, angle)) return along(a.c, angle, a.r);
  const end = arcEnd(a);
  const start = along(a.c, a.from, a.r);
  return dist(p, start) <= dist(p, end) ? start : end;
}

// The mark of a lying ruler nearest a place: a whole millimetre along its
// edge, from 0 to its length.
export function rulerMark(r: Ruler, p: Pt): Pt {
  const t = (p.x - r.zero.x) * Math.cos(r.dir) + (p.y - r.zero.y) * Math.sin(r.dir);
  return along(r.zero, r.dir, Math.min(RULER_MM, Math.max(0, Math.round(t))));
}

// The side of its 0° line a protractor's scale is on: −1 when its angles
// open anticlockwise on the page, +1 when it is turned over.
const side = (pr: Protractor): number => (pr.flipped ? 1 : -1);

// What a protractor's outer scale shows for a place on the sheet: the angle
// at its centre from the 0° line round to that place, in degrees from 0 to
// 180, or null for a place on the other side of the line (off the scale).
export function protractorDegrees(pr: Protractor, p: Pt): number | null {
  const turned = wrap(angleTo(pr.centre, p) - pr.dir) * side(pr);
  const deg = (turned * 180) / Math.PI;
  // The two ends of the 0° line are on the scale, whichever way rounding fell.
  if (deg < -0.5) return deg < -179.5 ? 180 : null;
  return Math.min(180, Math.max(0, deg));
}

// The place on a protractor's rim at a reading of its outer scale.
export const protractorRim = (pr: Protractor, degrees: number): Pt =>
  along(pr.centre, pr.dir + side(pr) * (degrees * Math.PI) / 180, PROTRACTOR_MM);

// The degree mark on a protractor's rim nearest a place, if the place is on
// its side of the line.
export function protractorMark(pr: Protractor, p: Pt): Pt | null {
  const deg = protractorDegrees(pr, p);
  return deg === null ? null : protractorRim(pr, Math.round(deg));
}

// Where something put down near `p` comes to rest, and on what: the
// nearest point already made or crossing, else a mark of an instrument
// lying there, else the drawn line or arc itself, else nowhere in
// particular. That is the order they are tried in: a pencil aimed at a
// corner means the corner, not the line leading to it.
export interface Snap { p: Pt; to: 'point' | 'crossing' | 'mark' | 'curve' | 'free' }
export interface Lying { ruler?: Ruler | null; protractor?: Protractor | null }

function nearest(p: Pt, among: readonly Pt[], reach: number): Pt | null {
  let best: Pt | null = null;
  let bestD = reach;
  for (const q of among) {
    const d = dist(p, q);
    if (d <= bestD) {
      best = q;
      bestD = d;
    }
  }
  return best;
}

export function snap(p: Pt, fig: Figure, reach: number, lying: Lying = {}): Snap {
  const point = nearest(p, fig.points, reach);
  const crossing = nearest(p, fig.crossings, reach);
  // A crossing that has been marked is a point: the point wins a tie.
  if (point && (!crossing || dist(p, point) <= dist(p, crossing))) return { p: point, to: 'point' };
  if (crossing) return { p: crossing, to: 'crossing' };
  const marks: Pt[] = [];
  if (lying.ruler) marks.push(rulerMark(lying.ruler, p));
  const degree = lying.protractor ? protractorMark(lying.protractor, p) : null;
  if (degree) marks.push(degree);
  const mark = nearest(p, marks, reach);
  if (mark) return { p: mark, to: 'mark' };
  const curve = nearest(p, [...fig.lines.map((l) => nearestOnLine(l, p)), ...fig.arcs.map((a) => nearestOnArc(a, p))], reach);
  if (curve) return { p: curve, to: 'curve' };
  return { p, to: 'free' };
}

// The direction a straight edge from `from` takes when it is swung towards
// `towards`: through a point or crossing if one lies within `reach` of the
// edge (the one nearest the pointer's own line), otherwise straight at the
// pointer. This is laying a ruler against two points.
export function aim(from: Pt, towards: Pt, fig: Figure, reach: number): number {
  const raw = angleTo(from, towards);
  let best = raw;
  let bestOff = reach;
  for (const q of [...fig.points, ...fig.crossings]) {
    const d = dist(from, q);
    // Too close to the start to fix a direction.
    if (d < 2) continue;
    const turn = wrap(angleTo(from, q) - raw);
    // Behind the edge, or far off it.
    if (Math.abs(turn) > Math.PI / 6) continue;
    // How far the target is from the edge as aimed.
    const off = Math.abs(Math.sin(turn)) * d;
    if (off <= bestOff) {
      best = angleTo(from, q);
      bestOff = off;
    }
  }
  return best;
}

// Where a pencil drawn from `from` along a ruler comes to rest when the
// hand stops at `towards`: on a point or crossing it has reached; else, on
// the edge aimed as above, where the edge meets a drawn line or arc beside
// the hand; else at the whole millimetre of the ruler nearest the hand.
export function pencilEnd(from: Pt, towards: Pt, fig: Figure, reach: number): Pt {
  const hit = snap(towards, fig, reach);
  if ((hit.to === 'point' || hit.to === 'crossing') && !same(hit.p, from)) return hit.p;
  const dir = aim(from, towards, fig, reach);
  const far = along(from, dir, 1000);
  const edge: Line = { kind: 'line', a: from, b: far };
  const meets = [
    ...fig.lines.flatMap((l) => lineLine(edge, l)),
    ...fig.arcs.flatMap((a) => lineArc(edge, a)),
  ].filter((p) => !same(p, from));
  const met = nearest(towards, meets, reach);
  if (met) return met;
  const t = (towards.x - from.x) * Math.cos(dir) + (towards.y - from.y) * Math.sin(dir);
  return along(from, dir, Math.max(0, Math.round(t)));
}

// An arc's sweep as the pencil leg is carried round to `angle`: it goes on
// from where it was by the shorter way, so a hand that goes round and round
// keeps drawing the same way, and stops at a whole turn.
export function sweepTo(from: number, sweep: number, angle: number): number {
  const step = wrap(angle - (from + sweep));
  return Math.min(TURN, Math.max(-TURN, sweep + step));
}

// The angle at `vertex` between the arms to `a` and `b`, in degrees.
export function angleAt(vertex: Pt, a: Pt, b: Pt): number {
  return (Math.abs(wrap(angleTo(vertex, b) - angleTo(vertex, a))) * 180) / Math.PI;
}

// The name on a point, if it has one.
export const nameAt = (fig: Figure, p: Pt): string | undefined => fig.labels.find((l) => same(l.p, p))?.text;

// Where a point's letter is written: a little way off, on the side away
// from the rest of the figure, so it does not sit on a line into the point.
export function labelPlace(fig: Figure, p: Pt, off = 4.2): Pt {
  const others = fig.points.filter((q) => !same(p, q));
  if (others.length === 0) return { x: p.x - off, y: p.y - off * 0.6 };
  const cx = others.reduce((s, q) => s + q.x, 0) / others.length;
  const cy = others.reduce((s, q) => s + q.y, 0) / others.length;
  const d = Math.hypot(p.x - cx, p.y - cy);
  if (d < SAME) return { x: p.x - off, y: p.y - off * 0.6 };
  return { x: p.x + ((p.x - cx) / d) * off, y: p.y + ((p.y - cy) / d) * off };
}

// How many of each thing the learner has put on the paper, and whether a
// figure was given on it, for the sheet's description.
export function described(items: readonly Item[], lab: ConstructionLab): string {
  const count = (kind: Item['kind'], one: string) => {
    const n = items.filter((i) => i.kind === kind).length;
    return `${n} ${one}${n === 1 ? '' : 's'}`;
  };
  const names = (lab.given?.points ?? []).map((p) => p.name).filter(Boolean);
  const given = lab.given ? ` A figure is given on it${names.length > 0 ? `, with the point${names.length === 1 ? '' : 's'} ${names.join(', ')}` : ''}.` : '';
  return `A sheet of plain paper, ${lab.width_cm} cm by ${lab.height_cm} cm.${given} Drawn on it: ${count('line', 'line')}, ${count('arc', 'arc')} and ${count('point', 'marked point')}.`;
}

// The names offered for points when the practical gives none.
export const defaultLabels: readonly string[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

// A figure the practical prints on the sheet before the learner begins
// ("the line AB and a point P not on it are given"): its points, lines and
// names as the same items a pencil leaves, in millimetres. They are kept
// apart from the learner's own strokes, so Undo and Clear never touch them,
// but the instruments meet both alike.
export type GivenFigure = NonNullable<ConstructionLab['given']>;

export function givenItems(given: GivenFigure | null | undefined): Item[] {
  if (!given) return [];
  const at = (i: number): Pt | undefined => {
    const p = given.points?.[i];
    return p ? { x: p.x_cm * 10, y: p.y_cm * 10 } : undefined;
  };
  const out: Item[] = [];
  for (const l of given.lines ?? []) {
    const a = at(l.from);
    const b = at(l.to);
    if (a && b) out.push({ kind: 'line', a, b });
  }
  (given.points ?? []).forEach((p, i) => {
    const place = at(i) as Pt;
    out.push({ kind: 'point', p: place });
    if (p.name) out.push({ kind: 'label', p: place, text: p.name });
  });
  return out;
}

// The learner's drawing as it is kept with their answer (qbank's
// ConstructionFigure): the strokes, with one-letter keys and places to a
// hundredth of a millimetre, because a drawing of a hundred strokes shares
// the answer's 20,000 characters with everything else in it. A line is
// (x, y) to (u, v); an arc its centre, radius r, starting angle f and
// sweep s; a point its place; a name its place and letter t.
export interface StoredStroke { k: 'l' | 'a' | 'p' | 'n'; x: number; y: number; u?: number; v?: number; r?: number; f?: number; s?: number; t?: string }
export interface StoredFigure { items: StoredStroke[] }
// The most strokes a drawing may have: the server refuses more.
export const MAX_STROKES = 200;

const mm = (n: number): number => Math.round(n * 100) / 100;
const turn = (n: number): number => Math.round(n * 10000) / 10000;

export function toStored(items: readonly Item[]): StoredFigure {
  return {
    items: items.map((it): StoredStroke => {
      if (it.kind === 'line') return { k: 'l', x: mm(it.a.x), y: mm(it.a.y), u: mm(it.b.x), v: mm(it.b.y) };
      // The starting angle is brought within a turn: only its direction matters.
      if (it.kind === 'arc') return { k: 'a', x: mm(it.c.x), y: mm(it.c.y), r: mm(it.r), f: turn(wrap(it.from)), s: turn(it.sweep) };
      if (it.kind === 'point') return { k: 'p', x: mm(it.p.x), y: mm(it.p.y) };
      return { k: 'n', x: mm(it.p.x), y: mm(it.p.y), t: it.text };
    }),
  };
}

// A stored drawing read back, for the sheet to go on from or to be shown
// beside a result. Anything that is not a stroke is left out rather than
// failing the page: the server has already refused what it would not keep.
export function fromStored(figure: unknown): Item[] {
  const strokes = (figure as { items?: unknown } | null | undefined)?.items;
  if (!Array.isArray(strokes)) return [];
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const out: Item[] = [];
  for (const raw of strokes.slice(0, MAX_STROKES)) {
    const s = raw as Partial<StoredStroke> | null;
    if (!s || typeof s.x !== 'number' || typeof s.y !== 'number' || !Number.isFinite(s.x) || !Number.isFinite(s.y)) continue;
    const p = { x: s.x, y: s.y };
    if (s.k === 'l') out.push({ kind: 'line', a: p, b: { x: num(s.u), y: num(s.v) } });
    else if (s.k === 'a' && num(s.r) > 0 && num(s.s) !== 0) out.push({ kind: 'arc', c: p, r: num(s.r), from: num(s.f), sweep: Math.min(TURN, Math.max(-TURN, num(s.s))) });
    else if (s.k === 'p') out.push({ kind: 'point', p });
    else if (s.k === 'n' && typeof s.t === 'string' && s.t !== '') out.push({ kind: 'label', p, text: s.t });
  }
  return out;
}
