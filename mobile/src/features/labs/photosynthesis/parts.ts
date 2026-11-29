// Copied from web/src/photosynthesis/parts.ts (the journey's eight stops,
// in order, and what the learner does at each to finish it); keep the two
// in step. The website's paths are replaced by the app's routes.

export const parts = [
  { id: 'leaf', name: 'Into the leaf', summary: 'Zoom from a leaf in the sun to a palisade cell and into a chloroplast: grana, thylakoids and stroma.', goal: 'Zoom all the way into a chloroplast.' },
  { id: 'colour', name: 'Why leaves are green', summary: 'Change the colour of the light and see how much chlorophyll absorbs, and how fast the pondweed works.', goal: 'Shine red, blue and green light on the leaf.' },
  { id: 'light-stage', name: 'The light-dependent stage', summary: 'Drive the thylakoid yourself: light splits water, oxygen leaves, ATP and NADPH are made.', goal: 'Make enough ATP and NADPH for one glucose.' },
  { id: 'calvin', name: 'The Calvin cycle', summary: 'Fix carbon(IV) oxide one molecule at a time, with the ATP and NADPH, until a glucose is made.', goal: 'Make a glucose, then see what darkness does.' },
  { id: 'limits', name: 'Limiting factors', summary: 'Light, carbon(IV) oxide and temperature on sliders, with the rate drawn live: the plateau, and what limits it.', goal: 'Find a condition where each of the three is limiting.' },
  { id: 'energy', name: 'Where the energy goes', summary: 'Glucose to starch, sucrose and new cells, respired for ATP, and passed along a food chain about a tenth at a time.', goal: 'Follow glucose down all four paths.' },
  { id: 'starch-test', name: 'Testing a leaf for starch', summary: 'Destarch a plant, set up the experiment, then boil, decolourise and add iodine, safely and in the right order.', goal: 'Get a fair result and draw the right conclusion.' },
  { id: 'check', name: 'Mastery check', summary: 'Eight WAEC-style questions, every one explained. Mastery is all eight right in one go.', goal: 'Get all eight right.' },
] as const;

export type PartId = (typeof parts)[number]['id'];

export const photosynthesisRoute = "/learn/labs/photosynthesis";
export const partRoute = (id: PartId) => `${photosynthesisRoute}/${id}`;
export const partOf = (id: string | undefined) => parts.find((p) => p.id === id);
export const partIndex = (id: PartId) => parts.findIndex((p) => p.id === id);

/** A stop is done when its goal has been reached once; the check when it is mastered. */
export function partDone(id: PartId, p: { rounds: number; mastered: string | null } | undefined): boolean {
  return id === "check" ? !!p?.mastered : !!p?.rounds;
}
