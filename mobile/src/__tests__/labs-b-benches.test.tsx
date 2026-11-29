// The Hooke's law, moments, refraction, rates and salts benches worked on
// the phone as a learner works them: what is pressed changes the bench,
// a reading typed and recorded lands in its own row and column of the
// practical's table, and the guide hears what happened. The practicals
// are the website's fixtures (web/src/labs/fixtures.ts), cut down.
import { fireEvent, render, screen } from "@testing-library/react-native";

import type { Practical } from "@/api/prep";
import { HookeBench } from "@/features/labs/bench/HookeBench";
import { LabKindArt } from "@/features/labs/bench/LabKindArt";
import { MomentsBench } from "@/features/labs/bench/MomentsBench";
import { RatesBench } from "@/features/labs/bench/RatesBench";
import { RefractionBench } from "@/features/labs/bench/RefractionBench";
import { SaltsBench } from "@/features/labs/bench/SaltsBench";

// The API sends no graph as null; the generated type does not say so, hence the cast.
const bare = { apparatus: [], procedure: [], graph: null as unknown as Practical["graph"], steps: [], asks_precautions: false, auto_marks: 0, hand_marks: 0 };

function hookeTask(): Practical {
  return {
    ...bare, aim: "To verify Hooke’s law.",
    lab: { kind: "hooke", intro: "This is the bench.",
      hooke: { mass_column: 0, reading_column: 2, spring_constant: 26, g: 10, zero_cm: 12.4, limit_n: 3, yield_cm_per_n2: 1.6, step_g: 50 } },
    table: { columns: [{ heading: "Mass", unit: "g" }, { heading: "Load", unit: "N" }, { heading: "Pointer reading", unit: "cm" }],
      rows: ["0", "50", "100", "0"].map((m) => [m, "", ""]), marks: 4 },
  } as Practical;
}

function momentsTask(): Practical {
  return {
    ...bare, aim: "To verify the principle of moments.",
    lab: { kind: "moments", intro: "This is the bench.",
      moments: { pivot_column: 2, rule_g: 120, centre_cm: 50.4, mass_g: 50, unknown_g: 80, rows: [{ load: "none" }, { load: "mass", at_cm: 10 }] } },
    table: { columns: [{ heading: "Load", kind: "text" }, { heading: "A", unit: "cm" }, { heading: "P", unit: "cm" }],
      rows: [["Rule alone", "–", ""], ["50 g", "10.0", ""]], marks: 2 },
  } as Practical;
}

function refractionTask(): Practical {
  return {
    ...bare, aim: "To find the refractive index of glass.",
    lab: { kind: "refraction", intro: "This is the drawing board.",
      refraction: { incidence_column: 0, refraction_column: 1, displacement_column: 2, refractive_index: 1.5, thickness_cm: 6 } },
    table: { columns: [{ heading: "i", unit: "°" }, { heading: "r", unit: "°" }, { heading: "d", unit: "cm" }],
      rows: [["30", "", ""], ["40", "", ""]], marks: 4 },
  } as Practical;
}

function ratesTask(): Practical {
  return {
    ...bare, aim: "Rates.",
    lab: { kind: "rates", intro: "This is the bench.",
      rates: { time_column: 2, reference_seconds: 24, room_c: 30, activation_kj: 52, acid_cm3: 5, runs: [{ thio_cm3: 50, water_cm3: 0, temp_c: 30 }] } },
    table: { columns: [{ heading: "C", unit: "cm³" }, { heading: "Water", unit: "cm³" }, { heading: "t", unit: "s" }], rows: [["50", "0", ""]], marks: 1 },
  } as Practical;
}

function saltsTask(): Practical {
  return {
    ...bare, aim: "To identify the ions in two salts.",
    lab: { kind: "salts", intro: "This is the bench.",
      salts: { observation_column: 1, inference_column: 2, samples: [{ name: "W", cation: "na", anion: "co3" }, { name: "Y", cation: "cu", anion: "no3" }],
        rows: [{ sample: 0, stage: "naoh_drops" }, { sample: 1, stage: "naoh_drops" }] } },
    table: { columns: [{ heading: "Test", kind: "text" }, { heading: "Observation", kind: "text" }, { heading: "Inference", kind: "text" }],
      rows: [["W: naoh_drops", "", ""], ["Y: naoh_drops", "", ""]], marks: 4 },
  } as Practical;
}

const tableOf = (p: Practical) => (p.table?.rows ?? []).map((r) => [...(r ?? [])]);

// The test owns time, as labs-c-benches does. With the real clock, a load on
// the Hooke spring and the rates flask's mixture each started a frame loop
// (useTicker) that re-rendered the whole bench every frame, outside act, for
// the rest of the test: on a busy run one of those two tests, whichever the
// machine was slowest for, passed jest's 5 s. Faked, frames run only when a
// test moves time, and these tests check what is seen without moving it.
let wall = 0;
const now = () => wall;
beforeEach(() => { jest.useFakeTimers(); wall = 0; });
afterEach(() => { jest.useRealTimers(); });

describe("the Hooke's law bench", () => {
  it("loads the hanger, and records the reading typed in the row for that load", async () => {
    const p = hookeTask();
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<HookeBench practical={p} lab={p.lab!.hooke!} table={tableOf(p)} onRecord={onRecord} onEvent={onEvent} now={now} />);
    expect(screen.getByText("On the hanger: 0 g")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("hooke-add"));
    expect(screen.getByText("On the hanger: 50 g")).toBeTruthy();
    expect(onEvent).toHaveBeenCalledWith("load");
    await fireEvent.changeText(screen.getByTestId("hooke-reading"), "14.3");
    await fireEvent.press(screen.getByTestId("hooke-reading-record"));
    expect(onRecord).toHaveBeenCalledWith(1, 2, "14.3");
    expect(onEvent).toHaveBeenCalledWith("record");
  });

  it("refuses a reading that is not a number, and says how to write one", async () => {
    const p = hookeTask();
    const onRecord = jest.fn();
    await render(<HookeBench practical={p} lab={p.lab!.hooke!} table={tableOf(p)} onRecord={onRecord} now={now} />);
    await fireEvent.changeText(screen.getByTestId("hooke-reading"), "about 12");
    await fireEvent.press(screen.getByTestId("hooke-reading-record"));
    expect(onRecord).not.toHaveBeenCalled();
    expect(screen.getByText(/for example 14.3/)).toBeTruthy();
  });
});

describe("the moments bench", () => {
  it("records the balance point for the load chosen", async () => {
    const p = momentsTask();
    const onRecord = jest.fn();
    await render(<MomentsBench practical={p} lab={p.lab!.moments!} table={tableOf(p)} onRecord={onRecord} />);
    await fireEvent.press(screen.getByText("50 g at 10.0 cm"));
    // With a mass hung at 10 cm, the knife edge left under 50 cm tips the rule down on the left.
    expect(screen.getByText("The rule tips down on the left.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("moments-reading"), "38.2");
    await fireEvent.press(screen.getByTestId("moments-reading-record"));
    expect(onRecord).toHaveBeenCalledWith(1, 2, "38.2");
  });
});

describe("the refraction bench", () => {
  it("draws the rays only once the block is lifted, then records r and d in their columns", async () => {
    const p = refractionTask();
    const onRecord = jest.fn();
    const onEvent = jest.fn();
    await render(<RefractionBench practical={p} lab={p.lab!.refraction!} table={tableOf(p)} onRecord={onRecord} onEvent={onEvent} />);
    expect(screen.queryByTestId("refraction-r")).toBeNull();
    await fireEvent.press(screen.getByTestId("refraction-lift"));
    expect(onEvent).toHaveBeenCalledWith("lifted");
    await fireEvent.changeText(screen.getByTestId("refraction-r"), "19.5");
    await fireEvent.changeText(screen.getByTestId("refraction-d"), "1.2");
    await fireEvent.press(screen.getByText("Record"));
    expect(onRecord).toHaveBeenCalledWith(0, 1, "19.5");
    expect(onRecord).toHaveBeenCalledWith(0, 2, "1.2");
  });
});

describe("the rates bench", () => {
  it("says what is seen in the flask as the mixture and the acid go in", async () => {
    const p = ratesTask();
    await render(<RatesBench practical={p} lab={p.lab!.rates!} table={tableOf(p)} onRecord={jest.fn()} now={now} />);
    expect(screen.getByText("The flask is empty.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("rates-measure"));
    expect(screen.getByText("The mixture is clear and colourless. The cross is sharp.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("rates-acid"));
    expect(screen.getByText("The acid is in. The liquid is still clear and the cross is sharp.")).toBeTruthy();
    // Nothing timed yet: nothing to record.
    expect(screen.getByTestId("rates-record").props.accessibilityState.disabled).toBe(true);
  });
});

describe("the salts bench", () => {
  it("shows the precipitate a sample really gives, and records what the learner chose", async () => {
    const p = saltsTask();
    const onRecord = jest.fn();
    await render(<SaltsBench practical={p} lab={p.lab!.salts!} table={tableOf(p)} onRecord={onRecord} />);
    await fireEvent.press(screen.getByTestId("salts-drops"));
    expect(screen.getByText("No precipitate has formed. The solution looks as it did.")).toBeTruthy();
    // A fresh portion of Y: copper(II) gives its blue precipitate.
    await fireEvent.press(screen.getByText("Y"));
    await fireEvent.press(screen.getByTestId("salts-drops"));
    expect(screen.getByText("A blue gelatinous precipitate has formed.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("salts-observed"));
    await fireEvent.press(screen.getByText("Blue precipitate"));
    await fireEvent.press(screen.getByTestId("salts-inferred"));
    await fireEvent.press(screen.getByText("Cu²⁺ present"));
    await fireEvent.press(screen.getByTestId("salts-record"));
    expect(onRecord).toHaveBeenCalledWith(1, 1, "Blue precipitate");
    expect(onRecord).toHaveBeenCalledWith(1, 2, "Cu²⁺ present");
  });
});

describe("the labs' card art", () => {
  it("draws every kind, and a flask for a kind it does not know", async () => {
    for (const kind of ["pendulum", "salts", "graph_paper", "a-new-kind"]) {
      const view = await render(<LabKindArt kind={kind} size={60} />);
      expect(view.toJSON()).toBeTruthy();
      await view.unmount();
    }
  });
});
