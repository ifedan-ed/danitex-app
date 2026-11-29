// The calorimetry bench worked on the phone as a learner works it (ported
// from web/src/labs/calorimetry.dom.test.tsx): the calorimeter set up by
// hand, the block carried, the ice dried and added, the heater switched on
// with the stopwatch; each event told to the guide and each reading
// recorded into its own cell of the practical's table.
import { fireEvent, render, screen } from "@testing-library/react-native";

import type { Practical as PublicPractical } from "@/api/prep";
import { CalorimetryBench } from "@/features/labs/bench/CalorimetryBench";
import { calorimetryTask } from "@/features/labs/bench/fixtures";

const blank = (p: PublicPractical) => (p.table?.rows ?? []).map((r) => (r ?? []).map(() => ""));
const press = async (name: string | RegExp) => fireEvent.press(screen.getByRole("button", { name }));
const thread = () => screen.getByLabelText(/^The thermometer, magnified/).props.accessibilityLabel as string;
// The wall clock the bench reads; a test moves it on, and the next press
// brings the bench up to it, as a frame would.
let wall = 0;
const now = () => wall;

beforeEach(() => { jest.useFakeTimers(); wall = 0; });
afterEach(() => { jest.useRealTimers(); });

describe("the calorimetry bench", () => {
  it("sets up the calorimeter, carries the block across, and records θ₁ and θ₂", async () => {
    const task = calorimetryTask("mixtures");
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<CalorimetryBench practical={task} lab={task.lab!.calorimetry!} table={blank(task)} onRecord={onRecord} onEvent={onEvent} now={now} />);
    await fireEvent.press(screen.getByText("On the balance"));
    expect(onEvent).toHaveBeenCalledWith("balance");
    await press("Pour in 80.0 g of water");
    expect(screen.getByLabelText(/The balance reads 130\.0 g\./)).toBeTruthy();
    await fireEvent.press(screen.getByText("In its jacket"));
    await press("Put the lid on");
    await press("Stir");
    expect(onEvent).toHaveBeenCalledWith("jacket");
    expect(onEvent).toHaveBeenCalledWith("stir");
    expect(thread()).toMatch(/on the 28 mark/);
    await fireEvent.changeText(screen.getByLabelText("θ₁, 80.0 g of water"), "28.0");
    await press("Record");
    expect(onRecord).toHaveBeenCalledWith(0, 1, "28.0");
    await press("Lift the block out");
    wall = 2000;
    await press("Lower it into the calorimeter");
    expect(onEvent).toHaveBeenCalledWith("block_in");
    expect(onEvent).not.toHaveBeenCalledWith("slow");
    await press("Put the lid on");
    wall = 92_000;
    await press("Pause the bench");
    expect(thread()).toMatch(/between the 40 and 41 marks/);
    await fireEvent.changeText(screen.getByLabelText("θ₂, 80.0 g of water"), "40.5");
    await press("Record");
    expect(onRecord).toHaveBeenCalledWith(0, 2, "40.5");
  });

  it("dries a piece of ice, adds one wet, and records the balance into the right row", async () => {
    const task = calorimetryTask("ice");
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<CalorimetryBench practical={task} lab={task.lab!.calorimetry!} table={blank(task)} onRecord={onRecord} onEvent={onEvent} now={now} />);
    await fireEvent.press(screen.getByText("On the balance"));
    await press("Record 62.4 g: the empty calorimeter");
    expect(onRecord).toHaveBeenCalledWith(0, 1, "62.4");
    await press("Pour in the warm water");
    await press("Dry the next piece on the cloth");
    expect(onEvent).toHaveBeenCalledWith("dry");
    await press("Add the next piece");
    expect(onEvent).toHaveBeenCalledWith("ice_in");
    await press("Add the next piece");
    expect(onEvent).toHaveBeenCalledWith("wet_ice");
    await press("Record 174.2 g: the calorimeter, water and melted ice");
    expect(onRecord).toHaveBeenCalledWith(2, 1, "174.2");
  });

  it("switches the heater on with the stopwatch and records θ for the minute", async () => {
    const task = calorimetryTask("electrical");
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<CalorimetryBench practical={task} lab={task.lab!.calorimetry!} table={blank(task)} onRecord={onRecord} onEvent={onEvent} now={now} />);
    await press("Put oil in both holes");
    await press("Wrap the lagging round the block");
    expect(screen.getByTestId("lagging")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("θ at t = 0 min"), "27.0");
    await press("Record");
    expect(onRecord).toHaveBeenCalledWith(0, 1, "27.0");
    await press("Close the switch");
    await press("Start");
    expect(onEvent).toHaveBeenCalledWith("switch_on");
    expect(onEvent).toHaveBeenCalledWith("started");
    wall = 60_000;
    await press("Pause the bench");
    expect(screen.getByRole("timer")).toHaveTextContent(/1:00\.0/);
    expect(thread()).toMatch(/between the 29 and 30 marks/);
    await fireEvent.changeText(screen.getByLabelText("θ at t = 1 min"), "29.0");
    await press("Record");
    expect(onRecord).toHaveBeenCalledWith(1, 1, "29.0");
  });
});
