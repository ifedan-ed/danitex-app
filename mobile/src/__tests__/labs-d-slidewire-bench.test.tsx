// The slide-wire bench worked on the phone as a learner works it (ported
// from web/src/labs/slideWire.dom.test.tsx): the needle and the rule are
// drawn to be read and never written out, the guide is told what was done,
// and a balance length lands in its own row and column of the table.
import { fireEvent, render, screen } from "@testing-library/react-native";

import type { Practical as PublicPractical } from "@/api/prep";
import { metreBridgeTask, potentiometerTask } from "@/features/labs/bench/fixtures";
import { SlideWireBench } from "@/features/labs/bench/SlideWireBench";

// Each press redraws the board (a hundred rule marks): slow on a busy machine.
jest.setTimeout(60_000);

const blank = (p: PublicPractical) => (p.table?.rows ?? []).map((r) => (r ?? []).map(() => ""));
const press = async (name: string | RegExp, times = 1) => { for (let i = 0; i < times; i += 1) await fireEvent.press(screen.getByRole("button", { name })); };
const seen = () => screen.getByTestId("needle-seen");

async function bench(task: PublicPractical) {
  const onRecord = jest.fn();
  const onEvent = jest.fn();
  await render(<SlideWireBench practical={task} lab={task.lab!.slide_wire!} table={blank(task)} onRecord={onRecord} onEvent={onEvent} />);
  return { onRecord, onEvent };
}

describe("the metre bridge bench", () => {
  it("swings opposite ways at the ends, finds a vague null protected and a sharp one shorted, and records l", async () => {
    const { onRecord, onEvent } = await bench(metreBridgeTask());
    await press("Close the key");
    expect(onEvent).toHaveBeenCalledWith("key_closed");
    await fireEvent.press(screen.getByText("4.0 Ω"));
    expect(onEvent).toHaveBeenCalledWith("box");
    // From the middle (50.0 cm) to 5.0 cm, 5 cm at a time.
    await press("Jockey: further towards 0", 9);
    await press("Tap the jockey");
    expect(seen()).toHaveTextContent("The needle swings to the left.");
    await press("Jockey: further towards 100", 18);
    await press("Tap the jockey");
    expect(seen()).toHaveTextContent("The needle swings to the right.");
    expect(onEvent).toHaveBeenCalledWith("ends");
    // Back to 49.1 cm: protected, the needle looks still.
    await press("Jockey: further towards 0", 9);
    await press("Jockey: a little towards 0", 9);
    await press("Tap the jockey");
    expect(seen()).toHaveTextContent("The needle stays on zero.");
    expect(onEvent).toHaveBeenCalledWith("rough");
    await press("Short it out");
    expect(onEvent).toHaveBeenCalledWith("protect_off");
    await press("Tap the jockey");
    expect(seen()).toHaveTextContent("The needle swings to the left.");
    await press("Jockey: a little towards 100", 9);
    await press("Tap the jockey");
    expect(seen()).toHaveTextContent("The needle stays on zero.");
    expect(onEvent).toHaveBeenCalledWith("balance");
    expect(String(screen.getByTestId("jockey-lens").props.accessibilityLabel ?? "")).toMatch(/on the 50\.0 mark/);
    await fireEvent.changeText(screen.getByLabelText("Balance length l for R = 4.0 Ω"), "50.0");
    await press("Record");
    expect(onRecord).toHaveBeenLastCalledWith(1, 1, "50.0");
  });

  it("scrapes the wire when the jockey is moved held down", async () => {
    const { onEvent } = await bench(metreBridgeTask());
    expect(screen.queryByTestId("scrape")).toBeNull();
    await press("Hold it down");
    await press("Jockey: further towards 0", 2);
    expect(onEvent).toHaveBeenCalledWith("drag");
    expect(screen.getAllByTestId("scrape").length).toBeGreaterThan(0);
  });
});

describe("the potentiometer bench", () => {
  it("has no balance with C the wrong way round, and asks for l₀ with K₂ open", async () => {
    const { onEvent } = await bench(potentiometerTask());
    await press("Close the key");
    await fireEvent.press(screen.getByText("The 100 end"));
    expect(onEvent).toHaveBeenCalledWith("connect");
    await press("Jockey: further towards 0", 9);
    await press("Tap the jockey");
    await press("Jockey: further towards 100", 18);
    await press("Tap the jockey");
    expect(onEvent).toHaveBeenCalledWith("same_way");
    expect(screen.getByText("Write l₀ in answer (a) below.")).toBeTruthy();
    await press("Close K₂: R across C");
    expect(onEvent).toHaveBeenCalledWith("across");
    expect(screen.getByLabelText("Balance length l for R = 2.0 Ω")).toBeTruthy();
  });
});
