// The concave mirror bench worked on the phone as a learner works it
// (ported from web/src/labs/mirror.dom.test.tsx): the head and the search
// pin are moved by presses, the parting is drawn and said as the eye sees
// it, the rule is drawn to be read and never written out, and what is
// recorded lands in its own row and column of the practical's table.
import { fireEvent, render, screen } from "@testing-library/react-native";

import type { Practical as PublicPractical } from "@/api/prep";
import { mirrorTask } from "@/features/labs/bench/fixtures";
import { MirrorBench } from "@/features/labs/bench/MirrorBench";

const blank = (p: PublicPractical) => (p.table?.rows ?? []).map((r) => (r ?? []).map(() => ""));
const said = (id: string) => String(screen.getByTestId(id).props.accessibilityLabel ?? "");
const seen = () => screen.getByTestId("eye-seen");
const press = async (name: string | RegExp, times = 1) => { for (let i = 0; i < times; i += 1) await fireEvent.press(screen.getByRole("button", { name })); };

describe("the concave mirror bench", () => {
  it("parts pin and image from the side, finds the no-parallax range from both ends, and records v", async () => {
    const task = mirrorTask();
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<MirrorBench practical={task} lab={task.lab!.concave_mirror!} table={blank(task)} onRecord={onRecord} onEvent={onEvent} />);
    // On the axis every tip lines up.
    expect(seen()).toHaveTextContent("The tip of I is on the tip of the image.");
    // From the side, I (at 13.0, far behind the image) moves with the head.
    await press("Head: further to the right", 2);
    expect(seen()).toHaveTextContent("The tip of I is to the right of the tip of the image.");
    expect(onEvent).toHaveBeenCalledWith("apart");
    await press("Head: further to the left", 4);
    expect(onEvent).toHaveBeenCalledWith("sway");
    // Too far: the image slides off the edge of the mirror.
    await press("Head: further to the left");
    expect(seen()).toHaveTextContent("The image is out of sight, off the edge of the mirror.");
    expect(onEvent).toHaveBeenCalledWith("lost");
    // The head 2.9 cm to the right, then I 5 cm at a time and a millimetre at a time into the range (64.75 to 65.24).
    await press("Head: further to the right", 5);
    await press("Head: a little to the right", 9);
    await press("I: further away from the mirror", 10);
    await press("I: a little away from the mirror", 17);
    expect(seen()).toHaveTextContent(/a little to the (left|right) of/);
    expect(onEvent).not.toHaveBeenCalledWith("together");
    await press("I: a little away from the mirror");
    expect(seen()).toHaveTextContent("The tip of I is on the tip of the image.");
    expect(onEvent).toHaveBeenCalledWith("together");
    await press("I: a little away from the mirror", 5);
    expect(onEvent).toHaveBeenCalledWith("past");
    await press("I: a little towards the mirror", 3);
    expect(said("pin-lens")).toMatch(/The search pin is on the 65\.0 mark/);
    expect(said("mirror-lens")).toMatch(/index line under the pole is on the 5\.0 mark; the front of the mirror’s rim is between the 5\.4 and 5\.5 marks/);
    await fireEvent.changeText(screen.getByLabelText("Image distance v for u = 20.0 cm"), "60.0");
    await press("Record");
    expect(onRecord).toHaveBeenLastCalledWith(0, 1, "60.0");
    expect(onEvent).toHaveBeenCalledWith("record");
    // Some sixty presses, each redrawing the bench: more than jest's 5 s on a busy machine.
  }, 60_000);

  it("stands O at each object distance the table gives", async () => {
    const task = mirrorTask();
    const onEvent = jest.fn();
    await render(<MirrorBench practical={task} lab={task.lab!.concave_mirror!} table={blank(task)} onRecord={() => undefined} onEvent={onEvent} />);
    await fireEvent.press(screen.getByText("30.0 cm"));
    expect(onEvent).toHaveBeenCalledWith("place");
    // At the centre of curvature O's own tip stays on its image's.
    await press("Head: further to the right", 3);
    expect(seen()).toHaveTextContent(/The tip of O is on the tip of its image\./);
  });
});
