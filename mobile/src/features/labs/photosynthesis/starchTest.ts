// Copied from web/src/photosynthesis (same file name); keep the two in step.
// Testing a leaf for starch (docs/photosynthesis.md, "Testing a leaf for
// starch"), as a bench the learner works: destarch the plant, set up the
// experiment, leave it in the light, then test a leaf with boiling water,
// hot ethanol, warm water and iodine. No React. Nothing is random: what
// the iodine shows follows from the plant and from what the learner did,
// and so does every spoilt result.
//
// Three experiments, each with two regions of leaf to compare:
// - variegated: green parts and white parts (is chlorophyll needed?);
// - foil: a strip of aluminium foil across the leaf, both sides (light?);
// - co2: one leaf sealed in a flask with sodium hydroxide solution, which
//   absorbs carbon(IV) oxide, beside a control leaf in a flask of water
//   (carbon(IV) oxide?).

export type Experiment = 'variegated' | 'foil' | 'co2';
export const experiments: readonly { id: Experiment; name: string; question: string; regions: readonly [string, string] }[] = [
  { id: 'variegated', name: 'Variegated leaf', question: 'Is chlorophyll needed for photosynthesis?', regions: ['Green parts', 'White parts'] },
  { id: 'foil', name: 'Leaf under foil', question: 'Is light needed for photosynthesis?', regions: ['Uncovered part', 'Part under the foil'] },
  { id: 'co2', name: 'Leaf without CO₂', question: 'Is carbon(IV) oxide needed for photosynthesis?', regions: ['Leaf in the flask of water', 'Leaf in the flask of sodium hydroxide'] },
];

// What setting up means in each experiment. For the variegated leaf it is
// drawing the pattern: once the chlorophyll is taken out the leaf is pale
// all over, and the drawing is how the green parts are found again.
export const setupName: Record<Experiment, string> = {
  variegated: 'Mark a leaf and draw its pattern of green and white',
  foil: 'Fix a strip of aluminium foil across a leaf, on both sides',
  co2: 'Seal one leaf in a flask with sodium hydroxide solution, another in a flask with water',
};

export type Action =
  | 'destarch' | 'setup' | 'sunlight' | 'pick' | 'lightFlame' | 'boil' | 'flameOff' | 'ethanol' | 'rinse' | 'iodine';

export const actionName: Record<Action, string> = {
  destarch: 'Keep the plant in the dark for 48 hours',
  setup: 'Set up the experiment',
  sunlight: 'Leave the plant in bright light for 6 hours',
  pick: 'Pick the leaf',
  lightFlame: 'Light the Bunsen burner under the beaker of water',
  boil: 'Boil the leaf in water for 1 minute',
  flameOff: 'Turn off the Bunsen burner',
  ethanol: 'Put the leaf in a tube of ethanol, stood in the hot water',
  rinse: 'Dip the leaf in warm water',
  iodine: 'Spread the leaf on a white tile and add iodine solution',
};

// What each region holds, by the end.
export type Stain = 'blue-black' | 'brown';

export interface Bench {
  experiment: Experiment;
  // On the plant.
  destarched: boolean;
  setUp: boolean;
  litHours: number;
  picked: boolean;
  // At the bench.
  flame: boolean;
  waterHot: boolean;
  boiled: boolean;
  // How much chlorophyll is still in the leaf, 1 (all) to 0 (none).
  green: number;
  brittle: boolean;
  softened: boolean;
  // The iodine's result, once added: what each region shows.
  stained: readonly [Stain, Stain] | null;
  // Spoilt results and the safety slips the learner made, in their order.
  slips: Slip[];
  // What the learner has done, for the log.
  done: Action[];
}

export type Slip =
  | 'not-destarched' | 'not-set-up' | 'not-lit' | 'ethanol-on-flame' | 'not-boiled' | 'still-green' | 'cracked';

export const slipSays: Record<Slip, string> = {
  'not-destarched': 'The plant was not destarched, so the leaf still held starch made before the experiment began. A blue-black stain cannot show that the starch was made during it.',
  'not-set-up': 'The experiment was not set up before the plant went into the light, so there is nothing to compare.',
  // (For the variegated leaf, notSetUp below says it in that experiment's terms.)
  'not-lit': 'The plant was not left in the light after the experiment was set up, so no leaf has had the chance to make starch.',
  'ethanol-on-flame': 'Ethanol is flammable: its vapour catches fire from a naked flame. Turn the Bunsen burner off before ethanol comes near, and heat it only in the hot water.',
  'not-boiled': 'The leaf was not boiled first. Boiling kills the cells, stops the enzymes, and breaks the membranes so that ethanol and iodine can get in. Without it the chlorophyll came out slowly and the iodine stained the leaf in patches.',
  'still-green': 'The chlorophyll was still in the leaf when the iodine went on. Its green hides the colour of the iodine, so the result cannot be read clearly.',
  'cracked': 'Ethanol leaves the leaf hard and brittle. It was spread on the tile without softening in warm water, and it cracked.',
};

export function newBench(experiment: Experiment): Bench {
  return {
    experiment, destarched: false, setUp: false, litHours: 0, picked: false, flame: false, waterHot: false, boiled: false,
    green: 1, brittle: false, softened: false, stained: null, slips: [], done: [],
  };
}

// What the learner is told when the experiment was not set up.
export function notSetUp(e: Experiment): string {
  return e === 'variegated'
    ? 'The pattern of green and white was not drawn before the chlorophyll was taken out, so the parts that were green cannot be told apart now.'
    : slipSays['not-set-up'];
}

// Whether each region made starch in the light. The first region has
// everything; the second lacks the one thing being tested. A white part
// of a variegated leaf never has chlorophyll; the foil and the flask take
// light or CO₂ away only if they were put on before the light.
function madeStarch(b: Bench): readonly [boolean, boolean] {
  if (b.litHours <= 0) return [false, false];
  return [true, b.experiment === 'variegated' ? false : !b.setUp];
}

// Whether each region held starch before the experiment: any green part of
// a plant kept in the light, unless the plant was destarched. (A white
// part of a variegated leaf has no chlorophyll and made none.)
function oldStarch(b: Bench): readonly [boolean, boolean] {
  if (b.destarched) return [false, false];
  return [true, b.experiment !== 'variegated'];
}

// What the iodine shows on each region.
export function result(b: Bench): readonly [Stain, Stain] {
  const made = madeStarch(b);
  const old = oldStarch(b);
  const one = (i: 0 | 1): Stain => (made[i] || old[i] ? 'blue-black' : 'brown');
  return [one(0), one(1)];
}

// Which actions can be taken now. The order on the plant is fixed by time
// (the dark, the set-up, the light, then picking); at the bench the
// learner may do the steps in any order, and lives with the result.
export function canDo(b: Bench, a: Action): boolean {
  if (b.stained) return false;
  switch (a) {
    case 'destarch': return !b.destarched && !b.setUp && b.litHours === 0 && !b.picked;
    case 'setup': return !b.setUp && b.litHours === 0 && !b.picked;
    case 'sunlight': return b.litHours === 0 && !b.picked;
    case 'pick': return !b.picked;
    case 'lightFlame': return !b.flame;
    case 'boil': return b.picked && b.flame && !b.boiled;
    case 'flameOff': return b.flame;
    case 'ethanol': return b.picked && b.waterHot && b.green > 0;
    case 'rinse': return b.picked && b.waterHot;
    case 'iodine': return b.picked;
  }
}

// Doing an action. A slip is recorded where a real bench would spoil the
// result; putting ethanol near a lit flame is refused, as a teacher would.
export function act(b: Bench, a: Action): Bench {
  if (!canDo(b, a)) return b;
  const done = [...b.done, a];
  const slip = (s: Slip, slips = b.slips) => (slips.includes(s) ? slips : [...slips, s]);
  switch (a) {
    case 'destarch': return { ...b, destarched: true, done };
    case 'setup': return { ...b, setUp: true, done };
    case 'sunlight': return { ...b, litHours: 6, done };
    case 'pick': return { ...b, picked: true, done };
    case 'lightFlame': return { ...b, flame: true, waterHot: true, done };
    case 'flameOff': return { ...b, flame: false, done };
    case 'boil': return { ...b, boiled: true, done };
    case 'ethanol':
      // Refused: the learner is told why, and nothing else happens.
      if (b.flame) return { ...b, slips: slip('ethanol-on-flame'), done };
      // Ethanol takes the chlorophyll out of a boiled leaf in one go; an
      // unboiled one gives up only part of it, and slowly.
      return { ...b, green: b.boiled ? 0 : Math.max(0, b.green - 0.6), brittle: true, softened: false, done };
    case 'rinse': return { ...b, softened: true, done };
    case 'iodine': {
      let slips = b.slips;
      if (!b.destarched) slips = slip('not-destarched', slips);
      if (!b.setUp) slips = slip('not-set-up', slips);
      if (b.litHours === 0) slips = slip('not-lit', slips);
      if (!b.boiled) slips = slip('not-boiled', slips);
      if (b.green > 0) slips = slip('still-green', slips);
      if (b.brittle && !b.softened) slips = slip('cracked', slips);
      return { ...b, stained: result(b), slips, done };
    }
  }
}

// A fair test: every step done, in an order that gives a readable result,
// with no safety slip. Only then is the result evidence.
export const fair = (b: Bench): boolean => b.stained !== null && b.slips.length === 0;

// The conclusion the learner should draw from a fair test.
export const conclusion: Record<Experiment, string> = {
  variegated: 'Only the parts that had chlorophyll made starch: chlorophyll is needed for photosynthesis.',
  foil: 'Only the part that had light made starch: light is needed for photosynthesis.',
  co2: 'Only the leaf that had carbon(IV) oxide made starch: carbon(IV) oxide is needed for photosynthesis.',
};

// The conclusions offered to choose from, the right one among them.
export const conclusionChoices: readonly string[] = [
  conclusion.variegated,
  conclusion.foil,
  conclusion.co2,
  'Starch is made in every part of a leaf whatever the conditions.',
  'Iodine turns blue-black wherever there is glucose.',
];

// What each region looks like, in words, for a screen reader and the log.
export const stainSays: Record<Stain, string> = {
  'blue-black': 'blue-black (starch present)',
  brown: 'yellowish-brown, the colour of the iodine (no starch)',
};
