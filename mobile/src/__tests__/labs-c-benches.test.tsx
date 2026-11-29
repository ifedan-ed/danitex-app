// The electrolysis, microscope, pondweed, amylase and chromatography
// benches worked on the phone as a learner works them (ported from
// web/src/labs/labs4.dom.test.tsx and chromatography.dom.test.tsx): what is
// pressed changes the bench, the readings are never written out but drawn
// to be read, and what is recorded lands in its own row and column of the
// practical's table. The bench's clock is handed in, so time is the test's.
import { fireEvent, render, screen } from "@testing-library/react-native";

import type { Practical as PublicPractical } from "@/api/prep";
import { ChromatographyBench } from "@/features/labs/bench/ChromatographyBench";
import { ElectrolysisBench } from "@/features/labs/bench/ElectrolysisBench";
import { EnzymesBench } from "@/features/labs/bench/EnzymesBench";
import { MicroscopeBench } from "@/features/labs/bench/MicroscopeBench";
import { PhotosynthesisBench } from "@/features/labs/bench/PhotosynthesisBench";

// The website's fixtures (web/src/labs/fixtures.ts).
const bare = { apparatus: [], procedure: [], graph: null as unknown as PublicPractical['graph'], steps: [], asks_precautions: false, auto_marks: 0, hand_marks: 0 };

function electrolysisTask(cell: 'water' | 'copper_sulphate'): PublicPractical {
  const water = cell === 'water';
  const times = water ? ['2', '4', '6', '8', '10'] : ['0', '10', '20', '30', '40', '50'];
  return {
    ...bare, aim: water ? 'To electrolyse acidified water.' : 'To verify Faraday’s first law with copper electrodes.',
    lab: { kind: 'electrolysis', intro: 'This is the bench.',
      electrolysis: water
        ? { cell, time_column: 0, current_a: 0.5, emf: 12, resistance: 12, rheostat_max: 20, ammeter_max: 1, ammeter_division: 0.02,
          hydrogen_column: 1, oxygen_column: 2, molar_volume_dm3: 24, tube_cm3: 50 }
        : { cell, time_column: 0, current_a: 0.5, emf: 4.5, resistance: 5, rheostat_max: 20, ammeter_max: 1, ammeter_division: 0.02,
          cathode_column: 2, anode_column: 3, cathode_g: 14.26, anode_g: 14.83, film_g: 0.05 } },
    table: water
      ? { columns: [{ heading: 'Time', unit: 'min' }, { heading: 'Volume of gas at the cathode', unit: 'cm³' }, { heading: 'Volume of gas at the anode', unit: 'cm³' },
        { heading: 'Cathode volume ÷ anode volume' }], rows: times.map((t) => [t, '', '', '']), marks: 10 }
      : { columns: [{ heading: 'Time', unit: 'min' }, { heading: 'Quantity of electricity, $Q$', unit: 'C' }, { heading: 'Mass of cathode', unit: 'g' },
        { heading: 'Mass of anode', unit: 'g' }, { heading: 'Gain in mass of cathode', unit: 'g' }, { heading: 'Loss in mass of anode', unit: 'g' }],
      rows: times.map((t) => [t, '', '', '', '', '']), marks: 12 },
  };
}

function microscopeTask(): PublicPractical {
  const rows = [['Stage micrometer', '×10', '100', '', ''], ['Stage micrometer', '×40', '100', '', ''], ['Cell A', '×10', '', '–', ''], ['Cell B', '×10', '', '–', ''],
    ['Cell C', '×10', '', '–', ''], ['Cell D', '×10', '', '–', ''], ['Nucleus of cell D', '×40', '', '–', '']];
  return {
    ...bare, aim: 'To measure cells with a calibrated graticule.',
    lab: { kind: 'microscope', intro: 'This is the microscope.',
      microscope: { eyepiece_column: 2, stage_column: 3, length_column: 4, eyepiece: 10, stage_division_um: 10,
        objectives: [{ power: 4, epu_um: 24 }, { power: 10, epu_um: 9.6 }, { power: 40, epu_um: 2.4 }],
        cells: [{ name: 'A', length_um: 220.8, nucleus_um: 18 }, { name: 'B', length_um: 259.2, nucleus_um: 19 }, { name: 'C', length_um: 201.6, nucleus_um: 20 },
          { name: 'D', length_um: 240, nucleus_um: 19.2 }],
        rows: [{ measure: 'micrometer', objective: 10 }, { measure: 'micrometer', objective: 40 }, { measure: 'cell', objective: 10 }, { measure: 'cell', objective: 10, cell: 1 },
          { measure: 'cell', objective: 10, cell: 2 }, { measure: 'cell', objective: 10, cell: 3 }, { measure: 'nucleus', objective: 40, cell: 3 }] } },
    table: { columns: [{ heading: 'What is measured', kind: 'text' }, { heading: 'Objective', kind: 'text' }, { heading: 'Graticule divisions' },
      { heading: 'Micrometer divisions' }, { heading: 'Length', unit: 'µm' }], rows, marks: 12 },
  };
}

function photosynthesisTask(): PublicPractical {
  const d = ['50', '40', '30', '25', '20', '15', '10', '10'];
  return {
    ...bare, aim: 'To investigate the effect of light intensity on photosynthesis.',
    lab: { kind: 'photosynthesis', intro: 'This is the bench.',
      photosynthesis: { distance_column: 0, count_column: 3, slope: 1, max_rate: 40, extra_max_rate: 60, room_light: 5, room_c: 28, warming_c: 6,
        rows: d.map((_, i) => (i === 7 ? { extra_hydrogencarbonate: true } : {})) } },
    table: { columns: [{ heading: 'Distance of the lamp, $d$', unit: 'cm' }, { heading: 'Sodium hydrogencarbonate', kind: 'text' },
      { heading: 'Light intensity' }, { heading: 'Bubbles in one minute' }],
    rows: d.map((x, i) => [x, i === 7 ? 'extra' : 'a little', '', '']), marks: 16 },
  };
}

function enzymesTask(): PublicPractical {
  return {
    ...bare, aim: 'To investigate the effect of temperature on amylase.',
    lab: { kind: 'enzymes', intro: 'This is the bench.',
      enzymes: { temperature_column: 0, time_column: 1, reference_c: 40, reference_minutes: 2.35, activation_kj: 45, denature_c: 45, denature_width_c: 5,
        room_c: 30, interval_seconds: 30, max_minutes: 15 } },
    table: { columns: [{ heading: 'Temperature', unit: '°C' }, { heading: 'Time for the starch to disappear, $t$', unit: 'min' }, { heading: 'Rate, $\\dfrac{1}{t}$', unit: 'min⁻¹' }],
      rows: ['20', '30', '40', '50', '60'].map((t) => [t, '', '']), marks: 10 },
  };
}

// Paper chromatography: the four food dyes and two sweets (internal/qbank/testdata/lab_chromatography.json).
function chromatographyTask(): PublicPractical {
  const rows: [string, number, number][] = [['Tartrazine (E102)', 0, 0], ['Sunset yellow (E110)', 1, 1], ['Allura red (E129)', 2, 2], ['Brilliant blue (E133)', 3, 3],
    ['S, lower spot', 4, 2], ['S, upper spot', 4, 0], ['G, lower spot', 5, 0], ['G, upper spot', 5, 3]];
  return {
    ...bare, aim: 'To identify the dyes in two sweets by paper chromatography.',
    lab: { kind: 'chromatography', intro: 'This is the bench.',
      chromatography: { distance_column: 1, solvent_column: 2, rf_column: 3, paper_cm: 12, base_line_cm: 1.5, wick_cm2_per_min: 5, solvent: '1% sodium chloride solution',
        dyes: [{ name: 'Tartrazine (E102)', colour: 'yellow', rf: 0.7 }, { name: 'Sunset yellow (E110)', colour: 'orange', rf: 0.5 },
          { name: 'Allura red (E129)', colour: 'red', rf: 0.35 }, { name: 'Brilliant blue (E133)', colour: 'blue', rf: 0.82 }],
        lanes: [{ label: 'E102', dyes: [0] }, { label: 'E110', dyes: [1] }, { label: 'E129', dyes: [2] }, { label: 'E133', dyes: [3] },
          { label: 'S', dyes: [2, 0] }, { label: 'G', dyes: [0, 3] }],
        spots: rows.map(([, lane, dye]) => ({ lane, dye })) } },
    table: { columns: [{ heading: 'Spot', kind: 'text' }, { heading: 'Distance moved by the spot, $d$', unit: 'cm' }, { heading: 'Distance moved by the solvent, $d_s$', unit: 'cm' }, { heading: '$R_f$' }],
      rows: rows.map(([name]) => [name, '', '', '']), marks: 8 },
  };
}

const blank = (p: PublicPractical) => (p.table?.rows ?? []).map((r) => (r ?? []).map(() => ""));
const said = (id: string) => String(screen.getByTestId(id).props.accessibilityLabel ?? "");
const press = async (name: string | RegExp, times = 1) => { for (let i = 0; i < times; i += 1) await fireEvent.press(screen.getByRole("button", { name })); };
const choose = async (name: string) => { await fireEvent.press(screen.getByRole("radio", { name })); };
// The wall clock the benches read; a test moves it on, and the next press
// brings the bench up to it, as a frame would.
let wall = 0;
const now = () => wall;
const later = (ms: number) => { wall += ms; };

beforeEach(() => { jest.useFakeTimers(); wall = 0; });
afterEach(() => { jest.useRealTimers(); });

describe("the electrolysis bench", () => {
  it("passes current only with the key closed, collects the gases in the tubes and records what the learner reads", async () => {
    const task = electrolysisTask("water");
    const onRecord = jest.fn();
    await render(<ElectrolysisBench practical={task} lab={task.lab!.electrolysis!} table={blank(task)} onRecord={onRecord} now={now} />);
    expect(screen.getByTestId("cell-seen")).toHaveTextContent("No current is flowing: no bubbles.");
    // The rheostat at step 570 of 1000 (8.6 Ω of 20): 0.50 A.
    await press("Rheostat: further less resistance", 28);
    await press("Rheostat: a little less resistance", 10);
    await press("Close the key");
    await press("Start");
    expect(screen.getByTestId("cell-seen")).toHaveTextContent(/^Bubbles rise from both electrodes/);
    later(120_000);
    await press("Open the key");
    await press("Stop");
    expect(screen.getByRole("timer")).toHaveTextContent(/^2:00\.0/);
    expect(said("cathode-tube")).toMatch(/The bottom of the meniscus is between the 7\.4 and 7\.6 marks/);
    expect(said("anode-tube")).toMatch(/between the 3\.6 and 3\.8 marks/);
    await fireEvent.changeText(screen.getByLabelText("Cathode volume at 2 min"), "7.5");
    await fireEvent.changeText(screen.getByLabelText("Anode volume at 2 min"), "3.7");
    await press("Record");
    expect(onRecord.mock.calls).toEqual([[0, 1, "7.5"], [0, 2, "3.7"]]);
    await press("Lighted splint at the cathode");
    expect(screen.getByTestId("splint-seen")).toHaveTextContent("The gas from the cathode burns with a squeaky pop.");
  });

  it("weighs the copper plates as they are, wet or dry, and records the balance", async () => {
    const task = electrolysisTask("copper_sulphate");
    const onRecord = jest.fn();
    await render(<ElectrolysisBench practical={task} lab={task.lab!.electrolysis!} table={blank(task)} onRecord={onRecord} now={now} />);
    await press("Weigh the cathode");
    await press("Record 14.26 g as the cathode at 0 min");
    expect(onRecord).toHaveBeenLastCalledWith(0, 2, "14.26");
    await press("Put the plates in the cell");
    await press("Rheostat: further less resistance", 40);
    await fireEvent.press(screen.getByRole("tab", { name: "60×" }));
    await press("Close the key");
    expect(screen.getByRole("button", { name: "Take the plates out" })).toBeDisabled();
    later(10_000);
    await press("Open the key");
    await press("Take the plates out");
    await choose("10 min");
    await press("Weigh the cathode");
    // Wet with the solution, it weighs 0.05 g too much.
    expect(screen.getByRole("button", { name: "Record 14.41 g as the cathode at 10 min" })).toBeTruthy();
    await press("Rinse in distilled water");
    await press("Rinse in propanone and dry");
    await press("Record 14.36 g as the cathode at 10 min");
    expect(onRecord).toHaveBeenLastCalledWith(1, 2, "14.36");
    await choose("Carbon rods");
    expect(screen.getByTestId("cell-seen")).toHaveTextContent(/^No current is flowing/);
  });
});

describe("the microscope bench", () => {
  it("stays dark until the lamp is on, focuses on low power, and cracks the slide driven into the ×40", async () => {
    const task = microscopeTask();
    await render(<MicroscopeBench practical={task} lab={task.lab!.microscope!} table={blank(task)} onRecord={() => undefined} />);
    const seen = () => screen.getByTestId("field-seen");
    expect(seen()).toHaveTextContent("The field is dark: the lamp is off.");
    await press("Switch on the lamp");
    expect(seen()).toHaveTextContent(/nothing can be seen in it yet/);
    // focusHeight / coarseStep = 200 steps of the coarse knob.
    await press("Coarse: raise the stage further", 20);
    expect(seen()).toHaveTextContent("The onion cells are in sharp focus.");
    await choose("×40");
    expect(seen()).toHaveTextContent("The onion cells are slightly blurred.");
    // The ×40 is parfocal to 2 µm: the fine adjustment two steps down.
    await press("Fine: lower the stage a little", 2);
    expect(seen()).toHaveTextContent("The onion cells are in sharp focus.");
    await press("Coarse: raise the stage further", 2);
    expect(seen()).toHaveTextContent(/^The slide is cracked across\./);
    await press("Fetch a new slide");
    expect(seen()).not.toHaveTextContent(/cracked/);
  }, 30_000);

  it("records divisions for the row chosen", async () => {
    const task = microscopeTask();
    const onRecord = jest.fn();
    await render(<MicroscopeBench practical={task} lab={task.lab!.microscope!} table={blank(task)} onRecord={onRecord} />);
    await fireEvent.changeText(screen.getByLabelText("Micrometer divisions covered by 100 graticule divisions"), "96");
    await press("Record");
    expect(onRecord).toHaveBeenLastCalledWith(0, 3, "96");
    await choose("Cell A, ×10");
    await fireEvent.changeText(screen.getByLabelText("Graticule divisions along cell A"), "23");
    await press("Record");
    expect(onRecord).toHaveBeenLastCalledWith(2, 2, "23");
  });
});

describe("the pondweed bench", () => {
  it("moves the lamp along the rule, counts by hand on the tally, and records the count", async () => {
    const task = photosynthesisTask();
    const onRecord = jest.fn();
    await render(<PhotosynthesisBench practical={task} lab={task.lab!.photosynthesis!} table={blank(task)} onRecord={onRecord} now={now} />);
    await press("Switch off the room lights");
    await press("Put the heat shield in place");
    await press("Switch on the lamp");
    expect(said("lamp-rule")).toMatch(/The lamp’s mark is on the 60\.0 mark/);
    await press("Lamp: further nearer", 2);
    expect(said("lamp-rule")).toMatch(/on the 50\.0 mark/);
    await press("Count a bubble", 4);
    expect(screen.getByTestId("tally")).toHaveTextContent("0004");
    await press("Record 4 bubbles for 50 cm");
    expect(onRecord).toHaveBeenLastCalledWith(0, 3, "4");
    await press("Add a spatula of sodium hydrogencarbonate");
    expect(screen.getByRole("button", { name: "Extra sodium hydrogencarbonate added" })).toBeDisabled();
  });
});

describe("the amylase bench", () => {
  it("warms the tubes in the bath, mixes, and spots drops that turn the iodine", async () => {
    const task = enzymesTask();
    const onRecord = jest.fn();
    await render(<EnzymesBench practical={task} lab={task.lab!.enzymes!} table={blank(task)} onRecord={onRecord} now={now} />);
    await choose("40 °C");
    await press("Stand both tubes in the bath");
    later(300_000);
    await press("Pour the amylase into the starch");
    expect(said("tube-thermometer")).toMatch(/The top of the thread is on the 40 mark/);
    await press("Start");
    for (let k = 0; k < 5; k += 1) {
      later(30_000);
      await press("Add a drop to the next well");
    }
    expect(screen.getByTestId("tile-seen")).toHaveTextContent(/^Drop 5, at 2:30.0: the iodine is yellowish-brown/);
    await fireEvent.changeText(screen.getByLabelText("Time for the starch to disappear, in minutes"), "2.5");
    await press("Record");
    expect(onRecord).toHaveBeenLastCalledWith(2, 1, "2.5");
  });
});

describe("the chromatography bench", () => {
  it("runs a sheet from the base line to the rule, and records the front in every row", async () => {
    const task = chromatographyTask();
    const onRecord = jest.fn();
    await render(<ChromatographyBench practical={task} lab={task.lab!.chromatography!} table={blank(task)} onRecord={onRecord} now={now} />);
    await press("Draw it in pencil");
    await press("A small spot, dried and spotted again");
    await press("Stand the paper in the tank");
    // At 30× the paper stands 12.5 minutes: the front about 7.9 cm up.
    later(25_000);
    await press("Take the paper out");
    await press("Mark the solvent front in pencil");
    expect(said("rule")).toMatch(/The pencil line of the solvent front is/);
    await fireEvent.changeText(screen.getByLabelText("Distance from the base line, in centimetres"), "8.4");
    await press("Record");
    expect(onRecord).toHaveBeenCalledTimes(8);
    expect(onRecord).toHaveBeenLastCalledWith(7, 2, "8.4");
  });
});

