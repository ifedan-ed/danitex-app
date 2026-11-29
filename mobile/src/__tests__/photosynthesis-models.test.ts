// Ported from web/src/photosynthesis/models.test.ts (vitest to jest); keep the two in step.
import { energies, kj, oneStepOrTwo, sunlightKJ, capturedShare, usualEfficiency } from '@/features/labs/photosynthesis/energyFlow';
import { bank, deal, mark, perCheck } from '@/features/labs/photosynthesis/questions';
import { action, colourName, leafAbsorbance, peaks, verdict, wavelengthColour, absorbance } from '@/features/labs/photosynthesis/spectrum';
import { atoms, balanced, darkThylakoid, equations, fix, flash, flashesPerGlucose, freshStroma, perCO2, sixTurns, towardsGlucose, type Calvin } from '@/features/labs/photosynthesis/stages';
import { act, canDo, conclusion, conclusionChoices, fair, newBench, result, type Action, type Experiment } from '@/features/labs/photosynthesis/starchTest';

describe('the absorption and action spectra', () => {
  it('peaks in the blue and the red, and dips in the green: why leaves are green', () => {
    const blue = leafAbsorbance(440);
    const red = leafAbsorbance(665);
    const green = leafAbsorbance(550);
    expect(blue).toBeGreaterThan(0.85);
    expect(red).toBeGreaterThan(0.45);
    expect(green).toBeLessThan(0.1);
    expect(green).toBeGreaterThan(0);
    // Each chlorophyll at its measured peaks.
    // (within 3 nm: the shoulders beside a band pull its top a little.)
    const near = (got: number[], want: number[]) => want.forEach((w) => expect([w, got.some((g) => Math.abs(g - w) <= 3)]).toEqual([w, true]));
    near(peaks((nm) => absorbance('chlA', nm)), [430, 662]);
    near(peaks((nm) => absorbance('chlB', nm)), [453, 642]);
    // Carotenoids absorb nothing in the red.
    expect(absorbance('carotenoid', 650)).toBeLessThan(0.001);
  });

  it('has an action spectrum that follows the absorption', () => {
    for (const nm of [430, 450, 665]) expect(action(nm)).toBeGreaterThan(0.45);
    expect(action(550)).toBeLessThan(0.1);
    // Carotenoids pass on less of what they absorb, so in the blue-green
    // the action falls further below the absorption than in the red.
    expect(action(480) / leafAbsorbance(480)).toBeLessThan(action(665) / leafAbsorbance(665));
  });

  it('names and draws each colour', () => {
    expect([415, 450, 490, 530, 580, 610, 665].map(colourName)).toEqual(['Violet', 'Blue', 'Blue-green', 'Green', 'Yellow', 'Orange', 'Red']);
    expect(wavelengthColour(665)).toMatch(/^#ff0000$/);
    expect(wavelengthColour(530)).toMatch(/^#[0-9a-f]{6}$/);
    expect(verdict(530)).toMatch(/very little green light/);
    expect(verdict(440)).toMatch(/strongly/);
  });
});

describe('the light-dependent stage', () => {
  it('splits two waters, gives off one O₂, makes 2 NADPH and 3 ATP a flash', () => {
    expect(flash(darkThylakoid)).toEqual({ flashes: 1, water: 2, o2: 1, nadph: 2, atp: 3 });
  });

  it('makes one glucose’s worth in six flashes: 12 waters split, 6 O₂, 12 NADPH, 18 ATP', () => {
    expect(flashesPerGlucose).toBe(6);
    let s = darkThylakoid;
    for (let i = 0; i < 6; i++) s = flash(s);
    expect(s).toEqual({ flashes: 6, water: 12, o2: 6, nadph: 12, atp: 18 });
    expect(towardsGlucose(s)).toBe(1);
  });
});

describe('the Calvin cycle', () => {
  it('fixes one CO₂ for 3 ATP and 2 NADPH, in the dark using up the stock', () => {
    const dark: Calvin = { ...freshStroma, light: false };
    const one = fix(dark);
    expect(one.ok && one.calvin).toMatchObject({ atp: 18 - perCO2.atp, nadph: 12 - perCO2.nadph, fixed: 1, glucose: 0 });
  });

  it('makes one glucose from six CO₂ with the light stage’s 18 ATP and 12 NADPH, then stops in the dark', () => {
    let c: Calvin = { ...freshStroma, light: false };
    for (let i = 0; i < 6; i++) {
      const r = fix(c);
      if (!r.ok) throw new Error(r.why);
      c = r.calvin;
    }
    expect(c).toMatchObject({ atp: 0, nadph: 0, fixed: 6, glucose: 1 });
    expect(fix(c)).toEqual({ ok: false, why: 'no-atp' });
  });

  it('keeps going in the light, and stops without CO₂', () => {
    let c: Calvin = freshStroma;
    for (let i = 0; i < 12; i++) {
      const r = fix(c);
      if (!r.ok) throw new Error(r.why);
      c = r.calvin;
    }
    expect(c.glucose).toBe(2);
    expect(c.atp).toBe(18);
    expect(fix({ ...c, co2: false })).toEqual({ ok: false, why: 'no-co2' });
  });

  it('loses no carbon: of 12 triose phosphates, 10 rebuild RuBP and 2 make the glucose', () => {
    expect(sixTurns()).toEqual({ triose: 12, rebuild: 10, out: 2 });
  });
});

describe('the equations', () => {
  it('count atoms, with subscripts or without', () => {
    expect(atoms('C₆H₁₂O₆')).toEqual({ C: 6, H: 12, O: 6 });
    expect(atoms('6CO2')).toEqual({ C: 6, O: 12 });
  });

  it('balance, every one the lab writes', () => {
    for (const e of Object.values(equations)) expect([e, balanced(e)]).toEqual([e, true]);
    expect(balanced('6CO₂ + 6H₂O → C₆H₁₂O₆ + 3O₂')).toBe(false);
  });

  it('put all six O₂ from the twelve waters split: the oxygen comes from water', () => {
    // 12 H₂O hold 12 O atoms, exactly the 6 O₂ given off.
    expect(atoms('12H₂O').O).toBe(atoms('6O₂').O);
  });
});

describe('energy along a food chain', () => {
  it('passes on about a tenth at each step', () => {
    const producer = sunlightKJ * capturedShare;
    expect(producer).toBe(10_000);
    expect(energies(producer, usualEfficiency)).toEqual([10_000, 1_000, 100, 10, 1].map((v) => expect.closeTo(v, 9)));
    expect(energies(20_000, 0.1, 4).map(Math.round)).toEqual([20_000, 2_000, 200, 20]);
  });

  it('feeds ten times as many people from crops as from animals fed on them', () => {
    const { eatPlants, eatAnimals } = oneStepOrTwo(10_000);
    expect(eatPlants / eatAnimals).toBeCloseTo(10, 9);
  });

  it('writes energies the British way', () => {
    expect(kj(10_000)).toBe('10 000 kJ');
    expect(kj(1)).toBe('1 kJ');
    expect(kj(0.5)).toBe('0.5 kJ');
  });
});

describe('testing a leaf for starch', () => {
  const careful: Action[] = ['destarch', 'setup', 'sunlight', 'pick', 'lightFlame', 'boil', 'flameOff', 'ethanol', 'rinse', 'iodine'];
  const run = (e: Experiment, steps: readonly Action[]) => steps.reduce((b, a) => act(b, a), newBench(e));

  it('gives a fair result to a careful learner, in each experiment', () => {
    for (const e of ['variegated', 'foil', 'co2'] as const) {
      const b = run(e, careful);
      expect([e, fair(b)]).toEqual([e, true]);
      expect(b.stained).toEqual(['blue-black', 'brown']);
      expect(conclusionChoices).toContain(conclusion[e]);
    }
  });

  it('refuses ethanol near a lit flame, and counts it as a safety slip', () => {
    const b = run('foil', ['destarch', 'setup', 'sunlight', 'pick', 'lightFlame', 'boil', 'ethanol']);
    expect(b.slips).toEqual(['ethanol-on-flame']);
    expect(b.green).toBe(1);
    const after = run('foil', ['destarch', 'setup', 'sunlight', 'pick', 'lightFlame', 'boil', 'ethanol', 'flameOff', 'ethanol', 'rinse', 'iodine']);
    expect(after.stained).toEqual(['blue-black', 'brown']);
    expect(fair(after)).toBe(false);
  });

  it('cannot tell starch made in the experiment from old starch when the plant was not destarched', () => {
    const b = run('foil', careful.filter((a) => a !== 'destarch'));
    expect(b.stained).toEqual(['blue-black', 'blue-black']);
    expect(b.slips).toEqual(['not-destarched']);
    // A white part of a variegated leaf made none, destarched or not.
    expect(run('variegated', careful.filter((a) => a !== 'destarch')).stained).toEqual(['blue-black', 'brown']);
  });

  it('shows no starch anywhere if the plant never went into the light', () => {
    const b = run('co2', careful.filter((a) => a !== 'sunlight'));
    expect(b.stained).toEqual(['brown', 'brown']);
    expect(b.slips).toEqual(['not-lit']);
  });

  it('spoils the reading when the chlorophyll is left in, the leaf unboiled or not softened', () => {
    expect(run('foil', ['destarch', 'setup', 'sunlight', 'pick', 'iodine']).slips).toEqual(['not-boiled', 'still-green']);
    expect(run('foil', ['destarch', 'setup', 'sunlight', 'pick', 'lightFlame', 'flameOff', 'ethanol', 'iodine']).slips)
      .toEqual(['not-boiled', 'still-green', 'cracked']);
    expect(run('foil', ['destarch', 'setup', 'sunlight', 'pick', 'lightFlame', 'boil', 'flameOff', 'ethanol', 'iodine']).slips).toEqual(['cracked']);
  });

  it('keeps the plant’s steps in time order: no destarching after the light', () => {
    const b = run('foil', ['sunlight']);
    expect(canDo(b, 'destarch')).toBe(false);
    expect(canDo(b, 'setup')).toBe(false);
    expect(result(newBench('foil'))).toEqual(['blue-black', 'blue-black']);
  });
});

describe('the mastery check', () => {
  it('has a sound bank: four different options each, and a reason', () => {
    expect(bank.length).toBeGreaterThanOrEqual(16);
    expect(new Set(bank.map((q) => q.id)).size).toBe(bank.length);
    for (const q of bank) {
      expect([q.id, new Set(q.options).size]).toEqual([q.id, 4]);
      expect(q.why.length).toBeGreaterThan(60);
    }
  });

  it('deals eight different questions with the right option kept right', () => {
    for (const seed of [1, 2, 3, 99, 2026]) {
      const d = deal(seed);
      expect(d).toHaveLength(perCheck);
      expect(new Set(d.map((q) => q.id)).size).toBe(perCheck);
      for (const q of d) expect(q.options[q.answer]).toBe(bank.find((b) => b.id === q.id)!.options[0]);
    }
    expect(deal(7)).toEqual(deal(7));
    expect(deal(7).map((q) => q.id)).not.toEqual(deal(8).map((q) => q.id));
  });

  it('is mastery only when every answer is right', () => {
    const d = deal(5);
    expect(mark(d, d.map((q) => q.answer))).toEqual({ right: 8, total: 8, mastered: true });
    expect(mark(d, d.map((q, i) => (i === 0 ? (q.answer + 1) % 4 : q.answer))).mastered).toBe(false);
    expect(mark(d, d.map(() => null)).right).toBe(0);
  });
});
