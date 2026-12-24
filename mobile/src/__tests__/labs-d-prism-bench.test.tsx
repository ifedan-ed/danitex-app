// The prism and the semicircular block worked on the phone as a learner
// works them (ported from web/src/labs/prism.dom.test.tsx): the pins and
// the ray box move as they are moved, the angles are drawn to be read and
// never written out, and what is recorded lands in its own cell.
import { fireEvent, render, screen } from "@testing-library/react-native";

import type { Practical as PublicPractical } from "@/api/prep";
import { blockTask, prismTask } from "@/features/labs/bench/fixtures";
import { PrismBench } from "@/features/labs/bench/PrismBench";
import { tracks, trueSighting } from "@/features/labs/bench/prism";

const blank = (p: PublicPractical) => (p.table?.rows ?? []).map((r) => (r ?? []).map(() => ""));
const said = (id: string) => String(screen.getByTestId(id).props.accessibilityLabel ?? "");
const press = async (name: string | RegExp, times = 1) => { for (let i = 0; i < times; i += 1) await fireEvent.press(screen.getByRole("button", { name })); };

describe("the prism bench", () => {
  it("explains parallel rays on a fresh sheet without showing an imaginary crossing", async () => {
    const task = prismTask();
    await render(<PrismBench practical={task} lab={task.lab!.prism!} table={blank(task)} onRecord={() => undefined} />);
    await press("Lift the prism and draw the rays");
    expect(said("protractor-e")).toMatch(/on the 30 mark/);
    expect(screen.queryByTestId("protractor-x")).toBeNull();
    expect(screen.getByText(/The rays are parallel/)).toBeTruthy();
  });

  it("sights P₃ and P₄ into line, lifts the prism, and records e and D", async () => {
    const task = prismTask();
    const lab = task.lab!.prism!;
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<PrismBench practical={task} lab={lab} table={blank(task)} onRecord={onRecord} onEvent={onEvent} />);
    await fireEvent.press(screen.getByText("70°"));
    expect(onEvent).toHaveBeenCalledWith("angle");
    // Both pins start halfway up the sheet cut for 70°; the true ray is a little above that.
    const half = Math.round(tracks(1.5, lab.triangle!, [70]).steps / 2);
    const s = trueSighting(1.5, lab.triangle!, [70], 70);
    const up = (pin: "P₃" | "P₄", steps: number) => press(`${pin}: ${steps > 0 ? "further" : "a little"} up the page`, Math.abs(steps));
    await up("P₃", Math.floor((s.p3 - half) / 25));
    await press("P₃: a little up the page", (s.p3 - half) % 25);
    expect(onEvent).toHaveBeenCalledWith("p3");
    await up("P₄", Math.floor((s.p4 - half) / 25));
    await press("P₄: a little up the page", (s.p4 - half) % 25);
    expect(screen.getByTestId("sight-seen")).toHaveTextContent("P₃ is in line with the images of P₁ and P₂. P₄ is in line with them.");
    expect(onEvent).toHaveBeenCalledWith("p4");
    await press("Lift the prism and draw the rays");
    expect(onEvent).toHaveBeenCalledWith("lifted");
    expect(said("protractor-x")).toMatch(/The emergent ray produced back is between the 42 and 43 marks/);
    await fireEvent.changeText(screen.getByLabelText("e for i = 70°"), "33.0");
    await fireEvent.changeText(screen.getByLabelText("D for i = 70°"), "43.0");
    await press("Record");
    expect(onRecord).toHaveBeenCalledWith(4, 1, "33.0");
    expect(onRecord).toHaveBeenCalledWith(4, 2, "43.0");
    expect(onEvent).toHaveBeenCalledWith("record");
  }, 60_000);
});

describe("the semicircular block bench", () => {
  it("is aimed at O, turned to the critical angle until the ray grazes and goes, and records C", async () => {
    const task = blockTask();
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<PrismBench practical={task} lab={task.lab!.prism!} table={blank(task)} onRecord={onRecord} onEvent={onEvent} />);
    expect(screen.getByTestId("block-seen")).toHaveTextContent(/^The ray meets the flat face to the right of O\./);
    // From 2.0° off, twenty presses of a tenth of a degree.
    await press("Ray box: turn a little anticlockwise", 20);
    expect(screen.getByTestId("block-seen")).toHaveTextContent(/^The ray meets the flat face at O\./);
    expect(onEvent).toHaveBeenCalledWith("aimed");
    await fireEvent.press(screen.getByText("C"));
    // From 35.0°: a leap of a degree six times to 41.0°, then tenths to 41.8° (grazing) and 41.9° (gone).
    await press("Ray box: further to a larger angle", 6);
    await press("Ray box: a little to a larger angle", 8);
    expect(screen.getByTestId("block-seen")).toHaveTextContent(/grazes along it, very faint\./);
    expect(onEvent).toHaveBeenCalledWith("graze");
    await press("Ray box: a little to a larger angle");
    expect(onEvent).toHaveBeenCalledWith("total");
    await press("Ray box: a little to a smaller angle");
    expect(said("protractor-glass")).toMatch(/The ray in the glass is between the 41 and 42 marks/);
    await fireEvent.changeText(screen.getByLabelText("The critical angle C"), "42.0");
    await press("Record");
    expect(onRecord).toHaveBeenLastCalledWith(3, 0, "42.0");
  }, 60_000);
});
