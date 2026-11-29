// The resonance tube worked on the phone as a learner works it (ported
// from web/src/labs/resonance.dom.test.tsx): the fork is struck and dies
// away by the clock, the meter swings with the column's answer, the rule
// is drawn to be read and never written out, and what is recorded lands in
// its own row and column of the practical's table.
import { fireEvent, render, screen } from "@testing-library/react-native";

import type { Practical as PublicPractical } from "@/api/prep";
import { resonanceTask } from "@/features/labs/bench/fixtures";
import { ResonanceBench } from "@/features/labs/bench/ResonanceBench";

const blank = (p: PublicPractical) => (p.table?.rows ?? []).map((r) => (r ?? []).map(() => ""));
const said = (id: string) => String(screen.getByTestId(id).props.accessibilityLabel ?? "");
const press = async (name: string | RegExp, times = 1) => { for (let i = 0; i < times; i += 1) await fireEvent.press(screen.getByRole("button", { name })); };

describe("the resonance tube bench", () => {
  it("strikes the fork, swells at the first resonance and fades past it, tells the guide, and records l", async () => {
    const task = resonanceTask();
    let wall = 0;
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<ResonanceBench practical={task} lab={task.lab!.resonance_tube!} table={blank(task)} onRecord={onRecord} onEvent={onEvent} now={() => wall} />);
    await fireEvent.press(screen.getByText("512 Hz"));
    expect(onEvent).toHaveBeenCalledWith("fork");
    // The tube starts at 45.0 cm; 5 cm at a time down to 15.0, then on to a short column of 13.0.
    await press("Tube: further lower", 6);
    await press("Tube: a little lower", 20);
    expect(onEvent).toHaveBeenCalledWith("short");
    expect(screen.getByTestId("heard")).toHaveTextContent("The fork is silent: strike it.");
    await press("Strike the fork on the pad");
    expect(onEvent).toHaveBeenCalledWith("strike");
    // Up a millimetre at a time to 16.1 cm: the peak (16.08 cm).
    await press("Tube: a little higher", 31);
    expect(onEvent).toHaveBeenCalledWith("loudest");
    expect(screen.getByTestId("heard")).toHaveTextContent("The column resonates loudly.");
    expect(said("top-lens")).toMatch(/The top of the tube is on the 28\.5 mark/);
    expect(said("water-lens")).toMatch(/meniscus is on the 12\.4 mark/);
    // On through it and out of its far side.
    await press("Tube: a little higher", 5);
    expect(onEvent).toHaveBeenCalledWith("past");
    await press("Tube: a little lower", 5);
    await fireEvent.changeText(screen.getByLabelText("Length of the air column l for 512 Hz"), "16.1");
    await press("Record");
    expect(onRecord).toHaveBeenLastCalledWith(5, 1, "16.1");
    expect(onEvent).toHaveBeenCalledWith("record");
    // Left for twelve seconds, the fork has faded.
    wall = 12_000;
    await press("Tube: a little higher");
    expect(onEvent).toHaveBeenCalledWith("faint");
    expect(screen.getByTestId("heard")).toHaveTextContent("The fork has faded: strike it again.");
  }, 60_000);
});
