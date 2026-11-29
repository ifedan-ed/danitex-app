// Plotting by touch on the graph paper bench (the phone's own addition: the
// website plots by typing pairs). A tap lands on the nearest crossing of
// the small squares, as a pencil point is put on a crossing on paper: the
// learner still chooses where, and a point between crossings is the
// learner's to type. Apart from React, so the tests hold it.
import type { GraphPaperLab } from "./graphPaper";

/** One small square, in the drawing's units. */
export const U = 6;

export interface Axes { x: { min: number; max: number }; y: { min: number; max: number } }

/** The margins round the paper, in the drawing's units, as
 * web/src/labs/GraphPaperBench.tsx has them: an axis that lies along the
 * sheet's edge (a sheet from 0° to 360°) has its numbers outside it, in a
 * margin wide enough for them, not over the first squares; the right margin
 * holds half the last number on the x-axis. */
export function marginsOf(graph: Axes): { left: number; right: number; top: number; bottom: number } {
  return { left: graph.x.min >= 0 ? 40 : 12, right: 22, top: 12, bottom: graph.y.min >= 0 ? 26 : 12 };
}

/** The paper's size in its own units. */
export function paperSize(graph: Axes, lab: GraphPaperLab): { w: number; h: number } {
  const w = Math.round((graph.x.max - graph.x.min) / lab.small_x) * U;
  const h = Math.round((graph.y.max - graph.y.min) / lab.small_y) * U;
  const M = marginsOf(graph);
  return { w: w + M.left + M.right, h: h + M.top + M.bottom };
}

/** The point at the crossing nearest a tap at (u, v) in the drawing's units,
 * or null for a tap off the paper (more than half a square outside it). */
export function pointAt(u: number, v: number, graph: Axes, lab: GraphPaperLab): { x: number; y: number } | null {
  const { h } = paperSize(graph, lab);
  const M = marginsOf(graph);
  const inner = h - M.top - M.bottom;
  const sx = Math.round((u - M.left) / U);
  const sy = Math.round((M.top + inner - v) / U);
  const x = Number((graph.x.min + sx * lab.small_x).toFixed(9));
  const y = Number((graph.y.min + sy * lab.small_y).toFixed(9));
  const half = (s: number) => s / 2 + 1e-9;
  if (x < graph.x.min - half(lab.small_x) || x > graph.x.max + half(lab.small_x)) return null;
  if (y < graph.y.min - half(lab.small_y) || y > graph.y.max + half(lab.small_y)) return null;
  return { x: Math.min(graph.x.max, Math.max(graph.x.min, x)), y: Math.min(graph.y.max, Math.max(graph.y.min, y)) };
}

/** The place on the paper under a tap at (u, v), as it is, not moved onto a
 * crossing: a pin or the straight edge's end goes where the finger put it,
 * as on paper. Null off the squares. */
export function placeAt(u: number, v: number, graph: Axes, lab: GraphPaperLab): { x: number; y: number } | null {
  const { h } = paperSize(graph, lab);
  const M = marginsOf(graph);
  const inner = h - M.top - M.bottom;
  const x = graph.x.min + ((u - M.left) / U) * lab.small_x;
  const y = graph.y.min + ((M.top + inner - v) / U) * lab.small_y;
  if (x < graph.x.min || x > graph.x.max || y < graph.y.min || y > graph.y.max) return null;
  return { x, y };
}

/** The points after a tap at `p`: a point already there is taken off again
 * (a second tap rubs it out), otherwise the tap's point is added. */
export function toggled(points: readonly { x: number; y: number }[], p: { x: number; y: number }): { x: number; y: number }[] {
  const same = (q: { x: number; y: number }) => Math.abs(q.x - p.x) < 1e-9 && Math.abs(q.y - p.y) < 1e-9;
  return points.some(same) ? points.filter((q) => !same(q)) : [...points, p];
}
