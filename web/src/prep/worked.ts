// A graph question's worked parts (docs/theory.md, "Graph and table
// questions"): what the learner is set, apart from any screen. The
// website's Theory page and the Prep app's both read this file (the app
// across the repo, as it reads drawing/model.ts), so graph paper is preset
// the same way and the true curve is drawn over a learner's graph the same
// way on both. It imports nothing but the drawing pad's model; the marking
// is the server's (internal/qbank/worked.go), never repeated here.

import { BIG, PAGE_H, PAGE_W, emptyDrawing, graphToPage, sheetFor, type Drawing } from '../drawing/model';

/** The parts of the API's PublicWorked and WorkedCheck this file reads,
 * written structurally so the app's generated types fit it as well. */
export interface WorkedAxis { label: string; unit?: string; min: number; max: number }
export interface WorkedGraphSet { x: WorkedAxis; y: WorkedAxis; scale: { x: number; y: number } | null; sets: number }
export interface TruePoint { x: number; y: number }
export interface TrueGraphIn {
  points: TruePoint[] | null;
  curves: Array<{ segments: Array<TruePoint[] | null> | null }> | null;
}

/** The colour the true graph is drawn in over a learner's: the brand's
 * green, apart from the pad's ink and the paper's blue lines. */
export const TRUE_INK = '#0a7d55';

/** The ordinary page in big squares (16 by 12): the room a scale chosen
 * for the learner is fitted to. A stem's own scale grows the sheet. */
const ACROSS = PAGE_W / BIG;
const DOWN = PAGE_H / BIG;

/** A scale for an axis the stem leaves to the learner: the smallest of
 * 1, 2, 2.5 and 5 times a power of ten that fits the axis's span in
 * `room` big squares. A learner is free to change it on the pad. */
export function niceScale(span: number, room: number): number {
  if (!(span > 0)) return 1;
  const raw = span / room;
  const p = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= raw - 1e-12) return Number((m * p).toPrecision(12));
  return 10 * p;
}

/** Where the origin goes so that both axes' ranges are on the page,
 * centred, on a corner of a big square; an axis whose range does not
 * reach 0 puts the origin at its start. */
function originAt(min: number, max: number, scale: number, squares: number, flip: boolean): number {
  const lo = Math.min(min, 0);
  const hi = Math.max(max, 0);
  const span = Math.ceil((hi - lo) / scale - 1e-9);
  const pad = Math.max(0, Math.floor((squares - span) / 2));
  const fromStart = pad + Math.round(-lo / scale);
  const square = Math.min(squares, Math.max(0, flip ? squares - fromStart : fromStart));
  return square * BIG;
}

/** Graph paper preset to a question's graph: the stem's scale (or one
 * that fits the ordinary page), the sheet grown when the stem's scale
 * needs more than 16 by 12 big squares (it scrolls in the pad), the origin
 * placed so the axes' ranges are on it, axes named as the question names
 * them, and a set of points per equation. */
export function presetGraph(g: WorkedGraphSet): Drawing {
  const spanX = Math.max(g.x.max, 0) - Math.min(g.x.min, 0);
  const spanY = Math.max(g.y.max, 0) - Math.min(g.y.min, 0);
  const sx = g.scale?.x ?? niceScale(spanX, ACROSS - 2);
  const sy = g.scale?.y ?? niceScale(spanY, DOWN - 2);
  // A square of margin each side for the axes' numbers.
  const sheet = sheetFor(Math.ceil(spanX / sx - 1e-9) + 2, Math.ceil(spanY / sy - 1e-9) + 2);
  const d = { ...emptyDrawing('graph'), w: sheet.w, h: sheet.h };
  const o = [originAt(g.x.min, g.x.max, sx, sheet.w / BIG, false), originAt(g.y.min, g.y.max, sy, sheet.h / BIG, true)];
  const sets = Math.max(1, Math.min(4, g.sets));
  return {
    ...d,
    g: {
      o, x: sx, y: sy, lx: (g.x.label || 'x').slice(0, 24), ly: (g.y.label || 'y').slice(0, 24),
      s: Array.from({ length: sets }, () => ({ p: [] as number[] })),
    },
  };
}

/** The true graph over a learner's, in page units of their own graph
 * paper: each curve's pieces as SVG paths, and the true points. Nothing
 * when the drawing has no graph to place them on. */
export function trueOverlay(d: Drawing | null, t: TrueGraphIn | null | undefined): { paths: string[]; dots: Array<[number, number]> } {
  if (!d?.g || !t) return { paths: [], dots: [] };
  const g = d.g;
  const r = (n: number) => Math.round(n * 10) / 10;
  const paths: string[] = [];
  for (const c of t.curves ?? []) {
    for (const seg of c.segments ?? []) {
      if (!seg || seg.length < 2) continue;
      paths.push(seg.map((p, i) => {
        const [x, y] = graphToPage(g, p.x, p.y);
        return `${i ? 'L' : 'M'}${r(x)} ${r(y)}`;
      }).join(''));
    }
  }
  const dots = (t.points ?? []).map((p) => graphToPage(g, p.x, p.y)).map(([x, y]) => [r(x), r(y)] as [number, number]);
  return { paths, dots };
}

/** Whether anything of the worked parts has been done: a cell typed, a
 * point plotted, a reading given. */
export function workedTouched(table: string[][], drawing: Drawing | null, steps: string[]): boolean {
  return table.some((r) => r.some((c) => c.trim() !== ''))
    || !!drawing?.g?.s.some((s) => s.p.length > 0)
    || steps.some((s) => s.trim() !== '');
}

/** The worked parts as the mark request sends them. */
export function workedBody(table: string[][], drawing: Drawing | null, steps: string[]) {
  return { table, steps, ...(drawing?.g ? { graph: drawing } : {}) };
}

/** A blank table to type into, rows × columns of the question's. */
export function blankCells(rows: ReadonlyArray<ReadonlyArray<string> | null> | null | undefined): string[][] {
  return (rows ?? []).map((r) => (r ?? []).map(() => ''));
}

/** The box a sheet is shown in under the question: its own shape, at
 * most 560 pixels wide or tall, so a grown sheet is seen whole. */
export function paperBox(d: Pick<Drawing, 'w' | 'h'>): { aspectRatio: string; width: string } {
  return { aspectRatio: `${d.w} / ${d.h}`, width: `min(100%, ${Math.round(Math.min(560, (560 * d.w) / d.h))}px)` };
}
