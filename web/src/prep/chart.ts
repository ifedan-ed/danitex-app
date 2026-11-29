// A bar or pie chart's drawing, apart from React: the learner gives each
// category a value (a bar's height on the y-axis's scale, or a slice in
// degrees or percent) and the chart is drawn from what they typed, so they
// see their chart take shape as they work it out
// (docs/prep.md#text-bits-and-charts). Checking is the server's.

import { readNumber } from './practical';

export interface Bar {
  x: number;
  width: number;
  // Top and height in pixels, inside the plot; null where nothing is typed
  // or what is typed is not a number.
  top: number | null;
  height: number;
}

// bars lays the categories out side by side across `width`, each standing
// on the axis's minimum and as tall as its value (kept inside the axis).
export function bars(values: readonly (number | null)[], min: number, max: number, width: number, height: number): Bar[] {
  const n = values.length;
  const slot = n > 0 ? width / n : width;
  const w = slot * 0.6;
  return values.map((v, i) => {
    const x = i * slot + (slot - w) / 2;
    if (v === null || !Number.isFinite(v)) return { x, width: w, top: null, height: 0 };
    const clamped = Math.min(Math.max(v, min), max);
    const h = ((clamped - min) / (max - min)) * height;
    return { x, width: w, top: height - h, height: h };
  });
}

// whole is what a pie's slices make: 360 degrees or 100 percent.
export function whole(measure: string | undefined): number {
  return measure === 'percent' ? 100 : 360;
}

export interface Slice {
  index: number;
  // Angles in degrees, clockwise from twelve o'clock.
  from: number;
  to: number;
}

// slices turns typed values into the pie's slices, in order, each its
// share of the whole; a value that is not a positive number has none. The
// slices never go past the whole: a pie cannot be more than round.
export function slices(values: readonly (number | null)[], measure: string | undefined): Slice[] {
  const per = 360 / whole(measure);
  const out: Slice[] = [];
  let at = 0;
  values.forEach((v, index) => {
    if (v === null || !(v > 0) || at >= 360) return;
    const to = Math.min(at + v * per, 360);
    out.push({ index, from: at, to });
    at = to;
  });
  return out;
}

// arc is the SVG path of a slice of a circle of radius r centred at (cx, cy).
export function arc(cx: number, cy: number, r: number, from: number, to: number): string {
  const pt = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return `${(cx + r * Math.cos(rad)).toFixed(2)} ${(cy + r * Math.sin(rad)).toFixed(2)}`;
  };
  if (to - from >= 359.999) {
    // A whole circle is two half arcs: one arc cannot start and end at once.
    return `M ${pt(0)} A ${r} ${r} 0 1 1 ${pt(180)} A ${r} ${r} 0 1 1 ${pt(0)} Z`;
  }
  const large = to - from > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${pt(from)} A ${r} ${r} 0 ${large} 1 ${pt(to)} Z`;
}

// chartValue reads one typed value, forgiving the unit typed after it
// ("72°", "20 %", "35 votes" when the axis's unit is votes).
export function chartValue(s: string, unit?: string): number | null {
  let t = s.trim();
  for (const u of [unit, '°', '%'].filter(Boolean) as string[]) {
    if (t.endsWith(u)) t = t.slice(0, -u.length).trim();
  }
  return readNumber(t);
}

// total is what the typed slices add up to, for "your slices make 350 of
// 360 degrees".
export function total(values: readonly (number | null)[]): number {
  return Number(values.reduce<number>((a, v) => a + (v !== null && v > 0 ? v : 0), 0).toPrecision(12));
}
