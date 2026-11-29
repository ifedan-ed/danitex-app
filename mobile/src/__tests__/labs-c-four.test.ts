// Ported from web/src/labs/labs4.test.ts (vitest to jest); the fixtures are
// web/src/labs/fixtures.ts's, inlined. The same numbers as
// internal/qbank/practical_labs4_test.go: the phone's benches and the server agree.
import type { Practical as PublicPractical } from '@/api/prep';
import * as el from '@/features/labs/bench/electrolysis';
import * as en from '@/features/labs/bench/enzymes';
import * as mi from '@/features/labs/bench/microscope';
import * as ph from '@/features/labs/bench/photosynthesis';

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

// The same numbers as internal/qbank/practical_labs4_test.go: the bench in
// the browser and the server's rules must agree.

// Run a bench's clock forward in even steps of the wall clock.
function run<B extends { wall: number }>(b: B, seconds: number, step: (b: B, wall: number) => B, frame = 16): B {
  let out = b;
  const end = b.wall + seconds * 1000;
  for (let w = b.wall + frame; w <= end; w += frame) out = step(out, w);
  return step(out, end);
}

describe('electrolysis', () => {
  const water = electrolysisTask('water').lab!.electrolysis!;
  const copper = electrolysisTask('copper_sulphate').lab!.electrolysis!;
  it('sets free what the server says the charge sets free', () => {
    expect(el.hydrogenCm3(0.5, 120, 24)).toBeCloseTo(7.461139896373057, 9);
    expect(el.hydrogenCm3(0.5, 600, 24)).toBeCloseTo(37.30569948186528, 9);
    expect(el.copperDeposited(0.5, 600)).toBeCloseTo(0.09870466321243523, 12);
    expect(el.copperDeposited(0.5, 3000)).toBeCloseTo(0.49352331606217614, 12);
    expect(el.current(water, 0)).toBeCloseTo(0.8583333333333333, 12);
    expect(el.current(water, 8.6)).toBeCloseTo(0.5, 12);
    expect(el.current(copper, 4)).toBeCloseTo(0.5, 12);
    // The rheostat starts with all its resistance in.
    expect(el.rheostatAt(water, 0)).toBe(20);
  });

  it('collects twice the volume at the cathode, while the key is closed and no longer', () => {
    // The rheostat at 8.6 Ω: 0.50 A.
    let b: el.Bench = { ...el.newBench(water, 0), step: Math.round((1 - 8.6 / 20) * el.sliderSteps) };
    expect(el.flowing(water, b)).toBe(0);
    b = el.startWatch(el.setKey(b, true));
    expect(el.flowing(water, b)).toBeCloseTo(0.5, 9);
    b = run(b, 120, (x, w) => el.advance(water, x, w), 100);
    b = el.stopWatch(el.setKey(b, false));
    expect(el.stopwatch(b)).toBeCloseTo(120, 6);
    expect(el.tubes(water, b).cathode).toBeCloseTo(7.4611, 3);
    expect(el.tubes(water, b).anode).toBeCloseTo(3.7306, 3);
    // Opened, nothing more collects.
    b = run(b, 60, (x, w) => el.advance(water, x, w));
    expect(el.tubes(water, b).cathode).toBeCloseTo(7.4611, 3);
    expect(el.splint(water, b, 'cathode', 'lighted').splint).toBe('The gas from the cathode burns with a squeaky pop.');
    expect(el.splint(water, b, 'anode', 'glowing').splint).toBe('The glowing splint relights in the gas from the anode.');
    expect(el.tubes(water, el.splint(water, b, 'anode', 'glowing')).anode).toBe(0);
    expect(el.tubes(water, el.letOut(b)).cathode).toBe(0);
  });

  it('weighs a plate with what clings to it, and moves the copper across with the charge', () => {
    let b = el.newBench(copper, 0);
    expect(b.plates).toBe('out');
    expect(el.balanceReads(copper, el.weigh(b, 'cathode'))).toBe(14.26);
    expect(el.balanceReads(copper, el.weigh(b, 'anode'))).toBe(14.83);
    b = el.putIn(b);
    b = { ...b, step: Math.round((1 - 4 / 20) * el.sliderSteps), speed: 60 };
    b = el.setKey(b, true);
    // The plates cannot come out with the key closed.
    expect(el.takeOut(b)).toBe(b);
    b = run(b, 10, (x, w) => el.advance(copper, x, w), 50);
    b = el.takeOut(el.setKey(b, false));
    expect(b.wet).toBe('solution');
    expect(el.balanceReads(copper, el.weigh(b, 'cathode'))).toBe(14.41);
    expect(el.balanceReads(copper, el.weigh(el.rinse(b), 'cathode'))).toBe(14.41);
    expect(el.balanceReads(copper, el.weigh(el.dry(el.rinse(b)), 'cathode'))).toBe(14.36);
    expect(el.balanceReads(copper, el.weigh(el.dry(el.rinse(b)), 'anode'))).toBe(14.73);
    // Dried without rinsing: a crust of the salt.
    expect(el.balanceReads(copper, el.weigh(el.dry(b), 'cathode'))).toBe(14.37);
  });

  it('fades the blue only with carbon rods, which go in where the plates were', () => {
    let b = el.putIn(el.newBench(copper, 0));
    expect(el.canSwap(b, 'carbon')).toBe(false);
    b = el.takeOut(b);
    b = el.fitElectrodes(b, 'carbon');
    expect(b.electrodes).toBe('carbon');
    b = el.setKey({ ...b, step: el.sliderSteps, speed: 60 }, true);
    b = run(b, 60, (x, w) => el.advance(copper, x, w), 50);
    expect(b.copperQ).toBe(0);
    expect(el.blueness(b)).toBeLessThan(0.6);
    expect(el.seen(copper, b)).toMatch(/Bubbles of gas rise from the carbon anode/);
  });
});

describe('the light microscope', () => {
  const lab = microscopeTask().lab!.microscope!;
  it('lays the marked cells out at the lab’s lengths, and lines up as calibration says', () => {
    const cells = mi.onion(lab).filter((c) => c.name);
    expect(cells.map((c) => c.name)).toEqual(['A', 'B', 'C', 'D']);
    cells.forEach((c, i) => expect(c.to - c.from).toBeCloseTo([220.8, 259.2, 201.6, 240][i]!, 9));
    const at10: mi.Scope = { ...mi.newScope(), power: 10 };
    const a = cells[0]!;
    const lined = { ...at10, x: mi.lineUp(lab, at10, a.from, 0) };
    expect(mi.seenAt(lab, lined, a.from)).toBeCloseTo(mi.graticuleAt(0), 9);
    expect(mi.seenAt(lab, lined, a.to) - mi.graticuleAt(0)).toBeCloseTo(23, 9);
    // The micrometer's 96th line under the graticule's 100 at ×10, its 24th at ×40.
    const m10 = { ...at10, slide: 'micrometer' as const, x: mi.lineUp(lab, at10, 0, 0) };
    expect(mi.seenAt(lab, m10, 960)).toBeCloseTo(mi.graticuleAt(100), 9);
    const at40: mi.Scope = { ...mi.newScope(), power: 40, slide: 'micrometer' };
    expect(mi.seenAt(lab, { ...at40, x: mi.lineUp(lab, at40, 0, 0) }, 240)).toBeCloseTo(mi.graticuleAt(100), 9);
  });

  it('focuses where each objective focuses, parfocal to a few micrometres', () => {
    let s: mi.Scope = { ...mi.newScope(), lamp: true };
    expect(mi.look(s).state).toBe('nothing');
    s = mi.turnCoarse(s, mi.focusHeight / mi.coarseStep);
    expect(mi.look(s).state).toBe('sharp');
    s = mi.turnNosepiece(s, 10);
    expect(mi.defocus(s)).toBe(-3);
    expect(mi.look(s).state).toBe('sharp');
    s = mi.turnNosepiece(s, 40);
    expect(mi.look(s).state).toBe('blurred');
    s = mi.turnFine(s, -2);
    expect(mi.look(s).state).toBe('sharp');
    expect(mi.fieldWords(s)).toBe('The onion cells are in sharp focus.');
  });

  it('cracks the slide when the coarse adjustment drives the high-power objective into it', () => {
    let s: mi.Scope = { ...mi.newScope(), lamp: true, power: 40, coarse: mi.focusHeight / mi.coarseStep };
    expect(mi.gap(s)).toBe(530);
    s = mi.turnCoarse(s, s.coarse + 11);
    expect(s.cracked).toBe(true);
    expect(mi.gap(s)).toBeGreaterThanOrEqual(0);
    expect(mi.fieldWords(s)).toMatch(/^The slide is cracked across\./);
    expect(mi.changeSlide(s, 'onion').cracked).toBe(false);
    // With the low-power objective there is room: the same height is 16.45 mm clear.
    expect(mi.turnCoarse({ ...s, power: 4, cracked: false }, mi.focusHeight / mi.coarseStep + 11).cracked).toBe(false);
  });
});

describe('photosynthesis in pondweed', () => {
  const lab = photosynthesisTask().lab!.photosynthesis!;
  it('gives the server’s steady rates', () => {
    expect(ph.lightAt(20)).toBe(25);
    expect(ph.rate(ph.lightAt(50), 1, 40, 0)).toBeCloseTo(3.97803, 4);
    expect(ph.rate(ph.lightAt(20), 1, 40, 0)).toBeCloseTo(23.36025, 4);
    expect(ph.rate(ph.lightAt(10), 1, 40, 0)).toBeCloseTo(38.77237, 4);
    expect(ph.rate(ph.lightAt(10), 1, 60, 0)).toBeCloseTo(56.36051, 4);
    expect(ph.rate(ph.lightAt(10), 1, 40, 6)).toBeCloseTo(56.87763, 4);
    expect(ph.rate(ph.lightAt(50) + 5, 1, 40, 0)).toBeCloseTo(8.87352, 4);
  });

  it('settles at a new rate in about three minutes, and gives that many bubbles a minute', () => {
    let b: ph.Bench = { ...ph.newBench(lab, 0), roomLights: false, shield: true, lamp: true, cm: 20 };
    b = run(b, 180, (x, w) => ph.advance(lab, x, w), 50);
    expect(b.rate).toBeCloseTo(23.36, 0);
    const before = b.released;
    b = run(b, 60, (x, w) => ph.advance(lab, x, w), 50);
    expect(Math.abs(b.released - before - 23.36)).toBeLessThan(1);
  });

  it('comes out the same however the frames fall', () => {
    const start: ph.Bench = { ...ph.newBench(lab, 0), roomLights: false, shield: true, lamp: true, cm: 15 };
    const a = run(start, 90, (x, w) => ph.advance(lab, x, w), 16);
    const b = run(start, 90, (x, w) => ph.advance(lab, x, w), 97);
    expect(a.released).toBe(b.released);
    expect(a.rate).toBeCloseTo(b.rate, 9);
  });

  it('counts too high with the room lights on, and with no heat shield the lamp warms the water', () => {
    const lit = run({ ...ph.newBench(lab, 0), shield: true, lamp: true, cm: 50 }, 240, (x, w) => ph.advance(lab, x, w), 50);
    expect(lit.rate).toBeCloseTo(8.87, 1);
    const hot = run({ ...ph.newBench(lab, 0), roomLights: false, lamp: true, cm: 10 }, 240, (x, w) => ph.advance(lab, x, w), 50);
    expect(hot.temp).toBeGreaterThan(lab.room_c + 4);
    expect(hot.rate).toBeGreaterThan(45);
  });
});

describe('amylase and temperature', () => {
  const lab = enzymesTask().lab!.enzymes!;
  it('takes the server’s time at each temperature, and a drop every half minute catches it at the next one', () => {
    const want = [[20, 5.62419, 6], [30, 3.1896, 3.5], [40, 2.35, 2.5], [50, 3.74173, 4], [60, 12.83424, 13]] as const;
    for (const [t, minutes, spot] of want) {
      expect(en.starchMinutes(lab, t)).toBeCloseTo(minutes, 4);
      expect(en.spotted(en.starchMinutes(lab, t), 30)).toBe(spot);
    }
    expect(en.active(lab, 45)).toBeCloseTo(0.5, 12);
    expect(en.starchMinutes(lab, 70)).toBeGreaterThan(30);
  });

  // Spot a drop on every half minute of the stopwatch until one stays brown.
  function firstBrown(b: en.Bench, frame = 50): number {
    let x = en.startWatch(en.mix(b));
    for (let k = 1; k <= 40; k += 1) {
      x = run(x, 30 / x.speed, (y, w) => en.advance(lab, y, w), frame);
      if (x.tile.length >= en.wells) x = en.cleanTile(x);
      x = en.spot(x);
      if (x.tile[x.tile.length - 1]?.look === 'brown') return x.tile[x.tile.length - 1]!.at / 60;
    }
    return Infinity;
  }
  const warmed = (temp: number, boiled = false) => run({ ...en.standInBath(en.newBench(lab, temp, boiled, 0)), speed: 10 }, 30, (y, w) => en.advance(lab, y, w));

  it('a careful learner, who warms both tubes first, records what the table expects', () => {
    for (const [t, spot] of [[20, 6], [40, 2.5], [60, 13]] as const) {
      const b = warmed(t);
      expect(Math.abs(en.thermometer(b) - t)).toBeLessThan(0.1);
      expect(firstBrown(b)).toBeCloseTo(spot, 1);
    }
  });

  it('mixed at room temperature and then put in the 60 °C bath, the starch goes far too soon', () => {
    const b = en.standInBath({ ...en.mix(en.newBench(lab, 60, false, 0)), speed: 10 });
    expect(firstBrown(b)).toBe(9);
  });

  it('boiled amylase leaves the starch alone', () => {
    const b = warmed(40, true);
    expect(firstBrown(b)).toBe(Infinity);
    expect(en.lookOf(1)).toBe('blue-black');
  });
});
