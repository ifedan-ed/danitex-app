// The photoelectric bench worked on the phone as a learner works it
// (ported from web/src/labs/photoelectric.dom.test.tsx): the lid, the zero
// in the dark, a filter, the reverse p.d. raised until the needle rests on
// zero on the sensitive range; the meters are needles never written out,
// and what is recorded lands in its own row and column of the table.
import { fireEvent, render, screen } from "@testing-library/react-native";

import type { Practical as PublicPractical } from "@/api/prep";
import { photoelectricTask } from "@/features/labs/bench/fixtures";
import { PhotoelectricBench } from "@/features/labs/bench/PhotoelectricBench";

const blank = (p: PublicPractical) => (p.table?.rows ?? []).map((r) => (r ?? []).map(() => ""));
const press = async (name: string | RegExp, times = 1) => { for (let i = 0; i < times; i += 1) await fireEvent.press(screen.getByRole("button", { name })); };
const meter = (name: string) => String(screen.getAllByLabelText(new RegExp(`^${name}:`))[0]?.props.accessibilityLabel ?? "");

describe("the photoelectric bench", () => {
  it("reads zero in the dark, dies away to zero at V_s on the 50 nA range, tells the guide, and records V_s", async () => {
    const task = photoelectricTask();
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<PhotoelectricBench practical={task} lab={task.lab!.photoelectric!} table={blank(task)} onRecord={onRecord} onEvent={onEvent} />);
    await press("Put the lid on");
    expect(onEvent).toHaveBeenCalledWith("lid");
    await press("Cover the window");
    expect(onEvent).toHaveBeenCalledWith("dark");
    await fireEvent.press(screen.getByText("578.0 nm"));
    expect(onEvent).toHaveBeenCalledWith("filter");
    await press("Uncover the window");
    expect(onEvent).toHaveBeenCalledWith("flows");
    // 0.05 V is ten 5 mV steps: at 0.035 V (seven) zero on the 5 µA range, still flowing.
    await press("Reverse p.d.: a little more", 7);
    expect(onEvent).toHaveBeenCalledWith("coarse_zero");
    expect(meter("Microammeter")).toMatch(/at zero/);
    await fireEvent.press(screen.getByText("50 nA"));
    expect(onEvent).toHaveBeenCalledWith("sensitive");
    expect(meter("Microammeter")).not.toMatch(/at zero/);
    await press("Reverse p.d.: a little more", 3);
    expect(onEvent).toHaveBeenCalledWith("cutoff");
    expect(meter("Microammeter")).toMatch(/at zero/);
    expect(meter("Voltmeter")).toMatch(/The needle is on the 0\.05 mark/);
    await fireEvent.changeText(screen.getByLabelText("Stopping potential V_s for 578.0 nm"), "0.05");
    await press("Record");
    expect(onRecord).toHaveBeenLastCalledWith(5, 2, "0.05");
    expect(onEvent).toHaveBeenCalledWith("record");
    // The lid off: the room's light holds the needle up.
    await press("Take the lid off");
    expect(onEvent).toHaveBeenCalledWith("stray");
    expect(meter("Microammeter")).not.toMatch(/at zero/);
  }, 60_000);
});
