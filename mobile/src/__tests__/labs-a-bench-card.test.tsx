/// <reference types="node" />
// A practical with a virtual lab in the app's practical card: the bench is
// drawn above the table and what is read off it goes into the table; the
// guide's coach moves on as the bench is worked; and graph paper plots a
// point where it is tapped. The practicals are the bank's own test labs
// (internal/qbank/testdata) and the website's fixtures.
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { AccessibilityInfo } from "react-native";

import type { Practical } from "@/api/prep";
import { foodTask, ohmTask, pendulumTask, quadraticTask } from "@/features/labs/bench/fixtures";
import { GraphPaperBench } from "@/features/labs/bench/GraphPaperBench";
import { marginsOf, paperSize, pointAt, toggled, U } from "@/features/labs/bench/paperTap";
import { PracticalCard, tableAsCards } from "@/features/prep/PracticalCard";

test("a table too wide for a phone is filled a row at a time, each column labelled", async () => {
  expect(tableAsCards(bank("pendulum"))).toBe(true); // four columns
  expect(tableAsCards(foodTask())).toBe(true); // three, with words to write
  expect(tableAsCards(pendulumTask())).toBe(false); // three numbers: a grid
  expect(tableAsCards(ohmTask())).toBe(false); // two numbers
  await render(<PracticalCard practical={bank("pendulum")} stem="Find g." label="Practical" locked={false} submitLabel="Check" onAnswer={jest.fn()} />);
  expect(screen.getByTestId("table-row-1")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("t for 20 oscillations, row 2"), "35.80");
  expect(screen.getByLabelText("t for 20 oscillations, row 2").props.value).toBe("35.80");
});

// The guide's ring breathes unless less motion is asked for: asked for here, so
// no animation runs on in the background of the tests.
beforeEach(() => { jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true); });

const bank = (name: string) => JSON.parse(readFileSync(resolve(__dirname, "..", "..", "..", "internal", "qbank", "testdata", `lab_${name}.json`), "utf8")).practical as Practical;

function card(p: Practical, onAnswer = jest.fn()) {
  return <PracticalCard practical={p} stem="Verify Ohm’s law." label="Practical" locked={false} submitLabel="Check my answer" onAnswer={onAnswer}
    onWalk={async () => ({ right: true }) as never} />;
}

test("a reading at the Ohm's law bench goes into the table, and the coach moves on", async () => {
  const onAnswer = jest.fn();
  await render(card(bank("ohm"), onAnswer));
  expect(screen.getByText("The bench")).toBeTruthy();
  expect(screen.getByText("Step 1 of 8")).toBeTruthy();
  // Closing the key completes step 2; step 1 (look at the circuit) is
  // passed over with it, as the guide allows.
  await fireEvent.press(screen.getByTestId("ohm-key"));
  expect(screen.getByText("Step 3 of 8")).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId("ohm-volts"), "0.90");
  await fireEvent.press(screen.getByTestId("ohm-volts-record"));
  expect(screen.getByText("Recorded 0.90 V for I = 0.20 A.")).toBeTruthy();
  expect(screen.getByLabelText("V, row 1").props.value).toBe("0.90");
  // The table's number box and the bench's reading box have the Done bar
  // over the iPhone's number pad, which has no key of its own to close it.
  expect(screen.getByLabelText("V, row 1").props.inputAccessoryViewID).toBe("dx-keyboard-done");
  expect(screen.getByTestId("keyboard-done")).toBeTruthy();
  // The first answer counts: what is missing is said, a second tap sends it.
  await fireEvent.press(screen.getByTestId("practical-submit"));
  await fireEvent.press(screen.getByTestId("practical-submit"));
  expect(onAnswer).toHaveBeenCalledTimes(1);
  expect(onAnswer.mock.calls[0][0]).toContain("0.90");
});

test("a reading that is not a number is refused at the bench", async () => {
  await render(card(bank("ohm")));
  await fireEvent.changeText(screen.getByTestId("ohm-volts"), "about one");
  await fireEvent.press(screen.getByTestId("ohm-volts-record"));
  expect(screen.getByText("Type the voltmeter reading as a number, for example 1.35.")).toBeTruthy();
  expect(screen.getByLabelText("V, row 1").props.value).toBe("");
});

test("osmosis: a strip weighed on the balance is recorded as its mass before", async () => {
  await render(card(bank("osmosis")));
  await fireEvent.press(screen.getByTestId("osmosis-weigh"));
  await fireEvent.press(screen.getByTestId("osmosis-record"));
  expect(screen.getByText(/^Recorded \d+\.\d\d g as the mass before/)).toBeTruthy();
});

test("graph paper: a tap plots the nearest crossing, a second tap rubs it out", async () => {
  const p = quadraticTask();
  await render(card(p));
  const paper = screen.getByTestId("graph-paper");
  const lab = p.lab!.graph_paper!;
  const size = paperSize(p.graph!, lab);
  // Drawn at its own width, one unit a point: x = 1, y = 4 is at…
  await fireEvent(paper, "layout", { nativeEvent: { layout: { width: size.w, height: size.h, x: 0, y: 0 } } });
  const M = marginsOf(p.graph!);
  const u = M.left + ((1 - p.graph!.x.min) / lab.small_x) * U;
  const v = size.h - M.bottom - ((4 - p.graph!.y.min) / lab.small_y) * U;
  await fireEvent.press(paper, { nativeEvent: { locationX: u + 1, locationY: v - 1 } });
  expect(screen.getByLabelText("Point 1, 4. Remove")).toBeTruthy();
  await fireEvent.press(paper, { nativeEvent: { locationX: u, locationY: v } });
  expect(screen.queryByLabelText("Point 1, 4. Remove")).toBeNull();
});

// A sheet of two graphs (internal/qbank/testdata/lab_quadratic_line.json):
// each graph's points are sorted out by the table and joined its own way,
// the quadratic's by a curve and the line's by a ruled line, with a key.
test("graph paper: a quadratic and a line on one sheet, each joined its own way", async () => {
  const stored = JSON.parse(readFileSync(resolve(__dirname, "..", "..", "..", "internal", "qbank", "testdata", "lab_quadratic_line.json"), "utf8")).practical;
  const p = bank("quadratic_line");
  const typed = (stored.table.expected as (number | null)[][]).map((r) => r.map((v) => (v === null ? "" : String(v))));
  await render(<GraphPaperBench graph={p.graph!} lab={p.lab!.graph_paper!} points={stored.graph.points} given={stored.table.rows} table={typed} />);
  expect(screen.getByTestId("curve-0")).toBeTruthy();
  expect(screen.getByTestId("line-1")).toBeTruthy();
  expect(screen.getByLabelText("Key")).toBeTruthy();
  expect(screen.getByText("y = 2x + 1")).toBeTruthy();
});

describe("tapping graph paper", () => {
  const graph = { x: { min: -3, max: 5 }, y: { min: -6, max: 12 } };
  const lab = { small_x: 0.1, small_y: 0.2 };
  const size = paperSize(graph, lab);
  const M = marginsOf(graph);
  it("is sized to its squares", () => {
    expect(size).toEqual({ w: 80 * U + M.left + M.right, h: 90 * U + M.top + M.bottom });
  });
  it("lands on the nearest crossing", () => {
    expect(pointAt(M.left + 3.4 * U, size.h - M.bottom - 2.6 * U, graph, lab)).toEqual({ x: -2.7, y: -5.4 });
  });
  it("numbers an axis along the sheet's edge outside it, as the website does", () => {
    // A sheet from 0° to 360° with y from 0: room on the left and below for the numbers.
    expect(marginsOf({ x: { min: 0, max: 360 }, y: { min: -1.2, max: 1.2 } })).toEqual({ left: 40, right: 22, top: 12, bottom: 12 });
    expect(marginsOf({ x: { min: -3, max: 4 }, y: { min: 0, max: 8 } })).toEqual({ left: 12, right: 22, top: 12, bottom: 26 });
  });
  it("ignores a tap off the paper", () => {
    expect(pointAt(0, 0, graph, lab)).toBeNull();
    expect(pointAt(size.w + 20, size.h / 2, graph, lab)).toBeNull();
  });
  it("adds a new point and takes off one already there", () => {
    expect(toggled([{ x: 1, y: 2 }], { x: 0, y: 0 })).toEqual([{ x: 1, y: 2 }, { x: 0, y: 0 }]);
    expect(toggled([{ x: 1, y: 2 }, { x: 0, y: 0 }], { x: 1, y: 2.0000000001 })).toEqual([{ x: 0, y: 0 }]);
  });
});
