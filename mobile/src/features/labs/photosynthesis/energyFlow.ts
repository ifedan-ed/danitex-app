// Copied from web/src/photosynthesis (same file name); keep the two in step.
// Where the energy goes next (docs/photosynthesis.md, "Where the energy
// goes"): the energy passed along a food chain, about a tenth at each
// step, and the four things a leaf's glucose becomes. No React.

// Of the sunlight falling on a crop, about 1% ends up in new plant
// material (the rest is reflected, passes through, warms the leaf or
// evaporates water). The figures here start from a round number.
export const sunlightKJ = 1_000_000;
export const capturedShare = 0.01;
// The share passed from one feeding level to the next: about 10%.
export const usualEfficiency = 0.1;
export const efficiencyRange = { min: 0.05, max: 0.2, step: 0.01 };

// A food chain from a Nigerian farm, as WAEC papers draw them.
export const chain = [
  { id: 'maize', name: 'Maize', level: 'Producer' },
  { id: 'grasshopper', name: 'Grasshopper', level: 'Primary consumer' },
  { id: 'lizard', name: 'Agama lizard', level: 'Secondary consumer' },
  { id: 'snake', name: 'Snake', level: 'Tertiary consumer' },
  { id: 'hawk', name: 'Hawk', level: 'Quaternary consumer' },
] as const;

// The energy at each level of the chain, in kJ, when the producer holds
// `producer` kJ and each step passes on `efficiency` of it.
export function energies(producer: number, efficiency: number, levels: number = chain.length): number[] {
  return Array.from({ length: levels }, (_, i) => producer * efficiency ** i);
}

// Where the rest goes at each step: the reasons, not invented percentages.
export const losses = [
  { id: 'respiration', name: 'Respiration', says: 'Most is used in respiration to keep the animal alive, moving and warm, and leaves as heat.' },
  { id: 'uneaten', name: 'Not eaten', says: 'Roots, bones, hair and shells are not eaten; they go to the decomposers.' },
  { id: 'egested', name: 'Not digested', says: 'Some of what is eaten is not digested and leaves as faeces.' },
  { id: 'excreted', name: 'Excreted', says: 'A little leaves in urea and other wastes.' },
] as const;

// Feeding people directly or through animals: the energy from the same
// field reaching people who eat the maize, or eat cattle fed on it.
export function oneStepOrTwo(producer: number, efficiency = usualEfficiency) {
  return { eatPlants: producer * efficiency, eatAnimals: producer * efficiency * efficiency };
}

// What a leaf's glucose becomes: four paths the learner follows.
export const fates = [
  {
    id: 'store', name: 'Stored as starch',
    says: 'Glucose is turned into starch in the chloroplasts by day. Starch is insoluble, so it does not draw water into the cells by osmosis, and it packs into small grains. At night it is turned back into sugar and carried away.',
    farm: 'Cassava, yam and cocoyam store starch in their roots and tubers; maize, rice and sorghum in their grains.',
  },
  {
    id: 'move', name: 'Carried as sucrose',
    says: 'Sugar leaves the leaf as sucrose, through the phloem, to the parts that are growing or storing food: the roots, the shoot tips, the fruits and the seeds.',
    farm: 'Sugar cane stores sucrose in its stem: that is where sugar comes from.',
  },
  {
    id: 'build', name: 'Built into the plant',
    says: 'Glucose is joined into cellulose for new cell walls. With nitrates (and sulphates) from the soil it makes amino acids and proteins; it also makes fats and oils, and chlorophyll itself, which needs magnesium and nitrogen.',
    farm: 'Groundnut, oil palm and soya bean store oils and proteins in their seeds. A crop short of nitrogen or magnesium turns yellow (chlorosis).',
  },
  {
    id: 'burn', name: 'Respired for energy',
    says: 'In every living cell, day and night, glucose is respired: C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + energy. The energy is caught in ATP (38 ATP for each glucose in the usual textbook count; measurements today put it nearer 30) and used for active transport, growth and making new molecules.',
    farm: 'A crop respires all night, so very warm nights use up more of the sugar it made by day.',
  },
] as const;
export type FateId = (typeof fates)[number]['id'];

// Thousands written the British way: 10 000 kJ.
export function kj(v: number): string {
  if (v >= 1) return `${Math.round(v).toLocaleString('en-GB').replace(/,/g, ' ')} kJ`;
  return `${v.toFixed(v >= 0.1 ? 1 : 2)} kJ`;
}
