// When the graph fits its window to a line by itself, and where the point
// tapped has its label. Pure, for the tests (prep-ios-fixes.test.tsx).
//
// A line typed into the home window (−10..10 across) can lie almost wholly
// outside it: y = 3x + 25 crossed only a corner, and the window stayed so
// until Reset view or a table (iPhone test, 2026-11-21). So a new curve is
// fitted when the view shows too little of it, as long as the learner has
// not moved the view themselves (GraphView keeps that); a curve the window
// already shows well (sin x, y = 2x + 1) leaves the view alone.
import type { Plot, Size, View } from "./logic";
import { toPx, yScaleOf } from "./logic";

// Less than this share of a curve's samples across the window lying inside
// it is "not shown": y = 3x + 25 crossing a corner of the home window is
// about a sixth, y = 2x + 1 through the middle about a quarter.
const SHOWN_LEAST = 0.25;
const SAMPLES = 120;

/** The share (0 to 1) of what a plot draws that is inside the window, or
 * null for a plot this does not judge (values, implicit lines, errors). */
export function shownShare(p: Plot, v: View, s: Size): number | null {
  if (s.w <= 0 || s.h <= 0) return null;
  const halfW = s.w / 2 / v.scale;
  const halfH = s.h / 2 / yScaleOf(v);
  const inside = (x: number, y: number) => Number.isFinite(y) && Math.abs(x - v.cx) <= halfW && Math.abs(y - v.cy) <= halfH;
  if (p.kind === "curve" || p.kind === "fit") {
    let n = 0;
    let defined = 0;
    for (let k = 0; k <= SAMPLES; k++) {
      const x = v.cx - halfW + (2 * halfW * k) / SAMPLES;
      const y = p.f(x);
      if (!Number.isFinite(y)) continue;
      defined++;
      if (inside(x, y)) n++;
    }
    // Defined nowhere across the window (√x left of 0): nothing to judge by.
    return defined === 0 ? null : n / (SAMPLES + 1);
  }
  if (p.kind === "points" && p.xs.length) return p.xs.filter((x, k) => inside(x, p.ys[k]!)).length / p.xs.length;
  if (p.kind === "point") return inside(p.x, p.y) ? 1 : 0;
  return null;
}

/** Whether any plot drawn is hardly shown by the window, so the view should
 * be fitted to what is drawn (graph.ts, fitPlots). */
export function needsFit(plots: readonly Plot[], v: View, s: Size): boolean {
  return plots.some((p) => {
    const share = shownShare(p, v, s);
    return share !== null && share < SHOWN_LEAST;
  });
}

/** Where the label of the point tapped goes: just above and right of the
 * point, or left of it near the right edge (where the zoom buttons are),
 * kept inside the graph; null when the point is out of the window, so the
 * label leaves with it as the graph is moved. `width` is the label's own,
 * as measured (a guess before then). */
export function labelPlace(v: View, s: Size, x: number, y: number, width: number): { left: number; top: number } | null {
  const { px, py } = toPx(v, s, x, y);
  if (!(px >= 0 && px <= s.w && py >= 0 && py <= s.h)) return null;
  const H = 26;
  // The zoom buttons' column at the top right (GraphView's tools).
  const tools = 50;
  const right = px + 10 + width <= s.w - tools;
  const left = right ? px + 10 : px - 10 - width;
  const top = py - H - 6 >= 0 ? py - H - 6 : py + 8;
  return { left: Math.max(4, Math.min(s.w - width - 4, left)), top: Math.max(4, Math.min(s.h - H - 4, top)) };
}
