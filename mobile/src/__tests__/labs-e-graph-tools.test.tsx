/// <reference types="node" />
// The graph paper's tools on the phone (ported from the website's
// web/src/labs/graphPaper.dom.test.tsx): the x-ruler, pins, the straight
// edge, the gradient triangle, the tangent, the unit circle and the zoom,
// each laid on from the tool row and moved by hand, on the bank's own
// sheets (internal/qbank/testdata). Above all: no tool ever shows where it
// is. Moving every one of them changes no word, number or spoken label on
// the screen.
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { AccessibilityInfo } from "react-native";

import { GraphPaperBench } from "@/features/labs/bench/GraphPaperBench";
import { marginsOf, paperSize, U } from "@/features/labs/bench/paperTap";

beforeEach(() => { jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true); });

// A bank sheet with its expected points plotted and its table filled in as
// the learner would have it.
const sheet = (name: string) => {
  const p = JSON.parse(readFileSync(resolve(__dirname, "..", "..", "..", "internal", "qbank", "testdata", `lab_${name}.json`), "utf8")).practical;
  const typed = (p.table.expected as (number | null)[][]).map((r) => r.map((v) => (v === null ? "" : String(v))));
  return { p, typed };
};
const draw = async (name: string, onTap?: (pt: { x: number; y: number }) => void) => {
  const { p, typed } = sheet(name);
  await render(<GraphPaperBench graph={p.graph} lab={p.lab.graph_paper} points={p.graph.points} given={p.table.rows} table={typed} onTap={onTap} />);
  // The paper drawn one unit a point, so a place on it is a tap at its own units.
  const size = paperSize(p.graph, p.lab.graph_paper);
  await fireEvent(screen.getByTestId("paper-bench"), "layout", { nativeEvent: { layout: { width: size.w, height: 900, x: 0, y: 0 } } });
  await fireEvent(screen.getByTestId("graph-paper"), "layout", { nativeEvent: { layout: { width: size.w, height: size.h, x: 0, y: 0 } } });
  return p;
};
const lay = async (label: string) => { await fireEvent.press(screen.getByRole("switch", { name: label })); };
const press = async (name: string, times = 1) => { for (let i = 0; i < times; i += 1) await fireEvent.press(screen.getByRole("button", { name })); };

// Everything a learner can read or hear: the words and numbers on the
// screen and in the drawings, and every spoken label, hint and value.
function readable(): string[] {
  const out: string[] = [];
  const walk = (n: unknown): void => {
    if (typeof n === "string") out.push(n);
    else if (Array.isArray(n)) n.forEach(walk);
    else if (n && typeof n === "object") {
      const props = (n as { props?: Record<string, unknown> }).props ?? {};
      for (const k of ["content", "accessibilityLabel", "accessibilityHint"]) if (typeof props[k] === "string") out.push(props[k] as string);
      const value = props.accessibilityValue as { text?: string } | undefined;
      if (value?.text) out.push(`value: ${value.text}`);
      if ("children" in n) walk((n as { children: unknown }).children);
    }
  };
  walk(screen.toJSON());
  return out;
}

describe("the graph paper's tools on the phone", () => {
  it("lays every tool and moves each by hand, and nothing on the screen or read aloud changes with where they are", async () => {
    await draw("quadratic_line");
    for (const t of ["x-ruler", "Triangle", "Tangent", "Zoom"]) await lay(t);
    expect(screen.getByTestId("ruler")).toBeTruthy();
    expect(screen.getByTestId("ruler-x")).toBeTruthy();
    expect(screen.getByTestId("triangle")).toBeTruthy();
    expect(screen.getByTestId("tangent")).toBeTruthy();
    expect(screen.getByTestId("paper-zoom")).toBeTruthy();
    // Off the level the practical gives (y = 0), which alone is named.
    await press("Ruler up one small square");
    const before = readable();
    // The words are really read: the tools' names, the axis numbers, the description.
    expect(before.join(" ")).toMatch(/x-ruler.*Tangent/);
    expect(before.join(" ")).toMatch(/Graph paper from x = −3 to 4/);
    const corners = () => String(screen.getByTestId("triangle").props.children?.[0]?.props?.points ?? JSON.stringify(screen.getByTestId("triangle").props));
    const tangentAt = () => JSON.stringify(screen.getByTestId("tangent").props);
    const was = { tri: corners(), tan: tangentAt() };

    await press("Ruler up one small square", 7);
    await press("Ruler right 5 small squares", 2);
    await press("Ruler left one small square");
    await press("Tangent a little right", 3);
    await press("Turn a little anticlockwise", 5);
    await press("Triangle a little right", 4);
    await press("Triangle a little wider", 2);
    await press("Triangle further right");

    // Everything moved…
    expect(tangentAt()).not.toBe(was.tan);
    expect(corners()).not.toBe(was.tri);
    // …and not one thing to read or hear changed with it.
    expect(readable()).toEqual(before);
    // Every slider says only that it was moved by hand: no number in any value.
    const values = before.filter((s) => s.startsWith("value: "));
    expect(values.length).toBeGreaterThanOrEqual(5);
    for (const v of values) expect(v).not.toMatch(/\d/);
  });

  it("lays the y-ruler at the levels the practical gives, naming only those", async () => {
    await draw("linear");
    expect(screen.getByRole("button", { name: "y = 6.2" })).toBeTruthy();
    await fireEvent.press(screen.getByText("y = 6.2"));
    expect(screen.getByLabelText(/A ruler lies along y = 6\.2\./)).toBeTruthy();
    await press("Ruler up one small square");
    expect(screen.getByLabelText(/A ruler lies across the y-axis\./)).toBeTruthy();
    expect(screen.queryByLabelText(/y = 6\.4/)).toBeNull();
  });

  it("puts pins and the straight edge where the finger taps instead of plotting, unnumbered, and clears them", async () => {
    const onTap = jest.fn();
    const p = await draw("linear", onTap);
    const lab = p.lab.graph_paper;
    const size = paperSize(p.graph, lab);
    const M = marginsOf(p.graph);
    // A place between crossings: x = 1.03, y = 1.47.
    const at = (x: number, y: number) => ({ nativeEvent: { locationX: M.left + ((x - p.graph.x.min) / lab.small_x) * U, locationY: size.h - M.bottom - ((y - p.graph.y.min) / lab.small_y) * U } });
    await lay("Pin");
    const before = readable().filter((s) => !s.startsWith("Graph paper from"));
    await fireEvent.press(screen.getByTestId("graph-paper"), at(1.03, 1.47));
    await fireEvent.press(screen.getByTestId("graph-paper"), at(-2.11, 6.9));
    expect(screen.getAllByTestId("pin")).toHaveLength(2);
    expect(onTap).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/2 pins on the paper\.$/)).toBeTruthy();
    // Edge takes the place of Pin: two taps rule an edge through them.
    await lay("Edge");
    await fireEvent.press(screen.getByTestId("graph-paper"), at(-2, -1));
    await fireEvent.press(screen.getByTestId("graph-paper"), at(3, 5));
    expect(screen.getByTestId("edge")).toBeTruthy();
    // Nothing new to read but the Clear button and the pins' count.
    const after = readable().filter((s) => !s.startsWith("Graph paper from") && s !== "Clear" && s !== "Clear pins and edge");
    expect(after.filter((s) => !before.includes(s))).toEqual(["Tap two places to lay the edge through them"]);
    await press("Clear pins and edge");
    expect(screen.queryAllByTestId("pin")).toHaveLength(0);
    expect(screen.queryByTestId("edge")).toBeNull();
    // With neither on, a tap plots again.
    await lay("Edge");
    await fireEvent.press(screen.getByTestId("graph-paper"), at(1, 1));
    expect(onTap).toHaveBeenCalledWith({ x: 1, y: 1 });
  });

  it("pins where the two rulers cross", async () => {
    await draw("linear");
    await lay("x-ruler");
    await press("Ruler right one small square", 3);
    await press("Pin the crossing");
    expect(screen.getAllByTestId("pin")).toHaveLength(1);
  });

  it("turns the unit circle with the x-ruler on a sheet in degrees, a whole degree a step, and numbers nothing", async () => {
    await draw("trig");
    expect(screen.queryByRole("switch", { name: "Unit circle" })).toBeTruthy();
    await lay("x-ruler");
    await lay("Unit circle");
    const sin = () => JSON.stringify(screen.getByTestId("circle-sin").props);
    const before = readable();
    const level = sin();
    await press("Ruler right 10 degrees", 3);
    await press("Ruler right one degree");
    expect(sin()).not.toBe(level);
    expect(readable()).toEqual(before);
    // A tangent for each of the two curves, touching the one chosen.
    await lay("Tangent");
    expect(screen.getByText("Touching")).toBeTruthy();
  });

  it("offers no tangent on a sheet with no curve, and no unit circle outside degrees", async () => {
    await draw("linear");
    expect(screen.queryByRole("switch", { name: "Tangent" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "Unit circle" })).toBeNull();
    await lay("Triangle");
    expect(screen.getByTestId("triangle")).toBeTruthy();
  });
});
