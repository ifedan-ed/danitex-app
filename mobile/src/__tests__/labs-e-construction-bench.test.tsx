/// <reference types="node" />
// The construction sheet worked on the phone with a finger, as a learner
// works it (ported from web/src/labs/construction.dom.test.tsx, the
// website's own walk through the same figures): every press, drag and lift
// goes through the sheet's touch surface, the guide is told the same events
// in the same order as on the website, nothing on the screen states a length
// or an angle, and the page holds still while a finger is on the sheet.
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { AccessibilityInfo, StyleSheet } from "react-native";

import type { Practical, PracticalReveal } from "@/api/prep";
import { HoldScrollView } from "@/components/ScrollHold";
import { ConstructionBench, ConstructionDrawing } from "@/features/labs/bench/ConstructionBench";
import type { ConstructionLab, StoredFigure } from "@/features/labs/bench/construction";
import { stepAfter, type LabGuide } from "@/features/labs/bench/guide";
import { hasBench, LabBench } from "@/features/labs/bench/LabBench";
import { PracticalCard } from "@/features/prep/PracticalCard";
import { PracticalSelfMark } from "@/features/prep/PracticalSelfMark";
import { CheckYourself } from "@/features/prep/CheckYourself";

const lab = (over: Partial<ConstructionLab> = {}): ConstructionLab => ({ width_cm: 16, height_cm: 12, protractor: "measure", labels: ["P", "Q", "R"], ...over });
const practical = (l: ConstructionLab, guide?: LabGuide): Practical => ({
  aim: "To construct a triangle.", apparatus: [], procedure: [], graph: null, table: null, steps: [{ prompt: "Measure $|QR|$.", kind: "number", unit: "cm", marks: 2 }],
  asks_precautions: false, auto_marks: 2, hand_marks: 0, lab: { kind: "construction", construction: l, guide },
}) as unknown as Practical;
const bench = (l = lab(), onEvent?: (e: string) => void) => (
  <ConstructionBench practical={practical(l)} lab={l} table={[]} onRecord={() => undefined} onEvent={onEvent} />
);

// The ring breathes unless less motion is asked for: asked for here.
beforeEach(() => { jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true); });

// The sheet laid out ten screen points to the millimetre, so a place in
// millimetres is a touch ten times as large (the website's test does the same).
const layOut = async () => { await fireEvent(screen.getByTestId("paper"), "layout", { nativeEvent: { layout: { width: 1600, height: 1200, x: 0, y: 0 } } }); };
type Mm = [number, number];
const touch = ([x, y]: Mm, down = true) => ({ nativeEvent: { locationX: x * 10, locationY: y * 10, pageX: x * 10, pageY: y * 10, touches: down ? [{}] : [] } });
// One finger down at the first place, through the rest, and lifted at the last.
const finger = async (...places: Mm[]) => {
  const surface = screen.getByTestId("sheet");
  await fireEvent(surface, "responderGrant", touch(places[0]!));
  for (const p of places.slice(1)) await fireEvent(surface, "responderMove", touch(p));
  await fireEvent(surface, "responderRelease", touch(places[places.length - 1]!, false));
};
const tool = async (name: string) => { await fireEvent.press(screen.getByRole("radio", { name })); };
const press = async (name: string) => { await fireEvent.press(screen.getByRole("button", { name })); };
// What is drawn on the sheet itself (the lens draws it all again, magnified).
const paper = () => within(screen.getByTestId("paper"));
const drawn = (kind: "line" | "arc" | "circle" | "point" | "label") => paper().queryAllByTestId(`drawn-${kind}`);
const ends = (line: { props: Record<string, unknown> }) => ["x1", "y1", "x2", "y2"].map((a) => Number(line.props[a]));
// A place at a bearing from another (degrees; 0 to the right, negative up the page).
const from = ([x, y]: Mm, degrees: number, mm: number): Mm => [x + mm * Math.cos((degrees * Math.PI) / 180), y + mm * Math.sin((degrees * Math.PI) / 180)];
const swing = (centre: Mm, mm: number, a: number, b: number) => finger(...Array.from({ length: 9 }, (_, i) => from(centre, a + ((b - a) * i) / 8, mm)));
// The words inside one drawn element (an SVG text holds its letters in a span).
const textIn = (n: unknown): string =>
  typeof n === "string" ? n : Array.isArray(n) ? n.map(textIn).join("") : n && typeof n === "object" && "props" in n ? textIn((n as { props: { children?: unknown } }).props.children) : "";
// Every word and number on the screen: the app's own text and the drawing's.
const words = () => {
  const out: string[] = [];
  const walk = (n: unknown): void => {
    if (typeof n === "string") out.push(n);
    else if (Array.isArray(n)) n.forEach(walk);
    else if (n && typeof n === "object") {
      // A drawing's text is held as the content of its spans.
      const content = (n as { props?: { content?: unknown } }).props?.content;
      if (typeof content === "string") out.push(content);
      if ("children" in n) walk((n as { children: unknown }).children);
    }
  };
  walk(screen.toJSON());
  return out.join(" ");
};

describe("the construction sheet on the phone", () => {
  it("shows the lens only while the Lens is in hand, and Undo, Lift and Clear all the time", async () => {
    await render(bench());
    expect(screen.queryByTestId("lens")).toBeNull();
    expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
    await tool("Lens");
    expect(screen.getByTestId("lens")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Clear the sheet" })).toBeTruthy();
    // Laid over the instrument rows, so the sheet below does not move
    // (Android, 2026-11-22: a lens above the sheet pushed it down 300 px).
    expect(StyleSheet.flatten(screen.getByTestId("lens-over").props.style)).toMatchObject({ position: "absolute", top: 0, bottom: 0 });
    // Put away, the instrument in hand before comes back.
    await fireEvent.press(screen.getByRole("button", { name: "Put the lens away" }));
    expect(screen.queryByTestId("lens")).toBeNull();
    expect(screen.getByRole("radio", { name: "Pencil" }).props.accessibilityState).toMatchObject({ checked: true });
  });

  it("claims a stroke outright: the grant blocks the native responder, and the page's scrolling stops at once", async () => {
    const setNativeProps = jest.fn();
    await render(<HoldScrollView ref={(r) => { if (r) (r as unknown as { setNativeProps: jest.Mock }).setNativeProps = setNativeProps; }}>{bench()}</HoldScrollView>);
    await layOut();
    const sheet = screen.getByTestId("sheet");
    expect(sheet.props.onStartShouldSetResponderCapture()).toBe(true);
    const at = { locationX: 50, locationY: 50, pageX: 50, pageY: 50, touches: [] };
    let granted: unknown;
    await act(() => { granted = sheet.props.onResponderGrant({ nativeEvent: at }); });
    // Android reads true here as "block the native responder" (no scroll view takes the stroke).
    expect(granted).toBe(true);
    expect(setNativeProps).toHaveBeenLastCalledWith({ scrollEnabled: false });
    await act(() => { sheet.props.onResponderRelease({ nativeEvent: at }); });
    expect(setNativeProps).toHaveBeenLastCalledWith({ scrollEnabled: true });
  });

  it("constructs a triangle from two sides and 60° with presses, telling the guide what the website tells it", async () => {
    const onEvent = jest.fn();
    await render(bench(lab(), onEvent));
    await layOut();
    const P: Mm = [30, 100];

    // PQ = 7 cm: the finger stops 0.3 mm past the mark and the line ends on it.
    await finger(P, [60, 100], [100.3, 100]);
    expect(drawn("line")).toHaveLength(1);
    expect(ends(drawn("line")[0]!)).toEqual([30, 100, 100, 100]);
    expect(paper().getByTestId("ruler")).toBeTruthy();

    // The compasses opened from P to the ruler's 4 cm mark, and a long arc from P.
    await tool("Compasses");
    expect(screen.getByRole("radio", { name: "Draw arc" }).props.accessibilityState).toMatchObject({ disabled: true });
    await finger([30.4, 100.3], [50, 100], [70.3, 100.2]);
    expect(screen.getByRole("radio", { name: "Draw arc" }).props.accessibilityState).toMatchObject({ checked: true });
    await swing(P, 46, 10, -100);
    expect(drawn("arc")).toHaveLength(1);
    // The needle moved, by a tap, to where the arc cuts PQ; the same radius cuts the arc.
    await finger([70.5, 99.6]);
    await swing([70, 100], 43, -100, -140);
    expect(drawn("arc")).toHaveLength(2);

    // R marked where the arcs cross and named; the press is a millimetre off.
    await tool("Point");
    expect(screen.getByRole("button", { name: "Name the point P" }).props.accessibilityState).toMatchObject({ disabled: true });
    const R: Mm = [50, 100 - 40 * Math.sin(Math.PI / 3)];
    await finger([R[0] + 0.8, R[1] + 0.7]);
    expect(drawn("point")).toHaveLength(3);
    await press("Name the point R");
    expect(drawn("label").map(textIn)).toEqual(["R"]);

    // From P through R and on to the 9 cm mark: the ruler's edge takes hold of R.
    await tool("Pencil");
    const far = from(P, -60, 90);
    await finger(P, from(P, -58, 50), [far[0] + 0.9, far[1] + 0.2]);
    const arm = ends(drawn("line")[1]!);
    expect(Math.hypot(arm[2]! - 30, arm[3]! - 100)).toBeCloseTo(90, 1);
    expect((Math.atan2(100 - arm[3]!, arm[2]! - 30) * 180) / Math.PI).toBeCloseTo(60, 1);

    // Q joined to the end of the arm: the third side is √67 cm.
    await finger([100, 100], [90, 60], [arm[2]! + 0.6, arm[3]! + 0.6]);
    const third = ends(drawn("line")[2]!);
    expect(Math.hypot(third[2]! - third[0]!, third[3]! - third[1]!) / 10).toBeCloseTo(Math.sqrt(67), 2);

    // The ruler laid to measure, then the protractor: one instrument at a time.
    await tool("Ruler");
    await finger([100, 100], [90, 60], [arm[2]!, arm[3]!]);
    expect(paper().getByTestId("ruler").props.transform ?? paper().getByTestId("ruler").props.matrix).toBeTruthy();
    await tool("Protractor");
    await finger([100.4, 100.2], [60, 100], [30, 100]);
    expect(paper().getByTestId("protractor")).toBeTruthy();
    expect(paper().queryByTestId("ruler")).toBeNull();

    // The same events, in the same order, as the website's own walk.
    expect(onEvent.mock.calls.map((c) => c[0])).toEqual(["line", "radius", "arc", "arc", "crossing", "label", "line", "line", "ruler", "protractor"]);
    // The sheet never writes a length or an angle: only how much is on it.
    expect(screen.getByLabelText("A sheet of plain paper, 16 cm by 12 cm. Drawn on it: 3 lines, 2 arcs and 1 marked point.")).toBeTruthy();
    // (The words are read: the tools' names and the letter R are among them.)
    expect(words()).toMatch(/Pencil.*Compasses/);
    expect(words()).toMatch(/\bR\b/);
    expect(words()).not.toMatch(/8\.2|72|60°|√|\d\.\d/);
  });

  it("draws a whole circle when the compasses are carried right round", async () => {
    const onEvent = jest.fn();
    await render(bench(lab(), onEvent));
    await layOut();
    await finger([40, 60], [70, 60], [90, 60]);
    await tool("Compasses");
    await finger([40, 60], [60, 60], [70, 60]);
    await finger(...Array.from({ length: 40 }, (_, i) => from([40, 60], i * 10, 34)));
    expect(drawn("circle")).toHaveLength(1);
    expect(drawn("circle")[0]!.props.r).toBe("30.00");
    expect(onEvent).toHaveBeenLastCalledWith("circle");
  });

  it("takes back one thing at a time, clears the sheet, and brings a cleared sheet back", async () => {
    await render(bench());
    await layOut();
    const undo = () => screen.getByRole("button", { name: "Undo" });
    expect(undo().props.accessibilityState).toMatchObject({ disabled: true });
    await finger([20, 20], [60, 20], [100, 20]);
    await finger([20, 40], [60, 40], [100, 40]);
    expect(drawn("line")).toHaveLength(2);
    await press("Undo");
    expect(drawn("line")).toHaveLength(1);
    await press("Lift the ruler and protractor");
    expect(paper().queryByTestId("ruler")).toBeNull();
    expect(drawn("line")).toHaveLength(1);
    await press("Clear the sheet");
    expect(drawn("line")).toHaveLength(0);
    await press("Undo");
    expect(drawn("line")).toHaveLength(1);
    await press("Undo");
    expect(drawn("line")).toHaveLength(0);
    expect(undo().props.accessibilityState).toMatchObject({ disabled: true });
  });

  it("reaches as a finger does: far for a press, only a little for a moving finger", async () => {
    await render(bench());
    await layOut();
    await finger([30, 100], [60, 100], [110.4, 100]);
    expect(ends(drawn("line")[0]!)).toEqual([30, 100, 110, 100]);
    // A press 2 mm from the end of the line starts the next line on the end itself.
    await finger([31.5, 101.5], [50, 60], [70, 20]);
    expect(ends(drawn("line")[1]!).slice(0, 2)).toEqual([30, 100]);
    // Opened to the ruler's 7.5 cm mark: the line's end 5 mm on does not pull a moving finger.
    await finger([30, 100], [60, 100], [110, 100]);
    await tool("Compasses");
    await finger([31, 101], [70, 100], [105.3, 100.4]);
    await finger(...Array.from({ length: 6 }, (_, i) => from([30, 100], -20 - i * 8, 80)));
    expect(drawn("arc")[0]!.props.d).toMatch(/ A 75\.00 75\.00 /);
    // Stopped within 2 mm of the end, the pencil leg is on the end itself: 8 cm.
    await tool("Set radius");
    await finger([31, 101], [70, 100], [108.6, 100.8]);
    await finger(...Array.from({ length: 6 }, (_, i) => from([30, 100], -20 - i * 8, 80)));
    expect(drawn("arc")[1]!.props.d).toMatch(/ A 80\.00 80\.00 /);
  });

  it("marks an angle off with a protractor that may draw, and not with one that only measures", async () => {
    const near = from([40, 90], -50.3, 50.4);
    const markAt = async (l: ConstructionLab) => {
      const view = await render(bench(l));
      await layOut();
      await finger([40, 90], [80, 90], [120, 90]);
      await tool("Protractor");
      await finger([40, 90], [80, 90], [120, 90]);
      await tool("Point");
      await finger(from([40, 90], -45, 50), near);
      const mark = drawn("point").at(-1)!;
      const at = [Number(mark.props.cx), Number(mark.props.cy)] as const;
      await view.unmount();
      return at;
    };
    const [x, y] = await markAt(lab({ protractor: "draw" }));
    // On the whole degree: 50°, on the rim.
    expect((Math.atan2(90 - y, x - 40) * 180) / Math.PI).toBeCloseTo(50, 1);
    expect(Math.hypot(x - 40, y - 90)).toBeCloseTo(50, 1);
    // Where the finger was, not on a degree mark.
    const [fx] = await markAt(lab());
    expect(fx).toBeCloseTo(near[0], 2);
  });

  it("has no protractor where the practical gives none, and offers A to H where it names no letters", async () => {
    await render(bench(lab({ protractor: "none", labels: undefined })));
    expect(screen.queryByRole("radio", { name: "Protractor" })).toBeNull();
    expect(within(screen.getByLabelText("Instrument")).getAllByRole("radio")).toHaveLength(5);
    await tool("Point");
    expect(within(screen.getByTestId("names")).getAllByRole("button").map((b) => b.props.accessibilityLabel)).toEqual(
      ["A", "B", "C", "D", "E", "F", "G", "H"].map((n) => `Name the point ${n}`));
  });

  it("holds the page still while a finger is on the sheet, and lets it go on the lift", async () => {
    await render(<HoldScrollView testID="page">{bench()}</HoldScrollView>);
    await layOut();
    const page = () => screen.getByTestId("page").props.scrollEnabled;
    expect(page()).toBe(true);
    await fireEvent(screen.getByTestId("sheet"), "responderGrant", touch([20, 20]));
    expect(page()).toBe(false);
    await fireEvent(screen.getByTestId("sheet"), "responderMove", touch([60, 20]));
    await fireEvent(screen.getByTestId("sheet"), "responderRelease", touch([60, 20], false));
    expect(page()).toBe(true);
  });

  // The parallel practical's sheet: the line AB and the point P printed on it.
  const given = { points: [{ name: "A", x_cm: 2, y_cm: 8.5 }, { name: "B", x_cm: 13, y_cm: 8.5 }, { name: "P", x_cm: 5.5, y_cm: 4.3 }], lines: [{ from: 0, to: 1 }] };

  it("starts with the practical's figure printed on it, which the instruments meet and Undo and Clear leave alone", async () => {
    await render(bench(lab({ given, labels: ["N", "Q"] })));
    await layOut();
    expect(paper().getAllByTestId("given-line")).toHaveLength(1);
    expect(ends(paper().getByTestId("given-line"))).toEqual([20, 85, 130, 85]);
    expect(paper().getAllByTestId("given-label").map(textIn)).toEqual(["A", "B", "P"]);
    expect(drawn("line")).toHaveLength(0);
    expect(screen.getByTestId("paper").props.accessibilityLabel).toBe(
      "A sheet of plain paper, 16 cm by 12 cm. A figure is given on it, with the points A, B, P. Drawn on it: 0 lines, 0 arcs and 0 marked points.");
    expect(screen.getByRole("button", { name: "Clear the sheet" })).toBeDisabled();

    // A press near P starts a line on P itself; drawn down across AB, it ends on AB.
    await finger([56, 44], [55, 60], [55, 84.4]);
    expect(ends(drawn("line")[0]!)).toEqual([55, 43, 55, 85]);
    await tool("Point");
    await finger([55.4, 85.3]);
    await press("Name the point N");
    expect(drawn("label").map(textIn)).toEqual(["N"]);
    // A printed point keeps its letter: it is not offered, and P cannot be renamed.
    expect(screen.queryByRole("button", { name: "Name the point P" })).toBeNull();
    await finger([55, 43]);
    expect(screen.getByRole("button", { name: "Name the point Q" })).toBeDisabled();

    await press("Clear the sheet");
    expect(drawn("line")).toHaveLength(0);
    expect(paper().getAllByTestId("given-line")).toHaveLength(1);
    expect(paper().getAllByTestId("given-label")).toHaveLength(3);
  });

  it("hands up the drawing as it changes, and goes on from a drawing it is handed", async () => {
    const kept: StoredFigure[] = [];
    const l = lab();
    const first = await render(<ConstructionBench practical={practical(l)} lab={l} table={[]} onRecord={() => undefined} onDrawing={(d) => kept.push(d)} />);
    await layOut();
    await finger([30, 100], [60, 100], [100, 100]);
    await tool("Compasses");
    await finger([30, 100], [50, 100], [70, 100]);
    await swing([30, 100], 44, -20, -80);
    expect(kept).toHaveLength(2);
    expect(kept[1]!.items[0]).toEqual({ k: "l", x: 30, y: 100, u: 100, v: 100 });
    expect(kept[1]!.items[1]).toMatchObject({ k: "a", x: 30, y: 100, r: 40 });
    await press("Undo");
    expect(kept[2]!.items).toHaveLength(1);
    await first.unmount();

    // Opened again: the drawing is where it was left, and is worked on.
    await render(<ConstructionBench practical={practical(l)} lab={l} table={[]} onRecord={() => undefined} drawing={kept[1]} />);
    await layOut();
    expect(drawn("line")).toHaveLength(1);
    expect(drawn("arc")).toHaveLength(1);
    await finger([100.3, 100.2], [100, 60], [100, 40]);
    expect(ends(drawn("line")[1]!)).toEqual([100, 100, 100, 40]);
  });

  it("shows a kept drawing as it was left, with the printed figure and nothing to press", async () => {
    const drawing: StoredFigure = { items: [
      { k: "l", x: 55, y: 43, u: 55, v: 85 }, { k: "a", x: 55, y: 43, r: 50, f: 0.6, s: 1.9 }, { k: "p", x: 55, y: 85 }, { k: "n", x: 55, y: 85, t: "N" },
    ] };
    const shown = await render(<ConstructionDrawing lab={lab({ given })} figure={drawing} label="Your construction" />);
    const keptSheet = screen.getByTestId("kept-drawing");
    expect(keptSheet.props.accessibilityLabel).toBe(
      "Your construction. A sheet of plain paper, 16 cm by 12 cm. A figure is given on it, with the points A, B, P. Drawn on it: 1 line, 1 arc and 1 marked point.");
    expect(within(keptSheet).getAllByTestId("given-line")).toHaveLength(1);
    expect(within(keptSheet).getAllByTestId("drawn-line")).toHaveLength(1);
    expect(within(keptSheet).getAllByTestId("drawn-arc")).toHaveLength(1);
    expect(within(keptSheet).getAllByTestId("drawn-label").map(textIn)).toEqual(["N"]);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryByTestId("sheet")).toBeNull();
    await shown.unmount();
    // No drawing, nothing shown.
    await render(<ConstructionDrawing lab={lab()} figure={{ items: [] }} />);
    expect(screen.toJSON()).toBeNull();
  });

  it("is the bench of a construction practical, with the part its guide points at ringed", async () => {
    const p = practical(lab());
    expect(hasBench(p)).toBe(true);
    await render(<LabBench practical={p} table={[]} onRecord={() => undefined} focus="compasses" />);
    expect(screen.getByRole("radio", { name: "Compasses" }).props.accessibilityHint).toBe("The step in hand is about this");
    expect(screen.getByRole("radio", { name: "Pencil" }).props.accessibilityHint).toBeUndefined();
  });
});

// Where the learner sees the drawing again: under the marks of a practical
// that has been checked (the player, the review and the result share this
// block), and on an exam's question once it can no longer be changed.
describe("a construction's drawing, kept with the answer", () => {
  const sheet = lab({ given: { points: [{ name: "A", x_cm: 2, y_cm: 8.5 }, { name: "B", x_cm: 13, y_cm: 8.5 }], lines: [{ from: 0, to: 1 }] } });
  const task = practical(sheet);
  const figure: StoredFigure = { items: [{ k: "l", x: 55, y: 43, u: 55, v: 85 }, { k: "a", x: 55, y: 43, r: 50, f: 0.6, s: 1.9 }] };
  const answer = JSON.stringify({ steps: ["4.2"], figure });
  const reveal = { check: { graph: null, table: null, steps: [{ checked: true, correct: true, marks: 2, score: 2 }], marks: 2, score: 2 }, max: 4, score: 2, self_marks: null,
    practical: { ...task, steps: [{ prompt: "Measure $|QR|$.", kind: "number", unit: "cm", answer: 4.2, tolerance: 0.1, marks: 2 }], model_answer: "4.2 cm.",
      rubric: [{ criterion: "An arc from P cutting AB twice.", marks: 2 }] } } as unknown as PracticalReveal;

  it("is shown above the marking guide of a checked practical, and not where there is none", async () => {
    const shown = await render(<PracticalSelfMark task={task} reveal={reveal} answer={answer} />);
    expect(screen.getByText("Your construction")).toBeTruthy();
    const keptSheet = screen.getByTestId("kept-drawing");
    expect(within(keptSheet).getAllByTestId("given-line")).toHaveLength(1);
    expect(within(keptSheet).getAllByTestId("drawn-line")).toHaveLength(1);
    expect(within(keptSheet).getAllByTestId("drawn-arc")).toHaveLength(1);
    await shown.unmount();
    await render(<PracticalSelfMark task={task} reveal={reveal} answer={JSON.stringify({ steps: ["4.2"] })} />);
    expect(screen.queryByTestId("kept-drawing")).toBeNull();
    expect(screen.queryByText("Your construction")).toBeNull();
  });

  it("stays on an exam's locked question, and is left to the marked block in Prep", async () => {
    const card = (kept: boolean) => (
      <PracticalCard practical={task} stem="Construct." label="Question 1" locked submitLabel="" onAnswer={() => undefined} given={answer} keptDrawing={kept} />
    );
    const exam = await render(card(true));
    expect(screen.getByTestId("kept-drawing")).toBeTruthy();
    expect(screen.queryByTestId("sheet")).toBeNull();
    await exam.unmount();
    await render(card(false));
    expect(screen.queryByTestId("kept-drawing")).toBeNull();
  });
});

// The construction sheet's own coach: one slim bar, which the page that
// holds the sheet stands at its foot (HoldScrollView), with the whole step,
// Back, Why? and All steps behind its button.
describe("the construction sheet's step bar", () => {
  const guide = { steps: [
    { text: "Draw $PQ$, 7 cm long.", where: "bench", done: "line", focus: "pencil" },
    { text: "Open the compasses to 4 cm.", where: "bench", done: "radius", focus: "compasses" },
  ], notes: [{ on: "line", see: "The line ends on the mark.", why: "The ruler was read where the pencil stopped." }] } as unknown as LabGuide;
  const card = (onWalk?: () => Promise<never>) => (
    <PracticalCard practical={{ ...practical(lab(), guide), procedure: ["Draw the base.", "Swing the arcs."] } as Practical} stem="Construct." label="Question 1"
      locked={false} submitLabel="Check my practical" onAnswer={() => undefined} onWalk={onWalk as never} />
  );

  it("stands at the foot of the page, is moved on by the sheet, and opens to the whole step with Why? and All steps", async () => {
    await render(<HoldScrollView>{card(async () => ({}) as never)}</HoldScrollView>);
    await layOut();
    const bar = screen.getByTestId("construct-step");
    // The number short ("1/2"), said in full; two lines of the step.
    expect(within(bar).getByTestId("step-n").props.children).toBe("1/2");
    expect(within(bar).getByLabelText("Step 1 of 2")).toBeTruthy();
    expect(within(bar).getByTestId("step-line").props.numberOfLines).toBe(2);
    // Next and the open button are a thumb's target, 44 tall at least.
    expect(StyleSheet.flatten(within(bar).getByTestId("step-open").props.style).height).toBeGreaterThanOrEqual(44);
    expect(StyleSheet.flatten(within(bar).getByTestId("coach-next").props.style).minHeight).toBeGreaterThanOrEqual(44);
    // The other benches' card of a coach is not here.
    expect(screen.queryByTestId("lab-coach")).toBeNull();
    await finger([30, 100], [60, 100], [100, 100]);
    expect(within(screen.getByTestId("construct-step")).getByLabelText("Step 2 of 2")).toBeTruthy();
    expect(screen.queryByText("The line ends on the mark.")).toBeNull();
    await press("Show the whole step");
    await press("Why?");
    expect(screen.getByText("The line ends on the mark.")).toBeTruthy();
    await press("All steps");
    expect(screen.queryByText("The line ends on the mark.")).toBeNull();
    await press("Back");
    expect(within(screen.getByTestId("construct-step")).getByLabelText("Step 1 of 2")).toBeTruthy();
    for (const id of ["coach-back", "coach-next", "step-why", "step-all"]) {
      expect(StyleSheet.flatten(screen.getByTestId(id).props.style).minHeight).toBeGreaterThanOrEqual(44);
    }
    await press("Show less of the step");
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  });

  it("goes above the sheet on a page with no foot, and has no Why? in a mock", async () => {
    await render(card());
    await layOut();
    expect(screen.getByTestId("construct-step")).toBeTruthy();
    await finger([30, 100], [60, 100], [100, 100]);
    await press("Show the whole step");
    expect(screen.queryByRole("button", { name: "Why?" })).toBeNull();
    expect(screen.getByRole("button", { name: "All steps" })).toBeTruthy();
  });
});

// A bank practical's own guide (internal/qbank/testdata), walked on the
// phone exactly as its steps say: each event the sheet tells moves the coach
// on as on the website, to the last step.
test("the bank's two-sides-and-60° guide is ticked off, step by step, by the phone's sheet", async () => {
  const stored = JSON.parse(readFileSync(resolve(__dirname, "..", "..", "..", "internal", "qbank", "testdata", "lab_construction_triangle_sas.json"), "utf8")).practical;
  const steps = (stored.lab.guide as LabGuide).steps ?? [];
  let place = { at: 0, got: 0 };
  const reached: number[] = [];
  const onEvent = (e: string) => { place = stepAfter(steps, place, e); reached.push(place.at); };
  await render(bench(stored.lab.construction as ConstructionLab, onEvent));
  await layOut();
  const P: Mm = [30, 100];
  const Q: Mm = [100, 100];
  const X: Mm = [70, 100];
  const Y: Mm = [50, 100 - 40 * Math.sin(Math.PI / 3)];
  // 1. PQ, 7 cm. 2. The compasses opened to 4 cm on P. 3. A long arc across PQ.
  await finger(P, [60, 100], Q);
  await tool("Compasses");
  await finger(P, [50, 100], X);
  await swing(P, 40, 10, -100);
  // 4. X where the arc cuts PQ. 5. The needle on X, an arc across the first.
  await tool("Point");
  await finger(X);
  await press("Name the point X");
  await tool("Compasses");
  await finger(X);
  await swing(X, 40, -100, -140);
  // 6. Y where the arcs cross. 7. From P through Y to the 9 cm mark.
  await tool("Point");
  await finger(Y);
  await press("Name the point Y");
  await tool("Pencil");
  const R = from(P, -60, 90);
  await finger(P, from(P, -58, 50), R);
  // 8. R named, and P and Q. 9. QR joined.
  await tool("Point");
  for (const [spot, n] of [[R, "R"], [P, "P"], [Q, "Q"]] as const) {
    await finger(spot);
    await press(`Name the point ${n}`);
    // Step 8 names three points: the coach waits for the third.
    if (n !== "Q") expect(place.at).toBe(7);
  }
  expect(place.at).toBe(8);
  await tool("Pencil");
  await finger(Q, [90, 60], R);
  // 10. The ruler from Q to R. 11. The protractor on Q along QP.
  await tool("Ruler");
  await finger(Q, [90, 60], R);
  await tool("Protractor");
  await finger(Q, [60, 100], P);
  expect(place.at).toBe(steps.length);
  // The coach never went backwards on the way.
  expect(reached).toEqual([...reached].sort((a, b) => a - b));
});

// The phone walkthrough of 2026-11-22: Undo, Lift and Clear were icons
// alone, and Check yourself's header was 32 tall with its text running past
// the box.
test("Undo, Lift and Clear each have a word under the icon, and keep their whole names", async () => {
  await render(bench());
  await layOut();
  for (const [name, word] of [["Undo", "Undo"], ["Lift the ruler and protractor", "Lift"], ["Clear the sheet", "Clear"]] as const) {
    expect(within(screen.getByRole("button", { name })).getByText(word)).toBeTruthy();
  }
});

test("Check yourself opens from a header a thumb can hit, and its text wraps inside the box", async () => {
  await render(<CheckYourself checks={["The largest angle of a triangle is opposite its longest side, and the smallest opposite its shortest."]} />);
  const head = screen.getByTestId("check-yourself-head");
  expect(StyleSheet.flatten(head.props.style).minHeight).toBeGreaterThanOrEqual(44);
  await fireEvent.press(head);
  expect(screen.getByText(/largest angle/)).toBeTruthy();
  // The words sit in a view that takes the rest of the line and may shrink.
  expect(StyleSheet.flatten(screen.getByTestId("check-yourself-words").props.style)).toMatchObject({ flex: 1, minWidth: 0 });
});
