// The physics benches worked on the phone as a learner works them (ported
// from web/src/labs/lens.dom.test.tsx): what is pressed changes the
// bench, the readings are drawn to be read and never written out, and what
// is recorded lands in its own row and column of the practical's table.
import { fireEvent, render, screen } from "@testing-library/react-native";

import type { Practical as PublicPractical } from "@/api/prep";
import { lensTask } from "@/features/labs/bench/fixtures";
import { LensBench } from "@/features/labs/bench/LensBench";

const blank = (p: PublicPractical) => (p.table?.rows ?? []).map((r) => (r ?? []).map(() => ""));
const said = (id: string) => String(screen.getByTestId(id).props.accessibilityLabel ?? "");
const press = async (name: string | RegExp, times = 1) => { for (let i = 0; i < times; i += 1) await fireEvent.press(screen.getByRole("button", { name })); };

describe("the converging lens bench", () => {
  it("blurs the image until the screen is in the sharp range, tells the guide both ends were found, and records v", async () => {
    const task = lensTask();
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<LensBench practical={task} lab={task.lab!.lens!} table={blank(task)} onRecord={onRecord} onEvent={onEvent} />);
    // The lens at u = 20.0 cm stands on the 30.0 mark; the screen starts at 35.0.
    expect(said("lens-lens")).toMatch(/The lens’s centre line is on the 30\.0 mark/);
    expect(screen.getByTestId("screen-seen")).toHaveTextContent("The image is blurred.");
    // 5 cm at a time to 85.0, then a millimetre at a time into the sharp range (59.25 to 60.75 cm beyond the lens).
    await press("Screen: further away from the lens", 10);
    expect(said("screen-lens")).toMatch(/The screen is on the 85\.0 mark/);
    await press("Screen: a little away from the lens", 42);
    expect(onEvent).not.toHaveBeenCalledWith("sharp");
    await press("Screen: a little away from the lens");
    expect(screen.getByTestId("screen-seen")).toHaveTextContent("The image of the cross-wire is sharp.");
    expect(onEvent).toHaveBeenCalledWith("sharp");
    // On through the range and out of its far side.
    await press("Screen: a little away from the lens", 15);
    expect(onEvent).toHaveBeenCalledWith("past");
    expect(screen.getByTestId("screen-seen")).toHaveTextContent("The image is a little blurred.");
    // Back to the middle, 60.0 cm from the lens.
    await press("Screen: a little towards the lens", 8);
    expect(said("screen-lens")).toMatch(/The screen is on the 90\.0 mark/);
    await fireEvent.changeText(screen.getByLabelText("Image distance v for u = 20.0 cm"), "60.0");
    await press("Record");
    expect(onRecord).toHaveBeenLastCalledWith(0, 1, "60.0");
    expect(onEvent).toHaveBeenCalledWith("record");
    // Some ninety presses, each redrawing the bench: more than jest's 5 s on a busy machine.
  }, 60_000);

  it("moves the lens to each object distance the table gives", async () => {
    const task = lensTask();
    const onEvent = jest.fn();
    await render(<LensBench practical={task} lab={task.lab!.lens!} table={blank(task)} onRecord={() => undefined} onEvent={onEvent} />);
    await fireEvent.press(screen.getByText("50.0 cm"));
    expect(onEvent).toHaveBeenCalledWith("place");
    expect(said("lens-lens")).toMatch(/on the 60\.0 mark/);
  });
});
