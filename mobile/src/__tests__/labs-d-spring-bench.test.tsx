// The loaded spring worked on the phone as a learner works it (ported from
// web/src/labs/spring.dom.test.tsx): the time is the learner's own thumb on
// the stopwatch, told to the guide as it goes, and recorded into its own
// row and column of the practical's table.
import { fireEvent, render, screen } from "@testing-library/react-native";

import type { Practical as PublicPractical } from "@/api/prep";
import { springTask } from "@/features/labs/bench/fixtures";
import { period } from "@/features/labs/bench/spring";
import { SpringBench } from "@/features/labs/bench/SpringBench";

const blank = (p: PublicPractical) => (p.table?.rows ?? []).map((r) => (r ?? []).map(() => ""));
const T50 = period(20, 0.05, 0.036);
const press = async (name: string | RegExp, times = 1) => { for (let i = 0; i < times; i += 1) await fireEvent.press(screen.getByRole("button", { name })); };
// The wall clock the bench reads; a test moves it on, and the next press
// brings the bench up to it, as a frame would.
let wall = 0;
const now = () => wall;

beforeEach(() => { jest.useFakeTimers(); wall = 0; });
afterEach(() => { jest.useRealTimers(); });

describe("the loaded spring bench", () => {
  it("sets the pin, pulls and lets go, counts twenty passes of the pin from zero, and records the time", async () => {
    const task = springTask();
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<SpringBench practical={task} lab={task.lab!.spring_oscillation!} table={blank(task)} onRecord={onRecord} onEvent={onEvent} now={now} />);
    await press("Set the pin level with the pointer");
    expect(onEvent).toHaveBeenCalledWith("pin");
    await press("Pull: a little more", 4);
    expect(onEvent).toHaveBeenCalledWith("pull");
    await press("Release the hanger");
    expect(onEvent).toHaveBeenCalledWith("release");
    wall = (0.75 * T50 + 0.05) * 1000;
    await press("Start");
    wall = (20.75 * T50 + 0.05) * 1000;
    await press("Stop");
    expect(onEvent).toHaveBeenCalledWith("timed");
    expect(screen.getByTestId("spring-tally")).toHaveTextContent("Passes of the pin going down since Start: 20 of 20");
    await press("Record 7.00 s for m = 0.050 kg");
    expect(onRecord).toHaveBeenCalledWith(0, 1, "7.00");
    expect(onEvent).toHaveBeenCalledWith("record");
  });

  it("throws the hanger off its hook when pulled deeper than the load hangs, and softens a spring pulled past its limit", async () => {
    const task = springTask();
    const onEvent = jest.fn();
    await render(<SpringBench practical={task} lab={task.lab!.spring_oscillation!} table={blank(task)} onRecord={() => undefined} onEvent={onEvent} now={now} />);
    await press("Pull: a little more", 5);
    await press("Release the hanger");
    wall = T50 * 1000;
    await press("Start");
    expect(onEvent).toHaveBeenCalledWith("off_hook");
    await press("Hang the hanger back on");
    await fireEvent.press(screen.getByText("0.300"));
    expect(onEvent).toHaveBeenCalledWith("load");
    await press("Pull: a little more", 12);
    expect(onEvent).toHaveBeenCalledWith("overstretched");
  });
});
