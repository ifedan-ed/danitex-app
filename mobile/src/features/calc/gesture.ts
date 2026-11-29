// The pinch's zoom for one move of two fingers, from the distance between
// them before and now (in pixels). A finger landing or lifting can report
// the two touches almost on top of each other for one event; the plain
// ratio then zooms by thousands in a single frame (a near-vertical sliver
// of a line, grid lines at 100000). So fingers closer than `near` pixels
// zoom nothing, and no one move zooms by more than twice either way: a real
// pinch is many small moves, each well within that.
const near = 24;

export function pinchFactor(before: number, now: number): number {
  if (!(before >= near && now >= near)) return 1;
  return Math.min(2, Math.max(0.5, now / before));
}
