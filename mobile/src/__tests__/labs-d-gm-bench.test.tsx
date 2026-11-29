// The GM counter worked on the phone as a learner works it (ported from
// web/src/labs/gm.dom.test.tsx): the scaler counts for its preset time and
// shows the practical's stored count for a reading taken as stated, the
// rule is drawn to be read and never written out, every event is told to
// the guide, and a count lands in its own row of the table.
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import type { Practical as PublicPractical } from "@/api/prep";
import { absorptionTask, halfLifeTask } from "@/features/labs/bench/fixtures";
import { GMCounterBench } from "@/features/labs/bench/GMCounterBench";
import { shakeS, settleS } from "@/features/labs/bench/gm";

const blank = (p: PublicPractical) => (p.table?.rows ?? []).map((r) => (r ?? []).map(() => ""));
const press = async (name: string | RegExp, times = 1) => { for (let i = 0; i < times; i += 1) await fireEvent.press(screen.getByRole("button", { name })); };
const chip = async (name: string) => { await fireEvent.press(screen.getByText(name)); };
// The wall clock the bench reads, moved on with the frames, 100 ms a frame.
let wall = 0;
const now = () => wall;
const frames = async (ms: number) => {
  for (let t = 0; t < ms; t += 100) {
    const by = Math.min(100, ms - t);
    wall += by;
    await act(async () => { jest.advanceTimersByTime(by); });
  }
};
const scaler = () => Number(screen.getByTestId("scaler-count").props.children);
const lens = () => String(screen.getByTestId("rule-lens").props.accessibilityLabel ?? "");
jest.setTimeout(60_000);

beforeEach(() => { jest.useFakeTimers(); wall = 0; });
afterEach(() => { jest.useRealTimers(); });

describe("the GM counter, absorption", () => {
  it("counts the background, sets the tube at 3.0 cm, counts through the aluminium and records each count", async () => {
    const task = absorptionTask();
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<GMCounterBench practical={task} lab={task.lab!.gm_counter!} table={blank(task)} onRecord={onRecord} onEvent={onEvent} now={now} />);
    await chip("20×");
    await chip("300 s");
    await press("Start a count");
    await frames(15_100);
    expect(scaler()).toBe(140);
    expect(onEvent).toHaveBeenCalledWith("background");
    await press("Take the source out with the tongs");
    expect(onEvent).toHaveBeenCalledWith("out");
    // From 6.0 cm in: three centimetres, then nothing more.
    await press("Tube: further in", 3);
    expect(lens()).toMatch(/The tube's window is on the 3\.0 mark/);
    expect(onEvent).toHaveBeenCalledWith("placed");
    await chip("60 s");
    await press("Start a count");
    await frames(3_100);
    expect(scaler()).toBe(1212);
    await press("Record 1212 for 0.0 mm");
    expect(onRecord).toHaveBeenLastCalledWith(0, 1, "1212");
    await chip("Aluminium 1.0 mm");
    await chip("Aluminium 0.5 mm");
    expect(onEvent).toHaveBeenCalledWith("absorber");
    await press("Start a count");
    await frames(3_100);
    expect(scaler()).toBe(228);
    await press("Record 228 for 1.5 mm");
    expect(onRecord).toHaveBeenLastCalledWith(3, 1, "228");
    await press("Tube: a little in", 5);
    expect(onEvent).toHaveBeenCalledWith("moved");
    await chip("Lead 10 mm");
    expect(onEvent).toHaveBeenCalledWith("lead");
  });
});

describe("the GM counter, half-life", () => {
  it("shakes the generator, starts the watch as the layers separate, and counts 10 s at t = 0", async () => {
    const task = halfLifeTask();
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<GMCounterBench practical={task} lab={task.lab!.gm_counter!} table={blank(task)} onRecord={onRecord} onEvent={onEvent} now={now} />);
    await press("Stand the bottle in its tray with the tongs");
    await press("Tube: further in", 3);
    expect(lens()).toMatch(/on the 2\.0 mark/);
    await press("Shake the bottle");
    expect(onEvent).toHaveBeenCalledWith("shake");
    await frames((shakeS + settleS) * 1000);
    expect(onEvent).toHaveBeenCalledWith("separated");
    await press("Start");
    expect(onEvent).toHaveBeenCalledWith("started");
    await press("Start a count");
    await frames(10_100);
    expect(scaler()).toBe(403);
    await press("Record 403 for t = 0 s");
    expect(onRecord).toHaveBeenLastCalledWith(0, 1, "403");
  });
});
