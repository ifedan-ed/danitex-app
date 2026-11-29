// Copied from web/src/photosynthesis (same file name); keep the two in step.
// The mastery check (docs/photosynthesis.md, "The mastery check"): WAEC-
// and NECO-style objective questions on photosynthesis, each with the
// reason for its answer. A check deals eight from the bank, in a fresh
// order with the options shuffled; mastery is all eight right in one go,
// as in the other virtual labs.

export interface Question {
  id: string;
  stem: string;
  // The options as written; the first is the right one. A check shuffles them.
  options: readonly [string, string, string, string];
  why: string;
}

export const bank: readonly Question[] = [
  {
    id: 'o2-source',
    stem: 'The oxygen given off during photosynthesis comes from',
    options: ['water', 'carbon(IV) oxide', 'glucose', 'chlorophyll'],
    why: 'Light energy splits water (photolysis): 2H₂O → 4H⁺ + 4e⁻ + O₂. When water labelled with the heavy oxygen isotope ¹⁸O was given to algae (Ruben and Kamen, 1941), the oxygen given off carried the label; labelled carbon(IV) oxide gave unlabelled oxygen.',
  },
  {
    id: 'light-stage-products',
    stem: 'Which of the following is NOT a product of the light-dependent stage of photosynthesis?',
    options: ['Glucose', 'Oxygen', 'ATP', 'Reduced NADP (NADPH)'],
    why: 'The light-dependent stage makes ATP and NADPH and gives off oxygen. Glucose is made later, in the light-independent stage (the Calvin cycle), using that ATP and NADPH.',
  },
  {
    id: 'stroma',
    stem: 'In which part of the chloroplast does the light-independent stage take place?',
    options: ['Stroma', 'Grana', 'Thylakoid membrane', 'Outer membrane'],
    why: 'The enzymes of the Calvin cycle are dissolved in the stroma, the fluid around the grana. The light-dependent stage takes place on the thylakoid membranes, which are stacked into grana.',
  },
  {
    id: 'grana',
    stem: 'Chlorophyll is found mainly in the',
    options: ['membranes of the thylakoids, stacked as grana', 'stroma of the chloroplast', 'cell sap of the vacuole', 'cell wall of the palisade cell'],
    why: 'Chlorophyll sits in the thylakoid membranes, and the stacks of thylakoids are the grana. Their great area of membrane holds a great deal of chlorophyll to absorb light.',
  },
  {
    id: 'destarch',
    stem: 'Before a leaf is tested for starch in an experiment on photosynthesis, the plant is kept in darkness for about 48 hours in order to',
    options: ['remove the starch already in its leaves', 'kill the cells of the leaves', 'remove the chlorophyll from the leaves', 'stop the plant losing water'],
    why: 'In the dark the plant cannot photosynthesise, so it uses up its starch or turns it into sugar and moves it out of the leaves. Any starch found at the end must then have been made during the experiment.',
  },
  {
    id: 'ethanol',
    stem: 'In testing a leaf for starch, the leaf is placed in hot ethanol in order to',
    options: ['remove the chlorophyll', 'soften the leaf', 'kill the cells and stop their enzymes', 'make the cell membranes permeable to iodine'],
    why: 'Chlorophyll dissolves in hot ethanol, leaving the leaf pale, so that the colour of the iodine can be seen. Killing the cells and making the membranes permeable is done by the boiling water before it; softening, by warm water after.',
  },
  {
    id: 'ethanol-safety',
    stem: 'Why is the ethanol heated in a water bath, with the flame turned off, and not directly over a Bunsen flame?',
    options: ['Ethanol is flammable', 'Ethanol boils at 100 °C', 'The flame would destroy the starch', 'Ethanol would turn the leaf blue-black'],
    why: 'Ethanol is flammable: its vapour catches fire from a naked flame. It boils at about 78 °C, so water just off the boil is hot enough to boil it safely.',
  },
  {
    id: 'variegated',
    stem: 'A destarched plant with variegated leaves was left in sunlight for six hours and a leaf was tested with iodine. The parts that had been white turned',
    options: ['yellowish-brown, the colour of iodine', 'blue-black', 'green', 'brick-red'],
    why: 'The white parts have no chlorophyll, so they made no starch and only show the colour of the iodine. The green parts turn blue-black. Conclusion: chlorophyll is necessary for photosynthesis.',
  },
  {
    id: 'green',
    stem: 'Most leaves appear green because chlorophyll',
    options: ['absorbs red and blue light and reflects or transmits green light', 'absorbs green light most strongly', 'gives out green light when it is lit', 'absorbs all the colours of light equally'],
    why: 'Chlorophyll absorbs strongly in the blue and the red and very little in the green. The green light is reflected or passes through the leaf, and that is what reaches our eyes.',
  },
  {
    id: 'plateau',
    stem: 'The rate of photosynthesis of a plant in ordinary air rises as the light gets brighter, then levels off. At the level part of the curve, the rate would be increased most by',
    options: ['raising the carbon(IV) oxide concentration', 'raising the light intensity further', 'cooling the plant to 5 °C', 'removing the oxygen from the air'],
    why: 'Once the curve levels off, light is no longer the limiting factor; in ordinary air (about 0.04% carbon(IV) oxide) the limiting factor is then carbon(IV) oxide. That is why some greenhouse growers raise it to about 0.1%.',
  },
  {
    id: 'dim-temperature',
    stem: 'In very dim light, raising the temperature from 20 °C to 30 °C has almost no effect on the rate of photosynthesis. This is because',
    options: ['light intensity is the limiting factor', 'the enzymes are denatured at 30 °C', 'carbon(IV) oxide is the limiting factor', 'the stomata close at 30 °C'],
    why: 'In dim light the light-dependent stage cannot supply ATP and NADPH any faster, whatever the temperature. Speeding up the enzymes of the Calvin cycle cannot help: light is the limiting factor.',
  },
  {
    id: 'too-hot',
    stem: 'The rate of photosynthesis falls sharply above about 40 °C because',
    options: ['the enzymes that control it are denatured', 'chlorophyll absorbs less light when hot', 'there is less carbon(IV) oxide in hot air', 'the leaf makes too much glucose'],
    why: 'Photosynthesis is controlled by enzymes. Up to the optimum they work faster as it warms; above it their shape is changed (denatured), and the rate falls steeply.',
  },
  {
    id: 'rubp',
    stem: 'In the light-independent stage, carbon(IV) oxide first combines with',
    options: ['ribulose bisphosphate, a five-carbon compound', 'glucose, a six-carbon sugar', 'reduced NADP', 'water'],
    why: 'Carbon(IV) oxide is fixed by joining ribulose bisphosphate (RuBP, 5 carbons); the 6-carbon product splits at once into two molecules of a 3-carbon compound, glycerate 3-phosphate (GP, also called phosphoglyceric acid, PGA).',
  },
  {
    id: 'equation',
    stem: 'Which of the following equations correctly summarises photosynthesis?',
    options: ['6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂', '6CO₂ + 6O₂ → C₆H₁₂O₆ + 6H₂O', 'C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O', '6CO₂ + 6H₂O → C₆H₁₂O₆ + 3O₂'],
    why: 'Carbon(IV) oxide and water, with light energy absorbed by chlorophyll, give glucose and oxygen; six of each balance it. The third equation is respiration, the reverse; the second and the fourth do not balance.',
  },
  {
    id: 'compensation',
    stem: 'The compensation point of a plant is the light intensity at which',
    options: ['the rate of photosynthesis equals the rate of respiration', 'photosynthesis stops', 'respiration stops', 'the plant makes the most starch'],
    why: 'At the compensation point the oxygen made by photosynthesis is all used in respiration, and the carbon(IV) oxide given out by respiration is all used in photosynthesis: no net exchange of gases. Below it the plant gives out carbon(IV) oxide overall.',
  },
  {
    id: 'not-needed',
    stem: 'Which of the following is NOT needed for photosynthesis to take place?',
    options: ['Oxygen', 'Light', 'Chlorophyll', 'Carbon(IV) oxide'],
    why: 'Light, chlorophyll, carbon(IV) oxide and water are needed (and a suitable temperature). Oxygen is a product of photosynthesis, not something it uses.',
  },
  {
    id: 'respiration',
    stem: 'The energy stored in glucose is released for use in the cells of a plant by',
    options: ['respiration', 'photosynthesis', 'transpiration', 'osmosis'],
    why: 'Respiration breaks glucose down and catches the energy in ATP: C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + energy. Photosynthesis stores energy; respiration releases it.',
  },
  {
    id: 'ten-percent',
    stem: 'In the food chain maize → grasshopper → lizard → snake, the maize holds 20 000 kJ of energy. If about 10% is passed on at each step, the energy reaching the snake is about',
    options: ['20 kJ', '200 kJ', '2 000 kJ', '2 kJ'],
    why: '20 000 kJ × 0.1 = 2 000 kJ in the grasshoppers, × 0.1 = 200 kJ in the lizards, × 0.1 = 20 kJ in the snake. The rest is mostly lost as heat in respiration at each level.',
  },
  {
    id: 'lost',
    stem: 'Most of the energy that passes into a grasshopper is not passed on to the lizard that eats it, because most of it',
    options: ['is used in respiration and lost as heat', 'is turned back into sunlight', 'is stored as starch', 'is passed to the producers'],
    why: 'The grasshopper respires to move, grow and stay alive, and that energy ends as heat. Some more is lost in faeces and in parts not eaten. Energy flows one way along a chain; it is not recycled.',
  },
  {
    id: 'magnesium',
    stem: 'A maize crop has leaves that are turning yellow between the veins. The mineral element most likely to be in short supply is',
    options: ['magnesium', 'calcium', 'sodium', 'iodine'],
    why: 'Magnesium is part of the chlorophyll molecule. Without it the leaf cannot make chlorophyll and turns yellow (chlorosis), first between the veins of the older leaves; nitrogen shortage also yellows leaves.',
  },
];

export const perCheck = 8;

export interface Dealt {
  id: string;
  stem: string;
  // The options in the order shown, and which of them is right.
  options: string[];
  answer: number;
  why: string;
}

// A small seeded generator, so a check is the same for a given seed (the
// tests and the Playwright spec hand one in).
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(xs: readonly T[], random: () => number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

// Deal a check: `count` questions from the bank, each with its options shuffled.
export function deal(seed: number, count = perCheck): Dealt[] {
  const random = seeded(seed);
  return shuffle(bank, random).slice(0, count).map((q) => {
    const order = shuffle([0, 1, 2, 3], random);
    return { id: q.id, stem: q.stem, options: order.map((i) => q.options[i]!), answer: order.indexOf(0), why: q.why };
  });
}

// The letter WAEC prints before each option.
export const letter = (i: number): string => 'ABCD'[i] ?? '?';

// How a check went: the misses and whether it is mastery (all right).
export function mark(dealt: readonly Dealt[], chosen: readonly (number | null)[]) {
  const right = dealt.filter((q, i) => chosen[i] === q.answer).length;
  return { right, total: dealt.length, mastered: right === dealt.length };
}
