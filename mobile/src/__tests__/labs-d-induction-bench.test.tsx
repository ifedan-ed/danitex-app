// The induction bench worked on the phone as a learner works it (ported
// from web/src/labs/induction.dom.test.tsx): the needle swings in time and
// is stopped by the learner's own thumb, the meters are needles to be read,
// every event is told to the guide, and readings land in their own cells.
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import type { Practical as PublicPractical } from "@/api/prep";
import { magnetCoilTask, transformerTask } from "@/features/labs/bench/fixtures";
import { InductionBench } from "@/features/labs/bench/InductionBench";

const blank = (p: PublicPractical) => (p.table?.rows ?? []).map((r) => (r ?? []).map(() => ""));
const press = async (name: string | RegExp, times = 1) => { for (let i = 0; i < times; i += 1) await fireEvent.press(screen.getByRole("button", { name })); };
const chip = async (name: string) => { await fireEvent.press(screen.getByText(name)); };
// The wall clock the bench reads, moved on with the frames: a frame each
// 50 ms here (the bench steps its own fixed grid however far a frame goes).
let wall = 0;
const now = () => wall;
const frames = async (ms: number) => {
  for (let t = 0; t < ms; t += 50) {
    const by = Math.min(50, ms - t);
    wall += by;
    await act(async () => { jest.advanceTimersByTime(by); });
  }
};
jest.setTimeout(30_000);
const said = (label: RegExp) => screen.getByLabelText(label).props.accessibilityLabel as string;

beforeEach(() => { jest.useFakeTimers(); wall = 0; });
afterEach(() => { jest.useRealTimers(); });

describe("the magnet and the coil", () => {
  const task = magnetCoilTask();
  const lab = task.lab!.induction!;

  it("sets the zero, tests the meter, kicks the needle with a quick push, stops it at its furthest, and records it", async () => {
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<InductionBench practical={task} lab={lab} table={blank(task)} onRecord={onRecord} onEvent={onEvent} now={now} />);
    expect(said(/^Galvanometer/)).toMatch(/between the 1 and 2 marks on the right/);
    await press("Zero screw: turn to the left", 3);
    expect(said(/^Galvanometer/)).toMatch(/The needle is on zero/);
    expect(onEvent).toHaveBeenCalledWith("zero");
    await press("Join the cell, current in at +");
    expect(onEvent).toHaveBeenCalledWith("tested");
    await frames(1500);
    expect(said(/^Galvanometer/)).toMatch(/between the 1 and 2 marks on the right/);
    await press("Join the coil again");
    await frames(1500);
    await chip("2");
    expect(onEvent).toHaveBeenCalledWith("row");
    // The quick push in slow motion: 0.2715 s of the bench is 1.086 s of the clock.
    await fireEvent(screen.getByLabelText("Slow motion"), "valueChange", true);
    await press("Push in quickly");
    await frames(1072);
    wall += 14;
    await press("Stop the needle");
    expect(onEvent).toHaveBeenCalledWith("peak");
    expect(said(/^Galvanometer/)).toMatch(/between the 13 and 14 marks on the right/);
    await chip("Right");
    await fireEvent.changeText(screen.getByTestId("ind-kick"), "13");
    await press("Record");
    expect(onRecord).toHaveBeenCalledWith(1, 1, "right");
    expect(onRecord).toHaveBeenCalledWith(1, 2, "13");
    expect(onEvent).toHaveBeenCalledWith("record");
    await fireEvent(screen.getByLabelText("Slow motion"), "valueChange", false);
    await press("Let the needle go");
    await frames(2500);
    expect(onEvent).toHaveBeenCalledWith("push");
    expect(onEvent).toHaveBeenCalledWith("still");
  });

  it("kicks the other way pulling out, and catches a needle stopped after its furthest as late", async () => {
    const onEvent = jest.fn();
    await render(<InductionBench practical={task} lab={lab} table={blank(task)} onRecord={() => undefined} onEvent={onEvent} now={now} />);
    await press("Zero screw: turn to the left", 3);
    await press("Push in quickly");
    await frames(3000);
    await press("Pull out quickly");
    await frames(400);
    await press("Stop the needle");
    expect(onEvent).toHaveBeenCalledWith("late");
    await press("Let the needle go");
    await frames(3000);
    expect(onEvent).toHaveBeenCalledWith("pull");
  });
});

describe("the transformer", () => {
  const task = transformerTask();
  const lab = task.lab!.induction!;
  const knob = async (steps: number) => {
    // The knob from 0, a leap of 25 steps and then single steps.
    for (let i = 0; i < Math.floor(steps / 25); i += 1) await press("Knob: further higher");
    await press("Knob: a little higher", steps % 25);
  };

  it("fits a secondary, clamps the yoke, sets V₁ to 4.0 V, records a row, and loses volts on load", async () => {
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<InductionBench practical={task} lab={lab} table={blank(task)} onRecord={onRecord} onEvent={onEvent} />);
    await chip("150 turns");
    expect(onEvent).toHaveBeenCalledWith("coil");
    await press("Clamp the yoke");
    expect(onEvent).toHaveBeenCalledWith("clamp");
    await press("Switch on");
    expect(onEvent).toHaveBeenCalledWith("supply_on");
    await knob(201);
    expect(onEvent).toHaveBeenCalledWith("vp_set");
    expect(said(/^Voltmeter V₁/)).toMatch(/between the 4\.0 and 4\.1 marks/);
    await chip("300 turns");
    expect(screen.getByText("Switch the supply off before changing the secondary.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("tr-vp"), "4.0");
    await fireEvent.changeText(screen.getByTestId("tr-vs"), "1.92");
    await fireEvent.changeText(screen.getByTestId("tr-ip"), "0.16");
    await press("Record");
    expect(onRecord).toHaveBeenCalledWith(1, 2, "4.0");
    expect(onRecord).toHaveBeenCalledWith(1, 3, "1.92");
    expect(onRecord).toHaveBeenCalledWith(1, 4, "0.16");
    expect(onEvent).toHaveBeenCalledWith("record");
    await press("Close the load switch");
    expect(onEvent).toHaveBeenCalledWith("load_on");
    expect(said(/^Voltmeter V₁/)).toMatch(/between the 3\.7 and 3\.8 marks/);
    expect(screen.getByText("Row 6: 150 turns, 2.0 Ω load")).toBeTruthy();
    onEvent.mockClear();
    await press("Knob: a little higher", 12);
    expect(onEvent).toHaveBeenCalledWith("vp_set");
  });

  it("trips the supply with the load across 600 turns", async () => {
    const onEvent = jest.fn();
    await render(<InductionBench practical={task} lab={lab} table={blank(task)} onRecord={() => undefined} onEvent={onEvent} />);
    await chip("600 turns");
    await press("Clamp the yoke");
    await press("Close the load switch");
    await press("Switch on");
    await knob(230);
    expect(onEvent).toHaveBeenCalledWith("tripped");
    expect(said(/^Voltmeter V₁/)).toMatch(/at zero/);
    await press("Reset the supply");
    expect(screen.getByRole("button", { name: "Switch on" })).toBeTruthy();
  });
});
