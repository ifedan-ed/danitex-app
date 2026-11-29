// The rules of the Hooke's law, refraction, moments, rates and salts
// benches (features/labs/bench/*.ts), ported from the website's own tests
// (web/src/labs/labs3.test.ts, the same numbers as the server's qbank
// tests), with its fixtures (web/src/labs/fixtures.ts) inline.
import type { Practical as PublicPractical } from '@/api/prep';
import { bob, capacity, extension, loadsOf, pointerAt, rowFor, seen as sighted, settleSeconds } from '@/features/labs/bench/hooke';
import { balance, holds, hungOf, pivotAt, stepAt, tilt } from '@/features/labs/bench/moments';
import { addAcid, advance, cloud, heat, measure, newBench, progress, seconds, startWatch, stopWatch, stopwatch } from '@/features/labs/bench/rates';
import { drawn, exitPoint, lateralDisplacement, refractionAngle, trueSighting, view } from '@/features/labs/bench/refraction';
import { inferences, look, observations, result, stageReached, testsOf, type Action, type Sample, type Stage } from '@/features/labs/bench/salts';

// The API sends no graph as null; the generated type does not say so, hence the cast.
const bare = { apparatus: [], procedure: [], graph: null as unknown as PublicPractical["graph"], steps: [], asks_precautions: false, auto_marks: 0, hand_marks: 0 };

function hookeTask(): PublicPractical {
  const masses = ['0', '50', '100', '150', '200', '250', '300', '350', '400', '0'];
  return {
    ...bare, aim: 'To verify Hooke’s law.',
    lab: { kind: 'hooke', intro: 'This is the bench.',
      hooke: { mass_column: 0, reading_column: 2, spring_constant: 26, g: 10, zero_cm: 12.4, limit_n: 3, yield_cm_per_n2: 1.6, step_g: 50 } },
    table: { columns: [{ heading: 'Mass, $m$', unit: 'g' }, { heading: 'Load, $F$', unit: 'N' }, { heading: 'Pointer reading', unit: 'cm' }, { heading: 'Extension, $e$', unit: 'cm' }],
      rows: masses.map((m) => [m, '', '', '']), marks: 10 },
  };
}

function refractionTask(): PublicPractical {
  return {
    ...bare, aim: 'To find the refractive index of glass.',
    lab: { kind: 'refraction', intro: 'This is the drawing board.',
      refraction: { incidence_column: 0, refraction_column: 1, displacement_column: 4, refractive_index: 1.5, thickness_cm: 6 } },
    table: { columns: [{ heading: '$i$', unit: '°' }, { heading: '$r$', unit: '°' }, { heading: '$\\sin i$' }, { heading: '$\\sin r$' }, { heading: '$d$', unit: 'cm' }],
      rows: ['30', '40', '50', '60', '70'].map((i) => [i, '', '', '', '']), marks: 10 },
  };
}

function momentsTask(): PublicPractical {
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

function ratesTask(by: 'concentration' | 'temperature'): PublicPractical {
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

function saltsTask(): PublicPractical {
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


// The same numbers as internal/qbank/practical_labs3_test.go: the bench in
// the browser and the server's rules must agree.

describe('Hooke’s law', () => {
  const lab = hookeTask().lab!.hooke!;
  it('stretches as the server says, and keeps what it yields past the elastic limit', () => {
    expect(extension(lab, 100, 100)).toBeCloseTo(3.8461538461538463, 12);
    expect(extension(lab, 300, 300)).toBeCloseTo(11.538461538461538, 12);
    expect(extension(lab, 350, 350)).toBeCloseTo(13.861538461538462, 12);
    expect(extension(lab, 400, 400)).toBeCloseTo(16.984615384615385, 12);
    expect(extension(lab, 0, 400)).toBeCloseTo(1.6, 12);
    expect(extension(lab, 100, 400)).toBeCloseTo(5.446153846153846, 12);
    expect(extension(lab, 100, 300)).toBeCloseTo(3.8461538461538463, 12);
    expect(pointerAt(lab, 0, 0)).toBe(12.4);
  });

  it('puts each load’s reading in its row, and the empty hanger after unloading in the last', () => {
    const loads = loadsOf(hookeTask(), lab);
    expect(loads).toHaveLength(10);
    expect(capacity(lab, loads)).toBe(450);
    expect(rowFor(loads, 0, 0)?.row).toBe(0);
    expect(rowFor(loads, 150, 150)?.row).toBe(3);
    expect(rowFor(loads, 0, 300)?.row).toBe(0);
    expect(rowFor(loads, 0, 400)?.row).toBe(9);
    expect(rowFor(loads, 450, 450)).toBeUndefined();
  });

  it('shows parallax: the pointer hides its image only with the eye level with it', () => {
    const level = sighted(14.32, 14.32);
    expect(level.pointer).toBeCloseTo(14.32, 12);
    expect(level.image).toBeCloseTo(14.32, 12);
    // Eye 8 cm above the pointer: it is seen 4 mm low on the rule, its image the other way.
    const above = sighted(14.32, 6.32);
    expect(above.pointer - 14.32).toBeCloseTo((8 * 1.5) / 28.5, 9);
    expect(above.image).toBeLessThan(14.32);
  });

  it('bobs after a load is added and is still by the time it has settled', () => {
    expect(Math.abs(bob(1.9, 0.1))).toBeGreaterThan(0.1);
    expect(bob(1.9, settleSeconds)).toBe(0);
  });
});

describe('refraction through a glass block', () => {
  const lab = refractionTask().lab!.refraction!;
  it('follows Snell’s law and gives the server’s lateral displacement', () => {
    expect(refractionAngle(1.5, 30)).toBeCloseTo(19.471220634490692, 9);
    expect(refractionAngle(1.5, 60)).toBeCloseTo(35.264389682754654, 9);
    expect(lateralDisplacement(1.5, 6, 30)).toBeCloseTo(1.16288, 5);
    expect(lateralDisplacement(1.5, 6, 60)).toBeCloseTo(3.07483, 5);
    expect(lateralDisplacement(1.5, 6, 70)).toBeCloseTo(3.98882, 5);
  });

  it('measures r and d from the learner’s own pins, which are only as good as the sighting', () => {
    for (const i of [30, 40, 50, 60, 70]) {
      const s = trueSighting(lab, i);
      const seen = view(lab, i, s);
      // Pins on the emergent ray hide the images, to within what the eye can tell.
      expect(Math.abs(seen.p3)).toBeLessThan(0.02);
      expect(Math.abs(seen.p4)).toBeLessThan(0.02);
      const d = drawn(lab, i, s);
      expect(d.E.x).toBeCloseTo(exitPoint(lab, i).x, 1);
      expect(Math.abs(d.refraction - refractionAngle(1.5, i))).toBeLessThan(0.15);
      expect(Math.abs(d.displacement - lateralDisplacement(1.5, 6, i))).toBeLessThan(0.03);
    }
    // P₄ ten steps (2 mm) to the right: it is seen to the right, and the angle drawn is out.
    const s = trueSighting(lab, 40);
    const off = { ...s, p4: s.p4 + 10 };
    expect(view(lab, 40, off).p4).toBeGreaterThan(0.1);
    expect(Math.abs(drawn(lab, 40, off).refraction - refractionAngle(1.5, 40))).toBeGreaterThan(0.3);
  });
});

describe('moments', () => {
  const lab = momentsTask().lab!.moments!;
  const hung = hungOf(lab);
  it('balances where the server says', () => {
    expect(balance(lab, hung[0]!)).toBeCloseTo(50.4, 12);
    expect(balance(lab, hung[1]!)).toBeCloseTo(37.04705882352941, 12);
    expect(balance(lab, hung[5]!)).toBeCloseTo(42.92941176470588, 12);
    expect(balance(lab, hung[6]!)).toBeCloseTo(34.24, 12);
    expect(hung.map((h) => h.name)).toEqual(['Rule alone', '50 g at 5.0 cm', '50 g at 10.0 cm', '50 g at 15.0 cm', '50 g at 20.0 cm', '50 g at 25.0 cm', 'X at 10.0 cm']);
  });

  it('stays level only with the knife edge under the balance point, and tips towards the heavier side', () => {
    for (const h of hung) {
      const at = pivotAt(stepAt(balance(lab, h)));
      expect(Math.abs(at - balance(lab, h))).toBeLessThanOrEqual(holds);
      expect(tilt(lab, h, at)).toBe(0);
      expect(tilt(lab, h, at - 0.2)).toBeGreaterThan(0);
      expect(tilt(lab, h, at + 0.2)).toBeLessThan(0);
    }
    // Under the 50.0 mark the rule alone (G at 50.4) tips down on the right.
    expect(tilt(lab, hung[0]!, 50)).toBeGreaterThan(0);
  });
});

describe('the disappearing cross', () => {
  const conc = ratesTask('concentration').lab!.rates!;
  const temp = ratesTask('temperature').lab!.rates!;
  it('takes the server’s time', () => {
    expect(seconds(conc, conc.runs![0]!, 30)).toBeCloseTo(24, 12);
    expect(seconds(conc, conc.runs![3]!, 30)).toBeCloseTo(48, 12);
    expect(seconds(conc, conc.runs![4]!, 30)).toBeCloseTo(60, 12);
    expect(seconds(temp, temp.runs![2]!, 40)).toBeCloseTo(31.0469, 3);
    expect(seconds(temp, temp.runs![4]!, 50)).toBeCloseTo(16.7338, 3);
  });

  it('runs at the temperature the mixture was when the acid went in, and the stopwatch is the learner’s', () => {
    const run = temp.runs![2]!;
    let b = measure(temp, newBench(temp, 0));
    b = heat(b, true);
    b = advance(temp, b, 24_000);
    expect(b.temp).toBeCloseTo(42, 9);
    b = addAcid(heat(b, false));
    expect(b.mixedAt).toBeCloseTo(42, 9);
    // Started 1 s late and stopped as the cross goes: 1 s short, and the run is faster than at 40 °C.
    b = advance(temp, b, 25_000);
    b = startWatch(b);
    const t = seconds(temp, run, 42);
    expect(t).toBeLessThan(seconds(temp, run, 40));
    b = advance(temp, b, 24_000 + t * 1000);
    expect(progress(temp, run, b)).toBeCloseTo(1, 9);
    b = stopWatch(b);
    expect(stopwatch(b)).toBeCloseTo(t - 1, 6);
    // At 2× the reaction and the stopwatch go together.
    let f = addAcid(measure(conc, { ...newBench(conc, 0), speed: 2 }));
    f = startWatch(f);
    f = advance(conc, f, 12_000);
    expect(progress(conc, conc.runs![0]!, f)).toBeCloseTo(1, 9);
    expect(stopwatch(f)).toBeCloseTo(24, 9);
  });

  it('keeps the cross plain for most of the time and hides it at the end', () => {
    expect(cloud(0.5)).toBeLessThan(0.02);
    expect(cloud(1)).toBe(1);
  });
});

describe('the analysis of salts', () => {
  const s = (cation: Sample['cation'], anion: Sample['anion']): Sample => ({ name: 'S', cation, anion });
  it('records the server’s words for every stage', () => {
    const cases: [Sample, Stage, string, string][] = [
      [s('zn', 'so4'), 'naoh_drops', 'White gelatinous precipitate', 'Ca²⁺, Zn²⁺, Al³⁺ or Pb²⁺ may be present'],
      [s('zn', 'so4'), 'naoh_excess', 'Precipitate dissolves in excess', 'Zn²⁺, Al³⁺ or Pb²⁺ may be present'],
      [s('zn', 'so4'), 'nh3_excess', 'Precipitate dissolves in excess', 'Zn²⁺ present'],
      [s('al', 'cl'), 'nh3_excess', 'Precipitate insoluble in excess', 'Al³⁺ or Pb²⁺ present'],
      [s('pb', 'no3'), 'naoh_excess', 'Precipitate dissolves in excess', 'Zn²⁺, Al³⁺ or Pb²⁺ may be present'],
      [s('ca', 'no3'), 'naoh_drops', 'White precipitate', 'Ca²⁺, Zn²⁺, Al³⁺ or Pb²⁺ may be present'],
      [s('ca', 'no3'), 'naoh_excess', 'Precipitate insoluble in excess', 'Ca²⁺ present'],
      [s('ca', 'no3'), 'nh3_drops', 'No precipitate', 'Zn²⁺, Al³⁺, Pb²⁺, Cu²⁺, Fe²⁺ and Fe³⁺ absent'],
      [s('cu', 'no3'), 'naoh_drops', 'Blue precipitate', 'Cu²⁺ present'],
      [s('cu', 'no3'), 'nh3_drops', 'Pale blue precipitate', 'Cu²⁺ present'],
      [s('cu', 'no3'), 'nh3_excess', 'Precipitate dissolves to give a deep blue solution', 'Cu²⁺ present'],
      [s('fe2', 'so4'), 'naoh_drops', 'Dirty-green precipitate', 'Fe²⁺ present'],
      [s('fe3', 'cl'), 'nh3_drops', 'Reddish-brown precipitate', 'Fe³⁺ present'],
      [s('fe3', 'cl'), 'naoh_excess', 'Precipitate insoluble in excess', 'Fe³⁺ present'],
      [s('nh4', 'cl'), 'naoh_drops', 'No precipitate', 'Ca²⁺, Zn²⁺, Al³⁺, Pb²⁺, Cu²⁺, Fe²⁺ and Fe³⁺ absent'],
      [s('nh4', 'cl'), 'naoh_warm', 'Pungent gas that turns moist red litmus paper blue', 'NH₄⁺ present'],
      [s('na', 'co3'), 'naoh_warm', 'No gas; litmus paper stays red', 'NH₄⁺ absent'],
      [s('na', 'co3'), 'hcl', 'Effervescence; the gas turns lime water milky', 'CO₃²⁻ present'],
      [s('zn', 'so4'), 'hcl', 'No effervescence', 'CO₃²⁻ absent'],
      [s('na', 'co3'), 'bacl2', 'White precipitate', 'SO₄²⁻, SO₃²⁻ or CO₃²⁻ may be present'],
      [s('na', 'co3'), 'bacl2_hcl', 'Precipitate dissolves with effervescence', 'CO₃²⁻ present'],
      [s('zn', 'so4'), 'bacl2_hcl', 'Precipitate insoluble in dilute HCl', 'SO₄²⁻ present'],
      [s('cu', 'no3'), 'bacl2', 'No precipitate', 'SO₄²⁻, SO₃²⁻ and CO₃²⁻ absent'],
      [s('nh4', 'cl'), 'agno3', 'White precipitate', 'Cl⁻ present'],
      [s('nh4', 'cl'), 'agno3_nh3', 'Precipitate dissolves in excess', 'Cl⁻ present'],
      [s('na', 'co3'), 'agno3', 'No precipitate', 'Cl⁻ absent'],
      [s('cu', 'no3'), 'brown_ring', 'Brown ring where the two liquids meet', 'NO₃⁻ present'],
      [s('zn', 'so4'), 'brown_ring', 'No brown ring', 'NO₃⁻ absent'],
      [s('k', 'no3'), 'devarda', 'Pungent gas that turns moist red litmus paper blue', 'NO₃⁻ present'],
      [s('na', 'co3'), 'flame', 'Golden-yellow flame', 'Na⁺ present'],
      [s('k', 'no3'), 'flame', 'Lilac flame', 'K⁺ present'],
      [s('ca', 'no3'), 'flame', 'Brick-red flame', 'Ca²⁺ present'],
      [s('cu', 'no3'), 'flame', 'Blue-green flame', 'Cu²⁺ present'],
      [s('zn', 'so4'), 'flame', 'No characteristic flame colour', 'Na⁺, K⁺, Ca²⁺ and Cu²⁺ absent'],
    ];
    for (const [sample, stage, seen, means] of cases) {
      // jest's expect takes no message: the case rides along in the value, so a failure names it.
      expect({ case: `${sample.cation} ${sample.anion} ${stage}`, ...result(sample, stage) }).toEqual({ case: `${sample.cation} ${sample.anion} ${stage}`, seen, means });
      // Every right answer is one the learner can choose.
      expect(observations).toContain(seen);
      expect(inferences).toContain(means);
    }
    expect(new Set(observations).size).toBe(observations.length);
    expect(new Set(inferences).size).toBe(inferences.length);
  });

  const tube = (...a: Action[]) => new Set(a);
  it('shows the precipitate only to a learner who adds the alkali in drops first', () => {
    const zn = s('zn', 'so4');
    expect(look(zn, 'naoh', tube('drops')).precipitate).toBe('white');
    expect(look(zn, 'naoh', tube('drops', 'excess'))).toMatchObject({ precipitate: null, liquid: 'colourless' });
    // Poured straight in: never a precipitate to see.
    expect(look(zn, 'naoh', tube('excess')).words).toMatch(/No precipitate can be seen/);
    expect(stageReached('naoh', tube('excess'))).toBe('naoh_excess');
    // Aqueous ammonia: zinc dissolves in excess, aluminium does not, calcium gives nothing.
    expect(look(zn, 'nh3', tube('drops', 'excess')).precipitate).toBeNull();
    expect(look(s('al', 'cl'), 'nh3', tube('drops', 'excess')).precipitate).toBe('white');
    expect(look(s('ca', 'no3'), 'nh3', tube('drops')).precipitate).toBeNull();
    const cu = s('cu', 'no3');
    expect(look(cu, 'nh3', tube('drops')).precipitate).toBe('pale-blue-ppt');
    expect(look(cu, 'nh3', tube('drops', 'excess')).liquid).toBe('deep-blue');
    // Warmed, copper(II) hydroxide turns to the black oxide.
    expect(look(cu, 'naoh', tube('drops', 'warm')).precipitate).toBe('black-ppt');
  });

  it('gives what a careless step gives', () => {
    // Ammonia from an ammonium salt only when warmed, and the litmus only turns where the gas reaches it.
    const nh4 = s('nh4', 'cl');
    expect(look(nh4, 'naoh', tube('drops', 'litmus')).litmus).toBe('red');
    expect(look(nh4, 'naoh', tube('drops', 'warm', 'litmus'))).toMatchObject({ gas: true, litmus: 'blue' });
    // No nitric acid first: a trioxocarbonate(IV) also precipitates with silver ions.
    const na = s('na', 'co3');
    expect(look(na, 'agno3', tube('agno3')).precipitate).toBe('white');
    expect(look(na, 'agno3', tube('hno3', 'agno3')).precipitate).toBeNull();
    // A wire not cleaned shows sodium whatever the salt.
    expect(look(s('k', 'no3'), 'flame', tube('burn')).flame).toBe('yellow');
    expect(look(s('k', 'no3'), 'flame', tube('clean', 'burn')).flame).toBe('lilac');
    // No iron(II) tetraoxosulphate(VI), no ring.
    expect(look(s('cu', 'no3'), 'brown_ring', tube('h2so4')).ring).toBe(false);
    expect(look(s('cu', 'no3'), 'brown_ring', tube('feso4', 'h2so4')).ring).toBe(true);
    // Devarda's alloy gives ammonia from a trioxonitrate(V) only in alkali, warmed.
    const k = s('k', 'no3');
    expect(look(k, 'devarda', tube('alloy', 'warm', 'litmus')).litmus).toBe('red');
    expect(look(k, 'devarda', tube('drops', 'alloy', 'warm', 'litmus')).litmus).toBe('blue');
    // The gas from a trioxocarbonate(IV) turns lime water milky.
    expect(look(na, 'hcl', tube('acid', 'limewater'))).toMatchObject({ gas: true, limewater: 'milky' });
    expect(look(s('zn', 'so4'), 'hcl', tube('acid', 'limewater')).limewater).toBe('clear');
  });

  it('offers the tests the table asks for, in the bench’s order', () => {
    expect(testsOf(saltsTask().lab!.salts!)).toEqual(['naoh', 'nh3', 'flame', 'hcl', 'bacl2', 'agno3', 'brown_ring']);
  });
});
