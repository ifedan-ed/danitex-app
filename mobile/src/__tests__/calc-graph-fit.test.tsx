// The graph's window and its tables on the phone (features/calc), from a
// phone screenshot of 2026-11-20: y = x + 5² + 2x with its table showed the
// heads as x_1 and "x_1+5^2 +2x_1" cut in half, the typed column half a row
// below the worked one, and the line as a near-vertical sliver under grid
// lines 100000 apart. These check the window's maths (graph.ts: fitPlots,
// robustRange, homeView, a view with its own y scale), the pinch's step,
// the heads' text, and the table and its fitted view in the graph itself.
import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, View } from "react-native";

import { pinchFactor } from "@/features/calc/gesture";
import { GraphView } from "@/features/calc/GraphView";
import {
  fitPlots, homeView, niceStep, pan, parsePlot, plotAll, robustRange, tableFor, toGraph, toPx, view0, yScaleOf, zoomAt, type GraphState, type Plot, type View as GView,
} from "@/features/calc/logic";
import { headText } from "@/features/calc/tableText";

jest.mock("@/components/mathfield/MathField", () => ({ MathField: () => null }));
jest.setTimeout(30_000);

const size = { w: 360, h: 186 };
// The window a view shows, in graph units.
const window = (v: GView) => {
  const lo = toGraph(v, size, 0, size.h);
  const hi = toGraph(v, size, size.w, 0);
  return { x0: lo.x, x1: hi.x, y0: lo.y, y1: hi.y };
};
const line = (text: string): GraphState => ({ lines: [{ id: 1, text, colour: 0, hidden: false }], view: view0, nextId: 2, angle: "rad" });
const drawn = (g: GraphState): Plot[] => plotAll(g.lines, g.angle);

describe("the window fitted to what is drawn", () => {
  it("shows the screenshot's line and table over a few units of x, not a sliver", () => {
    const g = tableFor(line("y = x + 5^2 + 2x"), 1);
    const v = fitPlots(drawn(g), size)!;
    const w = window(v);
    // x: the table's −2 to 2 with half its width again either side, and a margin.
    expect(w.x0).toBeLessThanOrEqual(-4);
    expect(w.x0).toBeGreaterThan(-6);
    expect(w.x1).toBeGreaterThanOrEqual(4);
    expect(w.x1).toBeLessThan(6);
    // y: the line over that range (13 to 37), the x axis taken in, nothing huge.
    expect(w.y0).toBeLessThanOrEqual(0);
    expect(w.y1).toBeGreaterThanOrEqual(37);
    expect(w.y1).toBeLessThan(50);
    // Its own scale up the screen, with sensible grid steps both ways.
    expect(v.yScale).toBeDefined();
    expect(niceStep(v.scale)).toBe(2);
    expect(niceStep(yScaleOf(v), 48)).toBe(10);
    // Every table point inside the window.
    for (const x of [-2, -1, 0, 1, 2]) {
      const p = toPx(v, size, x, 3 * x + 25);
      expect(p.px).toBeGreaterThan(0);
      expect(p.px).toBeLessThan(size.w);
      expect(p.py).toBeGreaterThan(0);
      expect(p.py).toBeLessThan(size.h);
    }
  });

  it("fits a curve alone over −10 to 10", () => {
    const v = fitPlots(drawn(line("y = 3x + 25")), size)!;
    const w = window(v);
    expect(w.x0).toBeCloseTo(-12, 0);
    expect(w.x1).toBeCloseTo(12, 0);
    expect(w.y0).toBeLessThan(-5);
    expect(w.y1).toBeGreaterThan(55);
    expect(w.y1).toBeLessThan(70);
  });

  it("keeps one scale when the two would be close (y = x stays at 45°)", () => {
    const v = fitPlots(drawn(line("y = x")), size)!;
    expect(v.yScale).toBeUndefined();
    const w = window(v);
    expect(w.y0).toBeLessThanOrEqual(-10);
    expect(w.y1).toBeGreaterThanOrEqual(10);
  });

  it("cannot blow up on a flat line, an asymptote or a huge value", () => {
    // Flat: from the x axis to it.
    const flat = window(fitPlots(drawn(line("y = 5")), size)!);
    expect(flat.y0).toBeLessThanOrEqual(0);
    expect(flat.y1).toBeGreaterThanOrEqual(5);
    expect(flat.y1).toBeLessThan(10);
    // On the axis: −1 to 1.
    const zero = window(fitPlots(drawn(line("y = 0")), size)!);
    expect(zero.y0).toBeLessThan(-0.9);
    expect(zero.y1).toBeGreaterThan(0.9);
    // 1/x and tan x: the spikes (values up to 1e16) left out, the window tens of units tall at most.
    for (const text of ["y = 1/x", "y = tan(x)"]) {
      const w = window(fitPlots(drawn(line(text)), size)!);
      expect([text, w.y1 - w.y0 < 60]).toEqual([text, true]);
      expect([text, w.y1 - w.y0 > 1]).toEqual([text, true]);
    }
    // Values past 1e9 are not data: 10^(x^2) fits to what is finite and sane.
    const big = fitPlots(drawn(line("y = 10^(x^2)")), size)!;
    expect(Number.isFinite(big.scale) && Number.isFinite(yScaleOf(big)) && yScaleOf(big) > 0).toBe(true);
    // Nothing that can be fitted: null, and the caller keeps home.
    expect(fitPlots([{ kind: "empty" }], size)).toBeNull();
    expect(fitPlots([parsePlot("x^2 + y^2 = 25")], size)).toBeNull();
    expect(fitPlots(drawn(line("y = sqrt(-1 - x^2)")), size)).toBeNull();
    expect(fitPlots(drawn(line("y = x")), { w: 0, h: 0 })).toBeNull();
  });

  it("robustRange keeps a whole line and drops a spike", () => {
    const lineVals = Array.from({ length: 101 }, (_, k) => 3 * (k - 50) + 25);
    expect(robustRange(lineVals)).toEqual([-125, 175]);
    const spiky = [...Array.from({ length: 100 }, (_, k) => Math.sin(k)), 1e6, -1e6, Infinity, NaN];
    const [lo, hi] = robustRange(spiky)!;
    expect(lo).toBeGreaterThanOrEqual(-1);
    expect(hi).toBeLessThanOrEqual(1);
    expect(robustRange([NaN, Infinity, 1e12])).toBeNull();
  });

  it("starts the phone at −10 to 10 across", () => {
    const w = window(homeView(size));
    expect(w.x0).toBeCloseTo(-10);
    expect(w.x1).toBeCloseTo(10);
    expect(homeView({ w: 0, h: 0 })).toBe(view0);
  });
});

describe("a view with its own y scale", () => {
  const v: GView = { cx: 1, cy: 25, scale: 30, yScale: 4 };
  it("maps to the screen and back, and pans with the finger", () => {
    const p = toPx(v, size, 3, 40);
    const back = toGraph(v, size, p.px, p.py);
    expect(back.x).toBeCloseTo(3);
    expect(back.y).toBeCloseTo(40);
    const moved = pan(v, 30, 8);
    expect(moved.cx).toBeCloseTo(0);
    expect(moved.cy).toBeCloseTo(27);
  });
  it("zooms both axes together, about the finger, within the limits", () => {
    const z = zoomAt(v, size, 2, 100, 50);
    expect(z.scale).toBeCloseTo(60);
    expect(z.yScale).toBeCloseTo(8);
    const at = toGraph(v, size, 100, 50);
    const still = toPx(z, size, at.x, at.y);
    expect(still.px).toBeCloseTo(100);
    expect(still.py).toBeCloseTo(50);
    // Far out: stopped where the first axis meets the limit, the shape kept.
    const out = zoomAt(v, size, 1e-12, 0, 0);
    expect(out.scale / out.yScale!).toBeCloseTo(30 / 4);
    expect(Math.min(out.scale, out.yScale!)).toBeCloseTo(1e-6);
    // A plain view stays plain.
    expect(zoomAt({ cx: 0, cy: 0, scale: 40 }, size, 2, 0, 0).yScale).toBeUndefined();
  });
});

describe("the pinch", () => {
  it("zooms by the fingers' spread, but never wildly in one move", () => {
    expect(pinchFactor(100, 120)).toBeCloseTo(1.2);
    expect(pinchFactor(200, 1)).toBe(1);
    expect(pinchFactor(1, 200)).toBe(1);
    expect(pinchFactor(400, 100)).toBe(0.5);
    expect(pinchFactor(100, 400)).toBe(2);
    expect(pinchFactor(0, 0)).toBe(1);
  });
});

describe("a table's heads", () => {
  it("read as maths", () => {
    expect(headText("x_1")).toBe("x₁");
    expect(headText("y_12")).toBe("y₁₂");
    expect(headText("x_1+5^2 +2x_1")).toBe("x₁ + 5² + 2x₁");
    expect(headText("x_1^2-4")).toBe("x₁² − 4");
    expect(headText("-x_1")).toBe("−x₁");
    expect(headText("2^(-1)*x_1")).toBe("2⁻¹·x₁");
    expect(headText("x^{10}")).toBe("x¹⁰");
    expect(headText("sqrt(x_1)+pi")).toBe("√(x₁) + π");
    expect(headText("f(x_1)")).toBe("f(x₁)");
    expect(headText("y_1<=3")).toBe("y₁ ≤ 3");
    expect(headText("2^(x+1)")).toBe("2^(x + 1)");
  });
});

// The graph itself, as the sheet holds it, laid out at a phone's width.
const seen: { g: GraphState | null } = { g: null };
function Host({ start }: { start: GraphState }) {
  const [g, setG] = useState(start);
  return <View><GraphView state={g} onState={(next) => { seen.g = next; setG(next); }} /></View>;
}
const layOut = async () => {
  await act(async () => { fireEvent(screen.getByTestId("graph"), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: size.w, height: size.h } } }); });
};

describe("the table in the graph", () => {
  beforeEach(() => { seen.g = null; });

  it("is made with its view fitted, heads as maths, rows level and centred", async () => {
    await render(<Host start={line("y = x + 5^2 + 2x")} />);
    await layOut();
    await fireEvent.press(screen.getByTestId("graph-table-for-0"));
    const w = window(seen.g!.view);
    expect(w.x1 - w.x0).toBeLessThan(15);
    expect(w.y1).toBeLessThan(50);
    // The heads as maths, not x_1.
    expect(screen.getByText("x₁")).toBeTruthy();
    expect(screen.getByText("x₁ + 5² + 2x₁")).toBeTruthy();
    expect(screen.queryByText("x_1")).toBeNull();
    // The worked column's values.
    expect(screen.getByTestId("graph-cell-1-0-1").props.children).toBe("19");
    expect(screen.getByTestId("graph-cell-1-4-1").props.children).toBe("31");
    // No lineHeight on a typed cell (iOS would drop its text to the line's
    // foot); both columns' boxes are one height and centre what they hold.
    const typed = StyleSheet.flatten(screen.getByTestId("graph-cell-1-0-0").props.style);
    expect(typed.lineHeight).toBeUndefined();
    expect(typed.height).toBe(34);
    expect(StyleSheet.flatten(screen.getByTestId("graph-cell-1-0-1").props.style).lineHeight).toBeUndefined();
  });

  it("gives a head's plain text to type in when tapped", async () => {
    await render(<Host start={tableFor(line("y = x^2"), 1)} />);
    await fireEvent.press(screen.getByTestId("graph-head-1-0"));
    const input = screen.getByTestId("graph-head-1-0");
    expect(input.props.value).toBe("x_1");
    await fireEvent.changeText(input, "t_1");
    expect(seen.g!.lines[1]!.table!.x).toBe("t_1");
    await fireEvent(input, "blur");
    expect(screen.getByText("t₁")).toBeTruthy();
  });

  it("Reset view fits what is drawn", async () => {
    await render(<Host start={line("y = 3x + 25")} />);
    await layOut();
    await fireEvent.press(screen.getByLabelText("Reset view"));
    const w = window(seen.g!.view);
    expect(w.y1).toBeGreaterThan(55);
    expect(w.y0).toBeLessThan(0);
    expect(w.x1).toBeLessThan(15);
  });
});
