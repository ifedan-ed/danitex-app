// Copied from web/src/labs/salts.ts; keep the two in step. Only the imports differ.
// The analysis of salts' rules, apart from React (docs/labs-and-atlas.md):
// what each of the examiners' tests shows with each ion, what the test
// tube looks like after every step, and the words recorded. The words are
// the server's too (qbank.SaltObservation, SaltInference); the tests hold
// the two together. Nothing is random: a wrong result comes from a step
// left out or done out of order (the alkali poured in before it was added
// in drops, no acid before the silver trioxonitrate(V), a wire not
// cleaned) or from an inference that claims more than was seen.

import type { Practical as PublicPractical } from '@/api/prep';

export type SaltsLab = NonNullable<NonNullable<PublicPractical['lab']>['salts']>;
export type Sample = NonNullable<SaltsLab['samples']>[number];
export type Cation = Sample['cation'];
export type Anion = Sample['anion'];
export type Stage = NonNullable<SaltsLab['rows']>[number]['stage'];

// The tests on the bench, and the stages of each that a row can record.
export type Test = 'naoh' | 'nh3' | 'hcl' | 'bacl2' | 'agno3' | 'brown_ring' | 'devarda' | 'flame';

export const tests: Record<Test, { name: string; stages: readonly Stage[] }> = {
  naoh: { name: 'NaOH(aq)', stages: ['naoh_drops', 'naoh_excess', 'naoh_warm'] },
  nh3: { name: 'NH₃(aq)', stages: ['nh3_drops', 'nh3_excess'] },
  hcl: { name: 'Dilute HCl', stages: ['hcl'] },
  bacl2: { name: 'BaCl₂(aq)', stages: ['bacl2', 'bacl2_hcl'] },
  agno3: { name: 'AgNO₃(aq)', stages: ['agno3', 'agno3_nh3'] },
  brown_ring: { name: 'Brown ring', stages: ['brown_ring'] },
  devarda: { name: 'Devarda’s alloy', stages: ['devarda'] },
  flame: { name: 'Flame', stages: ['flame'] },
};
export const testOrder: readonly Test[] = ['naoh', 'nh3', 'flame', 'hcl', 'bacl2', 'agno3', 'brown_ring', 'devarda'];
export const testOf = (stage: Stage): Test => testOrder.find((t) => tests[t].stages.includes(stage)) as Test;

export const stageNames: Record<Stage, string> = {
  naoh_drops: 'NaOH(aq) in drops', naoh_excess: 'NaOH(aq) in excess', naoh_warm: 'NaOH(aq), warmed',
  nh3_drops: 'NH₃(aq) in drops', nh3_excess: 'NH₃(aq) in excess', hcl: 'dilute HCl',
  bacl2: 'BaCl₂(aq)', bacl2_hcl: 'BaCl₂(aq), then dilute HCl', agno3: 'dilute HNO₃, then AgNO₃(aq)', agno3_nh3: 'AgNO₃(aq), then NH₃(aq)',
  brown_ring: 'the brown ring test', devarda: 'Devarda’s alloy', flame: 'the flame test',
};

export const ions: Record<Cation | Anion, string> = {
  nh4: 'NH₄⁺', na: 'Na⁺', k: 'K⁺', ca: 'Ca²⁺', zn: 'Zn²⁺', al: 'Al³⁺', pb: 'Pb²⁺', cu: 'Cu²⁺', fe2: 'Fe²⁺', fe3: 'Fe³⁺',
  co3: 'CO₃²⁻', so4: 'SO₄²⁻', cl: 'Cl⁻', no3: 'NO₃⁻',
};

// What is seen, in the words the bench offers and records.
export const saw = {
  white: 'White precipitate', whiteJelly: 'White gelatinous precipitate', blue: 'Blue precipitate', paleBlue: 'Pale blue precipitate',
  green: 'Dirty-green precipitate', brown: 'Reddish-brown precipitate', none: 'No precipitate',
  dissolves: 'Precipitate dissolves in excess', insoluble: 'Precipitate insoluble in excess', deepBlue: 'Precipitate dissolves to give a deep blue solution',
  ammonia: 'Pungent gas that turns moist red litmus paper blue', noGas: 'No gas; litmus paper stays red',
  fizz: 'Effervescence; the gas turns lime water milky', noFizz: 'No effervescence',
  acidProof: 'Precipitate insoluble in dilute HCl', acidFizz: 'Precipitate dissolves with effervescence',
  ring: 'Brown ring where the two liquids meet', noRing: 'No brown ring',
  yellowFlame: 'Golden-yellow flame', lilacFlame: 'Lilac flame', redFlame: 'Brick-red flame', greenFlame: 'Blue-green flame', noFlame: 'No characteristic flame colour',
} as const;

// What it shows.
export const means = {
  whiteNaOH: 'Ca²⁺, Zn²⁺, Al³⁺ or Pb²⁺ may be present', amphoteric: 'Zn²⁺, Al³⁺ or Pb²⁺ may be present',
  noneNaOH: 'Ca²⁺, Zn²⁺, Al³⁺, Pb²⁺, Cu²⁺, Fe²⁺ and Fe³⁺ absent', noneNH3: 'Zn²⁺, Al³⁺, Pb²⁺, Cu²⁺, Fe²⁺ and Fe³⁺ absent',
  alOrPb: 'Al³⁺ or Pb²⁺ present', barium: 'SO₄²⁻, SO₃²⁻ or CO₃²⁻ may be present', noBarium: 'SO₄²⁻, SO₃²⁻ and CO₃²⁻ absent',
  noFlameIons: 'Na⁺, K⁺, Ca²⁺ and Cu²⁺ absent',
} as const;
const present = (ion: Cation | Anion, there = true): string => `${ions[ion]} ${there ? 'present' : 'absent'}`;

const coloured: Partial<Record<Cation, string>> = { cu: saw.blue, fe2: saw.green, fe3: saw.brown };
const noPrecipitate = (c: Cation) => c === 'nh4' || c === 'na' || c === 'k';
const amphoteric = (c: Cation) => c === 'zn' || c === 'al' || c === 'pb';

// What is seen and what it shows when a stage is done properly on a salt:
// the same table as qbank.saltResult.
export function result(s: Sample, stage: Stage): { seen: string; means: string } {
  const c = s.cation;
  const a = s.anion;
  const r = (seen: string, shows: string) => ({ seen, means: shows });
  switch (stage) {
    case 'naoh_drops':
    case 'naoh_excess':
      if (coloured[c]) return r(stage === 'naoh_excess' ? saw.insoluble : coloured[c] as string, present(c));
      if (noPrecipitate(c)) return r(saw.none, means.noneNaOH);
      if (stage === 'naoh_drops') return r(c === 'zn' || c === 'al' ? saw.whiteJelly : saw.white, means.whiteNaOH);
      return c === 'ca' ? r(saw.insoluble, present('ca')) : r(saw.dissolves, means.amphoteric);
    case 'naoh_warm':
      return c === 'nh4' ? r(saw.ammonia, present('nh4')) : r(saw.noGas, present('nh4', false));
    case 'nh3_drops':
    case 'nh3_excess': {
      const drops = stage === 'nh3_drops';
      if (c === 'cu') return r(drops ? saw.paleBlue : saw.deepBlue, present(c));
      if (c === 'fe2' || c === 'fe3') return r(drops ? coloured[c] as string : saw.insoluble, present(c));
      if (c === 'zn') return drops ? r(saw.whiteJelly, means.amphoteric) : r(saw.dissolves, present('zn'));
      if (c === 'al' || c === 'pb') return drops ? r(c === 'al' ? saw.whiteJelly : saw.white, means.amphoteric) : r(saw.insoluble, means.alOrPb);
      return r(saw.none, means.noneNH3);
    }
    case 'hcl':
      return a === 'co3' ? r(saw.fizz, present('co3')) : r(saw.noFizz, present('co3', false));
    case 'bacl2':
      return a === 'so4' || a === 'co3' ? r(saw.white, means.barium) : r(saw.none, means.noBarium);
    case 'bacl2_hcl':
      return a === 'so4' ? r(saw.acidProof, present('so4')) : a === 'co3' ? r(saw.acidFizz, present('co3')) : r(saw.none, means.noBarium);
    case 'agno3':
      return a === 'cl' ? r(saw.white, present('cl')) : r(saw.none, present('cl', false));
    case 'agno3_nh3':
      return a === 'cl' ? r(saw.dissolves, present('cl')) : r(saw.none, present('cl', false));
    case 'brown_ring':
      return a === 'no3' ? r(saw.ring, present('no3')) : r(saw.noRing, present('no3', false));
    case 'devarda':
      return a === 'no3' ? r(saw.ammonia, present('no3')) : r(saw.noGas, present('no3', false));
    case 'flame': {
      const flames: Partial<Record<Cation, string>> = { na: saw.yellowFlame, k: saw.lilacFlame, ca: saw.redFlame, cu: saw.greenFlame };
      return flames[c] ? r(flames[c] as string, present(c)) : r(saw.noFlame, means.noFlameIons);
    }
  }
  return r('', '');
}

// Everything a learner may say they saw, and may infer: each once.
export const observations: string[] = Object.values(saw);
const cations: Cation[] = ['nh4', 'na', 'k', 'ca', 'zn', 'al', 'pb', 'cu', 'fe2', 'fe3'];
const anions: Anion[] = ['co3', 'so4', 'cl', 'no3'];
export const inferences: string[] = [
  means.whiteNaOH, means.amphoteric, means.alOrPb, means.noneNaOH, means.noneNH3,
  ...cations.map((c) => present(c)), present('nh4', false), means.noFlameIons,
  means.barium, means.noBarium, ...anions.flatMap((a) => [present(a), present(a, false)]),
];

// What has been done to the portion of sample in the test tube. Each test
// has its own steps; one left out, or done in the wrong order, gives what
// it gives on the bench.
export type Action =
  | 'drops' | 'excess' | 'warm' | 'litmus'         // NaOH(aq), NH₃(aq), Devarda's alloy
  | 'acid' | 'limewater'                            // dilute HCl
  | 'bacl2' | 'hcl'                                 // BaCl₂(aq)
  | 'hno3' | 'agno3' | 'nh3'                        // AgNO₃(aq)
  | 'feso4' | 'h2so4'                               // the brown ring
  | 'alloy'                                         // Devarda's alloy
  | 'clean' | 'burn';                               // the flame test
export type Tube = ReadonlySet<Action>;

export const steps: Record<Test, readonly { action: Action; label: string }[]> = {
  naoh: [{ action: 'drops', label: 'Add NaOH(aq), a few drops' }, { action: 'excess', label: 'Add NaOH(aq) in excess' },
    { action: 'warm', label: 'Warm the test tube' }, { action: 'litmus', label: 'Hold moist red litmus paper at the mouth' }],
  nh3: [{ action: 'drops', label: 'Add NH₃(aq), a few drops' }, { action: 'excess', label: 'Add NH₃(aq) in excess' }],
  hcl: [{ action: 'acid', label: 'Add dilute HCl' }, { action: 'limewater', label: 'Pass any gas into lime water' }],
  bacl2: [{ action: 'bacl2', label: 'Add BaCl₂(aq)' }, { action: 'hcl', label: 'Add dilute HCl in excess' }],
  agno3: [{ action: 'hno3', label: 'Add dilute HNO₃' }, { action: 'agno3', label: 'Add AgNO₃(aq)' }, { action: 'nh3', label: 'Add NH₃(aq) in excess' }],
  brown_ring: [{ action: 'feso4', label: 'Add freshly prepared FeSO₄(aq)' }, { action: 'h2so4', label: 'Pour conc. H₂SO₄ slowly down the side' }],
  devarda: [{ action: 'drops', label: 'Add NaOH(aq)' }, { action: 'alloy', label: 'Add Devarda’s alloy' },
    { action: 'warm', label: 'Warm the test tube' }, { action: 'litmus', label: 'Hold moist red litmus paper at the mouth' }],
  flame: [{ action: 'clean', label: 'Clean the wire in conc. HCl and heat it' }, { action: 'burn', label: 'Dip the wire in the sample and hold it in the flame' }],
};

// The stage a tube has reached in its test: the row a record would go in.
export function stageReached(test: Test, tube: Tube): Stage {
  switch (test) {
    case 'naoh': return tube.has('warm') || tube.has('litmus') ? 'naoh_warm' : tube.has('excess') ? 'naoh_excess' : 'naoh_drops';
    case 'nh3': return tube.has('excess') ? 'nh3_excess' : 'nh3_drops';
    case 'bacl2': return tube.has('hcl') ? 'bacl2_hcl' : 'bacl2';
    case 'agno3': return tube.has('nh3') ? 'agno3_nh3' : 'agno3';
    default: return test;
  }
}

// The colours a tube's contents, a flame and a piece of litmus can be.
export type Hue = 'colourless' | 'cu' | 'fe2' | 'fe3' | 'deep-blue' | 'white' | 'blue-ppt' | 'pale-blue-ppt' | 'green-ppt' | 'brown-ppt' | 'black-ppt';
export type FlameHue = 'none' | 'plain' | 'yellow' | 'lilac' | 'brick-red' | 'blue-green';

export interface Look {
  // The solution, and any precipitate hanging in it.
  liquid: Hue;
  precipitate: Hue | null;
  // Bubbles of gas rising.
  gas: boolean;
  // The dense acid layer under the solution, and the ring between them.
  layers: boolean;
  ring: boolean;
  // Grains of Devarda's alloy at the bottom.
  alloy: boolean;
  // Litmus paper at the mouth of the tube, and the lime water the gas is led into.
  litmus: 'red' | 'blue' | null;
  limewater: 'clear' | 'milky' | null;
  // The Bunsen flame, when the test is the flame test.
  flame: FlameHue;
  // Whether the tube is being warmed.
  warmed: boolean;
  words: string;
}

const solution: Record<Cation, Hue> = { nh4: 'colourless', na: 'colourless', k: 'colourless', ca: 'colourless', zn: 'colourless', al: 'colourless', pb: 'colourless', cu: 'cu', fe2: 'fe2', fe3: 'fe3' };
const hydroxide: Partial<Record<Cation, { hue: Hue; words: string }>> = {
  ca: { hue: 'white', words: 'A white, chalky precipitate has formed.' },
  pb: { hue: 'white', words: 'A white, chalky precipitate has formed.' },
  zn: { hue: 'white', words: 'A white gelatinous precipitate has formed.' },
  al: { hue: 'white', words: 'A white gelatinous precipitate has formed.' },
  cu: { hue: 'blue-ppt', words: 'A blue gelatinous precipitate has formed.' },
  fe2: { hue: 'green-ppt', words: 'A dirty-green gelatinous precipitate has formed.' },
  fe3: { hue: 'brown-ppt', words: 'A reddish-brown gelatinous precipitate has formed.' },
};
const looks: Record<string, string> = { colourless: 'a colourless solution', cu: 'a blue solution', fe2: 'a pale green solution', fe3: 'a yellow-brown solution' };

// What the tube looks like now.
export function look(s: Sample, test: Test, tube: Tube): Look {
  const c = s.cation;
  const a = s.anion;
  const base: Look = { liquid: solution[c], precipitate: null, gas: false, layers: false, ring: false, alloy: false, litmus: null, limewater: null,
    flame: 'none', warmed: false, words: `The test tube holds ${looks[solution[c]]}.` };
  const did = (x: Action) => tube.has(x);
  switch (test) {
    case 'naoh':
    case 'nh3': {
      const ammonia = test === 'nh3';
      if (!did('drops') && !did('excess')) return did('warm') ? { ...base, warmed: true, words: 'The solution is warm. Nothing else has changed.' } : base;
      const solid = hydroxide[c];
      let out: Look = base;
      // Calcium hydroxide is too soluble to come down with aqueous ammonia.
      if (!solid || (ammonia && c === 'ca')) out = { ...base, words: 'No precipitate has formed. The solution looks as it did.' };
      else if (!did('excess')) out = { ...base, precipitate: ammonia && c === 'cu' ? 'pale-blue-ppt' : solid.hue, words: ammonia && c === 'cu' ? 'A pale blue precipitate has formed.' : solid.words };
      else {
        // In excess: amphoteric hydroxides dissolve in NaOH(aq); zinc and copper(II) hydroxides dissolve in NH₃(aq).
        const dissolves = ammonia ? c === 'zn' || c === 'cu' : amphoteric(c);
        const sawIt = did('drops');
        if (!dissolves) out = { ...base, precipitate: solid.hue, words: sawIt ? 'With excess, the precipitate is still there: it does not dissolve.' : solid.words };
        else if (ammonia && c === 'cu') out = { ...base, liquid: 'deep-blue', words: sawIt ? 'The precipitate has dissolved to give a deep blue solution.' : 'The solution has turned deep blue.' };
        else out = { ...base, liquid: 'colourless', words: sawIt ? 'With excess, the precipitate has dissolved to give a colourless solution.'
          : 'The solution is clear and colourless. No precipitate can be seen.' };
      }
      if (ammonia) return out;
      if (!did('warm')) return did('litmus') ? { ...out, litmus: 'red', words: `${out.words} The litmus paper stays red.` } : out;
      const gas = c === 'nh4';
      const smell = gas ? 'On warming, a colourless gas with a pungent, choking smell is given off.' : 'On warming, no gas is given off.';
      const paper = !did('litmus') ? '' : gas ? ' It turns the moist red litmus paper blue.' : ' The litmus paper stays red.';
      // Copper(II) hydroxide loses water when warmed and turns to black copper(II) oxide.
      const black = out.precipitate === 'blue-ppt';
      return { ...out, precipitate: black ? 'black-ppt' : out.precipitate, warmed: true, gas, litmus: did('litmus') ? (gas ? 'blue' : 'red') : null,
        words: smell + (black ? ' The blue precipitate turns black.' : '') + paper };
    }
    case 'hcl': {
      if (!did('acid')) return did('limewater') ? { ...base, limewater: 'clear', words: 'No gas is coming off. The lime water stays clear.' } : base;
      // Lead(II) chloride is insoluble in the cold.
      if (c === 'pb') return { ...base, precipitate: 'white', words: 'A white precipitate has formed.' };
      const gas = a === 'co3';
      const water = !did('limewater') ? '' : gas ? ' The gas turns the lime water milky.' : ' The lime water stays clear.';
      return { ...base, gas, limewater: did('limewater') ? (gas ? 'milky' : 'clear') : null,
        words: (gas ? 'Effervescence: a colourless, odourless gas is given off.' : 'No effervescence. The solution looks as it did.') + water };
    }
    case 'bacl2': {
      if (!did('bacl2')) {
        if (!did('hcl')) return base;
        return a === 'co3' ? { ...base, gas: true, words: 'Effervescence: a colourless, odourless gas is given off.' } : { ...base, words: 'No visible change.' };
      }
      if (c === 'pb') return { ...base, precipitate: 'white', words: 'A white precipitate has formed.' };
      if (a === 'so4') return { ...base, precipitate: 'white', words: did('hcl') ? 'The white precipitate is still there: it does not dissolve in the acid.' : 'A white precipitate has formed.' };
      if (a === 'co3') {
        return did('hcl') ? { ...base, gas: true, words: 'The precipitate has dissolved with effervescence, leaving a clear solution.' }
          : { ...base, precipitate: 'white', words: 'A white precipitate has formed.' };
      }
      return { ...base, words: 'No precipitate has formed. The solution looks as it did.' };
    }
    case 'agno3': {
      const fizz = did('hno3') && a === 'co3';
      if (!did('agno3')) {
        if (did('hno3')) return fizz ? { ...base, gas: true, words: 'Effervescence as the acid is added.' } : { ...base, words: 'The acid has been added. No visible change.' };
        return base;
      }
      // Silver chloride comes down acidified or not; silver trioxocarbonate(IV) only when there is no acid to destroy the trioxocarbonate(IV).
      const solid = a === 'cl' || (a === 'co3' && !did('hno3'));
      if (!solid) return { ...base, words: 'No precipitate has formed. The solution looks as it did.' };
      return did('nh3') ? { ...base, liquid: c === 'cu' ? 'deep-blue' : base.liquid, words: 'In excess NH₃(aq) the precipitate has dissolved.' }
        : { ...base, precipitate: 'white', words: 'A white precipitate has formed.' };
    }
    case 'brown_ring': {
      if (!did('h2so4')) return did('feso4') ? { ...base, liquid: c === 'cu' || c === 'fe3' ? base.liquid : 'fe2', words: 'Iron(II) tetraoxosulphate(VI) solution has been added. The mixture is pale green.' } : base;
      const ring = a === 'no3' && (did('feso4') || c === 'fe2');
      return { ...base, liquid: did('feso4') && c !== 'cu' && c !== 'fe3' ? 'fe2' : base.liquid, layers: true, ring,
        words: ring ? 'The acid has sunk to the bottom. A brown ring has formed where the two liquids meet.' : 'The acid has sunk to the bottom as a separate layer. There is no brown ring.' };
    }
    case 'devarda': {
      const alkali = did('drops');
      const out: Look = { ...base, alloy: did('alloy'), precipitate: alkali && hydroxide[c] && !amphoteric(c) ? (hydroxide[c] as { hue: Hue }).hue : null };
      if (!did('warm')) {
        const added = [alkali ? 'NaOH(aq)' : '', did('alloy') ? 'Devarda’s alloy' : ''].filter(Boolean).join(' and ');
        const paper = did('litmus') ? ' The litmus paper stays red.' : '';
        return { ...out, litmus: did('litmus') ? 'red' : null, words: (added ? `${added} added. Nothing is seen in the cold.` : base.words) + paper };
      }
      const gas = alkali && (c === 'nh4' || (a === 'no3' && did('alloy')));
      const paper = !did('litmus') ? '' : gas ? ' It turns the moist red litmus paper blue.' : ' The litmus paper stays red.';
      return { ...out, warmed: true, gas, litmus: did('litmus') ? (gas ? 'blue' : 'red') : null,
        words: (gas ? 'On warming, a colourless gas with a pungent, choking smell is given off.' : 'On warming, no gas is given off.') + paper };
    }
    case 'flame': {
      if (!did('burn')) return { ...base, flame: 'plain', words: did('clean') ? 'The clean wire gives the flame no colour.' : 'The Bunsen flame is non-luminous. The wire has not been cleaned.' };
      // A wire that has not been cleaned carries sodium from whatever it touched last.
      if (!did('clean')) return { ...base, flame: 'yellow', words: 'The flame is golden-yellow.' };
      const colours: Partial<Record<Cation, { hue: FlameHue; words: string }>> = {
        na: { hue: 'yellow', words: 'The flame is golden-yellow.' }, k: { hue: 'lilac', words: 'The flame is lilac.' },
        ca: { hue: 'brick-red', words: 'The flame is brick-red.' }, cu: { hue: 'blue-green', words: 'The flame is blue-green.' },
      };
      const f = colours[c];
      return f ? { ...base, flame: f.hue, words: f.words } : { ...base, flame: 'plain', words: 'The flame keeps its own colour: no characteristic colour.' };
    }
  }
  return base;
}

// One row of the table: the sample and stage it records.
export interface Slot { row: number; sample: number; stage: Stage }

export function slotsOf(lab: SaltsLab): Slot[] {
  return (lab.rows ?? []).map((r, row) => ({ row, sample: r.sample, stage: r.stage }));
}

// The tests the table asks for, in the bench's order.
export function testsOf(lab: SaltsLab): Test[] {
  const asked = new Set((lab.rows ?? []).map((r) => testOf(r.stage)));
  return testOrder.filter((t) => asked.has(t));
}
