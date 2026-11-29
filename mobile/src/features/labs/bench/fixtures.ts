// Copied from web/src/labs/fixtures.ts (each lab as a learner is handed it,
// cut down; the same benches as internal/qbank/testdata/lab_*.json); keep
// the two in step. For the tests of every bench.
import type { Practical as PublicPractical } from '@/api/prep';

// The pendulum lab as a learner is handed it, cut to three lengths.
export function pendulumTask(): PublicPractical {
  return {
    aim: 'To find g with a simple pendulum.',
    apparatus: [{ name: 'Pendulum bob' }, { name: 'Stopwatch' }],
    procedure: ['Time 20 oscillations at each length.'],
    lab: { kind: 'pendulum', intro: 'This is the bench. Time 20 complete oscillations yourself.',
      pendulum: { length_column: 0, length_unit: 'cm', time_column: 1, oscillations: 20, g: 9.79, amplitude_deg: 8 } },
    table: { columns: [{ heading: '$l$', unit: 'cm' }, { heading: '$t$ for 20 oscillations', unit: 's' }, { heading: '$T$', unit: 's' }],
      rows: [['100', '', ''], ['80', '', ''], ['60', '', '']], marks: 3 },
    // The API's type says a graph is always there; a practical without one has none (null), as the website's type allows.
    graph: null as never,
    steps: [{ prompt: 'Find $g$.', kind: 'number', unit: 'm s⁻²', marks: 2 }],
    asks_precautions: false, auto_marks: 5, hand_marks: 0,
  };
}

const bare = { apparatus: [], procedure: [], graph: null as never, steps: [], asks_precautions: false, auto_marks: 0, hand_marks: 0 };

// The other labs as a learner is handed them, cut down: the same benches
// as internal/qbank/testdata/lab_*.json.
export function ohmTask(): PublicPractical {
  return {
    ...bare, aim: 'To verify Ohm’s law.',
    lab: { kind: 'ohm', intro: 'This is the circuit.',
      ohm: { current_column: 0, voltage_column: 1, emf: 4.5, internal_resistance: 1.5, resistance: 4.4, rheostat_max: 20,
        ammeter_max: 1, ammeter_division: 0.02, voltmeter_max: 5, voltmeter_division: 0.1 } },
    table: { columns: [{ heading: '$I$', unit: 'A' }, { heading: '$V$', unit: 'V' }], rows: [['0.20', ''], ['0.40', ''], ['0.60', '']], marks: 3 },
  };
}

export function titrationTask(): PublicPractical {
  return {
    ...bare, aim: 'To find the concentration of B.',
    lab: { kind: 'titration', intro: 'This is the bench.',
      titration: { final_row: 0, initial_row: 1, volume_row: 2, rough_column: 1, acid_name: 'A (hydrochloric acid)', base_name: 'B (sodium hydroxide solution)',
        acid_molarity: 0.1, base_molarity: 0.093, acid_per_base: 1, pipette_cm3: 25, indicator: 'methyl_orange' } },
    table: { columns: [{ heading: 'Burette reading', kind: 'text' }, { heading: 'Rough', unit: 'cm³' }, { heading: '1st', unit: 'cm³' }, { heading: '2nd', unit: 'cm³' }],
      rows: [['Final reading', '', '', ''], ['Initial reading', '', '', ''], ['Volume of acid used', '', '', '']], marks: 2 },
  };
}

export function foodTask(): PublicPractical {
  const names = { iodine: 'iodine test', benedict: 'Benedict’s test', biuret: 'biuret test', sudan: 'Sudan III test' } as const;
  const samples = [
    { name: 'A', look: 'cloudy' as const, contains: ['starch'] }, { name: 'B', look: 'clear' as const, contains: ['reducing_sugar'] },
    { name: 'C', look: 'clear' as const, contains: ['protein'] }, { name: 'D', look: 'oil' as const, contains: ['fat'] }];
  const rows = samples.flatMap((_, sample) => (['iodine', 'benedict', 'biuret', 'sudan'] as const).map((test) => ({ sample, test })));
  return {
    ...bare, aim: 'To identify food substances.',
    lab: { kind: 'food_tests', intro: 'This is the bench.', food_tests: { observation_column: 1, inference_column: 2, samples, rows } },
    table: { columns: [{ heading: 'Test', kind: 'text' }, { heading: 'Observation', kind: 'text' }, { heading: 'Inference', kind: 'text' }],
      rows: rows.map((r) => [`${samples[r.sample]?.name}: ${names[r.test]}`, '', '']), marks: 16 },
  };
}

export function osmosisTask(): PublicPractical {
  return {
    ...bare, aim: 'To investigate osmosis in potato.',
    lab: { kind: 'osmosis', intro: 'This is the bench.',
      osmosis: { concentration_column: 0, initial_column: 1, final_column: 2, solute: 'sucrose', minutes: 30, surface_g: 0.12,
        strips: [{ initial_g: 5.42, final_g: 6.01 }, { initial_g: 5.48, final_g: 5.21 }, { initial_g: 5.44, final_g: 4.49 }] } },
    table: { columns: [{ heading: 'Concentration', unit: 'mol dm⁻³' }, { heading: 'Mass before', unit: 'g' }, { heading: 'Mass after', unit: 'g' }],
      rows: [['0.0', '', ''], ['0.4', '', ''], ['0.8', '', '']], marks: 3 },
  };
}

export function quadraticTask(): PublicPractical {
  return {
    ...bare, aim: 'To draw the graph of a quadratic.',
    lab: { kind: 'graph_paper', intro: 'This is your graph paper.', graph_paper: { small_x: 0.1, small_y: 0.2 } },
    table: { columns: [{ heading: '$x$' }, { heading: '$y$' }], rows: [['-3', '11'], ['-2', ''], ['-1', '']], marks: 2 },
    graph: { prompt: 'Plot the points from your table.', x: { label: 'x', min: -3, max: 5 }, y: { label: 'y', min: -6, max: 12 },
      points_expected: 9, marks: 5, choose_axes: false, quantities: null },
  };
}

// The next five benches, as internal/qbank/testdata/lab_<name>.json has them.
export function hookeTask(): PublicPractical {
  const masses = ['0', '50', '100', '150', '200', '250', '300', '350', '400', '0'];
  return {
    ...bare, aim: 'To verify Hooke’s law.',
    lab: { kind: 'hooke', intro: 'This is the bench.',
      hooke: { mass_column: 0, reading_column: 2, spring_constant: 26, g: 10, zero_cm: 12.4, limit_n: 3, yield_cm_per_n2: 1.6, step_g: 50 } },
    table: { columns: [{ heading: 'Mass, $m$', unit: 'g' }, { heading: 'Load, $F$', unit: 'N' }, { heading: 'Pointer reading', unit: 'cm' }, { heading: 'Extension, $e$', unit: 'cm' }],
      rows: masses.map((m) => [m, '', '', '']), marks: 10 },
  };
}

export function refractionTask(): PublicPractical {
  return {
    ...bare, aim: 'To find the refractive index of glass.',
    lab: { kind: 'refraction', intro: 'This is the drawing board.',
      refraction: { incidence_column: 0, refraction_column: 1, displacement_column: 4, refractive_index: 1.5, thickness_cm: 6 } },
    table: { columns: [{ heading: '$i$', unit: '°' }, { heading: '$r$', unit: '°' }, { heading: '$\\sin i$' }, { heading: '$\\sin r$' }, { heading: '$d$', unit: 'cm' }],
      rows: ['30', '40', '50', '60', '70'].map((i) => [i, '', '', '', '']), marks: 10 },
  };
}

export function momentsTask(): PublicPractical {
  return {
    ...bare, aim: 'To verify the principle of moments.',
    lab: { kind: 'moments', intro: 'This is the bench.',
      moments: { pivot_column: 2, rule_g: 120, centre_cm: 50.4, mass_g: 50, unknown_g: 80,
        rows: [{ load: 'none' }, { load: 'mass', at_cm: 5 }, { load: 'mass', at_cm: 10 }, { load: 'mass', at_cm: 15 }, { load: 'mass', at_cm: 20 },
          { load: 'mass', at_cm: 25 }, { load: 'unknown', at_cm: 10 }] } },
    table: { columns: [{ heading: 'Load', kind: 'text' }, { heading: 'Position of load, $A$', unit: 'cm' }, { heading: 'Balance point, $P$', unit: 'cm' },
      { heading: '$x = AP$', unit: 'cm' }, { heading: '$y = PG$', unit: 'cm' }],
    rows: [['Rule alone', '–', '', '–', '–'], ['50 g', '5.0', '', '', ''], ['50 g', '10.0', '', '', ''], ['50 g', '15.0', '', '', ''], ['50 g', '20.0', '', '', ''],
      ['50 g', '25.0', '', '', ''], ['X', '10.0', '', '', '']], marks: 10 },
  };
}

export function ratesTask(by: 'concentration' | 'temperature'): PublicPractical {
  const conc = by === 'concentration';
  const runs = conc
    ? [[50, 0], [40, 10], [30, 20], [25, 25], [20, 30]].map(([thio, water]) => ({ thio_cm3: thio as number, water_cm3: water as number, temp_c: 30 }))
    : [30, 35, 40, 45, 50].map((t) => ({ thio_cm3: 20, water_cm3: 30, temp_c: t }));
  return {
    ...bare, aim: 'To find how the rate of a reaction depends on ' + by + '.',
    lab: { kind: 'rates', intro: 'This is the bench.',
      rates: { time_column: conc ? 2 : 1, reference_seconds: 24, room_c: 30, activation_kj: 52, acid_cm3: 5, runs } },
    table: conc
      ? { columns: [{ heading: 'Volume of C', unit: 'cm³' }, { heading: 'Volume of water', unit: 'cm³' }, { heading: 'Time, $t$', unit: 's' }, { heading: '$\\dfrac{1}{t}$', unit: 's⁻¹' }],
        rows: runs.map((r) => [String(r.thio_cm3), String(r.water_cm3), '', '']), marks: 10 }
      : { columns: [{ heading: 'Temperature', unit: '°C' }, { heading: 'Time, $t$', unit: 's' }, { heading: '$\\dfrac{1}{t}$', unit: 's⁻¹' }],
        rows: runs.map((r) => [String(r.temp_c), '', '']), marks: 10 },
  };
}

export function saltsTask(): PublicPractical {
  const samples = [{ name: 'W', cation: 'na', anion: 'co3' }, { name: 'X', cation: 'zn', anion: 'so4' }, { name: 'Y', cation: 'cu', anion: 'no3' },
    { name: 'Z', cation: 'nh4', anion: 'cl' }] as const;
  const rows = [
    [0, 'flame'], [0, 'naoh_drops'], [0, 'hcl'], [0, 'bacl2'], [0, 'bacl2_hcl'],
    [1, 'naoh_drops'], [1, 'naoh_excess'], [1, 'nh3_drops'], [1, 'nh3_excess'], [1, 'bacl2'], [1, 'bacl2_hcl'],
    [2, 'naoh_drops'], [2, 'naoh_excess'], [2, 'nh3_drops'], [2, 'nh3_excess'], [2, 'brown_ring'],
    [3, 'naoh_drops'], [3, 'naoh_warm'], [3, 'agno3'], [3, 'agno3_nh3'],
  ] as const;
  return {
    ...bare, aim: 'To identify the ions in four salts.',
    lab: { kind: 'salts', intro: 'This is the bench.',
      salts: { observation_column: 1, inference_column: 2, samples: samples.map((s) => ({ ...s })), rows: rows.map(([sample, stage]) => ({ sample, stage })) } },
    table: { columns: [{ heading: 'Test', kind: 'text' }, { heading: 'Observation', kind: 'text' }, { heading: 'Inference', kind: 'text' }],
      rows: rows.map(([s, stage]) => [`${samples[s].name}: ${stage}`, '', '']), marks: 20 },
  };
}

// The four after them, as internal/qbank/testdata/lab_<name>.json has them.
export function electrolysisTask(cell: 'water' | 'copper_sulphate'): PublicPractical {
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

export function microscopeTask(): PublicPractical {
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

export function photosynthesisTask(): PublicPractical {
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

export function enzymesTask(): PublicPractical {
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
export function chromatographyTask(): PublicPractical {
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

// The physics benches (internal/qbank/testdata/gen_physlabs.py).

// The converging lens: f = 15.0 cm, 4.0 cm across, the cross-wire at the 10 cm mark of a metre bench.
export function lensTask(): PublicPractical {
  return {
    ...bare, aim: 'To determine the focal length of a converging lens by plotting 1/v against 1/u.',
    lab: { kind: 'lens', intro: 'This is the bench.',
      lens: { u_column: 0, v_column: 1, focal_cm: 15, aperture_cm: 4, object_cm: 10, bench_cm: 100 } },
    table: { columns: [{ heading: 'Object distance $u$', unit: 'cm' }, { heading: 'Image distance $v$', unit: 'cm' }, { heading: '$1/u$', unit: 'cm⁻¹' }, { heading: '$1/v$', unit: 'cm⁻¹' }],
      rows: ['20.0', '25.0', '30.0', '40.0', '50.0'].map((u) => [u, '', '', '']), marks: 10 },
  };
}

// The loaded spring: k = 20.0 N m⁻¹, a 36 g spring, a 50 g hanger and 50 g masses, 20 oscillations.
export function springTask(): PublicPractical {
  return {
    ...bare, aim: 'To find the spring constant and the effective mass of a spring from the period of a load on it.',
    lab: { kind: 'spring_oscillation', intro: 'This is the bench.',
      spring_oscillation: { mass_column: 0, mass_unit: 'kg', time_column: 1, oscillations: 20, spring_constant: 20, spring_mass_g: 36, g: 9.8, zero_cm: 8,
        limit_n: 4, soften_per_n: 0.25, hanger_g: 50, step_g: 50 } },
    table: { columns: [{ heading: 'Mass $m$', unit: 'kg' }, { heading: 'Time for 20 oscillations $t$', unit: 's' }, { heading: 'Period $T$', unit: 's' }, { heading: '$T^2$', unit: 's²' }],
      rows: ['0.050', '0.100', '0.150', '0.200', '0.250', '0.300'].map((m) => [m, '', '', '']), marks: 6 },
  };
}
// The slide wire (gen_physlabs.py's settings): a 4.0 Ω metre of wire, a 2.0 V
// accumulator with 0.1 Ω, a 50 Ω galvanometer of 20 µA a division (30 each
// side) and a 5000 Ω protective resistor; as a metre bridge with X = 4.0 Ω,
// or as a potentiometer with a 1.5 V cell of 1.2 Ω.
const slideWire = { r_column: 0, l_column: 1, wire_ohms: 4, driver_emf: 2, driver_ohms: 0.1, galvanometer_ohms: 50,
  microamps_per_division: 20, divisions: 30, protective_ohms: 5000 };
export function metreBridgeTask(): PublicPractical {
  return {
    ...bare, aim: 'To measure an unknown resistance with a metre bridge.',
    lab: { kind: 'slide_wire', intro: 'This is the metre bridge.', slide_wire: { ...slideWire, mode: 'metre_bridge', unknown_ohms: 4 } },
    table: { columns: [{ heading: 'R', unit: 'Ω' }, { heading: 'Balance length l', unit: 'cm' }, { heading: '100 − l', unit: 'cm' }],
      rows: ['2.0', '4.0', '6.0', '8.0', '10.0', '12.0'].map((r) => [r, '', '']), marks: 5 },
  };
}
export function potentiometerTask(): PublicPractical {
  return {
    ...bare, aim: 'To measure the internal resistance of a cell with a potentiometer.',
    lab: { kind: 'slide_wire', intro: 'This is the potentiometer.', slide_wire: { ...slideWire, mode: 'potentiometer', open_step: 0, cell_emf: 1.5, cell_ohms: 1.2 } },
    table: { columns: [{ heading: 'R', unit: 'Ω' }, { heading: 'Balance length l', unit: 'cm' }, { heading: '1/R', unit: 'Ω⁻¹' }],
      rows: ['2.0', '3.0', '4.0', '5.0', '6.0', '8.0', '10.0'].map((r) => [r, '', '']), marks: 6 },
  };
}

// The concave mirror: f = 15.0 cm, 10.0 cm across, its pole on the 5.0 mark, the eye at the 100 cm end.
export function mirrorTask(): PublicPractical {
  return {
    ...bare, aim: 'To determine the focal length of a concave mirror by the method of no parallax.',
    lab: { kind: 'concave_mirror', intro: 'This is the bench.',
      concave_mirror: { u_column: 0, v_column: 1, focal_cm: 15, aperture_cm: 10, pole_cm: 5, eye_cm: 100, bench_cm: 100 } },
    table: { columns: [{ heading: 'Object distance $u$', unit: 'cm' }, { heading: 'Image distance $v$', unit: 'cm' }, { heading: '$1/u$', unit: 'cm⁻¹' }, { heading: '$1/v$', unit: 'cm⁻¹' }],
      rows: ['20.0', '25.0', '30.0', '35.0', '40.0', '50.0'].map((u) => [u, '', '', '']), marks: 6 },
  };
}
export { calorimetryTask } from './calorimetry.fixtures';
export { blockTask, prismTask } from './prism.fixtures';
export { resonanceTask } from './resonance.fixtures';
export { magnetCoilTask, transformerTask } from './induction.fixtures';
export { photoelectricTask } from './photoelectric.fixtures';
export { absorptionTask, halfLifeTask } from './gm.fixtures';
