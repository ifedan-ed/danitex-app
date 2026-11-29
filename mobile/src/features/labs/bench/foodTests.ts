// Copied from web/src/labs/foodTests.ts; keep the two in step.
// The food tests' rules, apart from React (docs/labs-and-atlas.md): what
// each test finds, what is seen in the test tube at every stage, and the
// words recorded. The words are the server's too (qbank.FoodObservation,
// FoodInference); the tests hold the two together. Nothing is random: a
// wrong result comes from a step left out (Benedict's solution not heated,
// the sodium hydroxide forgotten) or from a wrong inference.

import type { Practical as PublicPractical } from '@/api/prep';

export type FoodTestsLab = NonNullable<NonNullable<PublicPractical['lab']>['food_tests']>;
export type FoodSample = NonNullable<FoodTestsLab['samples']>[number];
export type Test = 'iodine' | 'benedict' | 'biuret' | 'sudan';

interface TestFacts {
  name: string;
  // The name inside a sentence ("the biuret test").
  phrase: string;
  // The food substance it finds: its key in a sample's `contains`, and its name.
  finds: string;
  substance: string;
  positive: string;
  absent: string;
}

export const tests: Record<Test, TestFacts> = {
  iodine: { name: 'Iodine test', phrase: 'iodine test', finds: 'starch', substance: 'Starch', positive: 'Blue-black colour', absent: 'Stays yellowish-brown' },
  benedict: { name: 'Benedict’s test', phrase: 'Benedict’s test', finds: 'reducing_sugar', substance: 'Reducing sugar', positive: 'Brick-red precipitate', absent: 'Stays blue' },
  biuret: { name: 'Biuret test', phrase: 'biuret test', finds: 'protein', substance: 'Protein', positive: 'Violet colour', absent: 'Stays blue' },
  sudan: { name: 'Sudan III test', phrase: 'Sudan III test', finds: 'fat', substance: 'Fat', positive: 'Red-stained oil layer on top', absent: 'No red oil layer' },
};
export const testOrder: readonly Test[] = ['iodine', 'benedict', 'biuret', 'sudan'];

export const has = (s: FoodSample, test: Test): boolean => (s.contains ?? []).includes(tests[test].finds);
export const observation = (test: Test, present: boolean): string => (present ? tests[test].positive : tests[test].absent);
export const inference = (test: Test, present: boolean): string => `${tests[test].substance} ${present ? 'present' : 'absent'}`;

// Everything a learner may say they saw, and may infer: each once.
export const observations: string[] = [...new Set(testOrder.flatMap((t) => [tests[t].positive, tests[t].absent]))];
export const inferences: string[] = testOrder.flatMap((t) => [inference(t, true), inference(t, false)]);

// How long the tube is in the boiling water bath, in the lab's minutes,
// and how many real seconds that takes on the screen.
export const bathMinutes = 3;
export const bathSeconds = 6;

// One portion of a sample in a clean test tube, and what has been done to
// it. `first` is the first reagent of the test (iodine, Benedict's
// solution, sodium hydroxide, Sudan III with water); `second` is the
// biuret test's copper(II) tetraoxosulphate(VI); `heated` is how much of
// its time in the water bath it has had, 0 to 1.
export interface Tube { first: boolean; second: boolean; heated: number }
export const cleanTube = (): Tube => ({ first: false, second: false, heated: 0 });

// The colours a tube's contents can be drawn in.
export type Hue = 'clear' | 'cloudy' | 'oil' | 'iodine' | 'blue-black' | 'blue' | 'pale-blue' | 'green' | 'yellow' | 'orange' | 'brick-red' | 'violet' | 'pink';

export interface Look {
  hue: Hue;
  // A red-stained oil layer floating on top (Sudan III with an oil).
  layer: boolean;
  // A precipitate settling at the bottom (Benedict's, fully heated).
  precipitate: boolean;
  // What is seen, in words.
  words: string;
}

const plain: Record<string, string> = {
  clear: 'a clear, colourless liquid', cloudy: 'a cloudy white suspension', oil: 'a pale yellow oil',
};

// What the tube looks like now.
export function look(sample: FoodSample, test: Test, tube: Tube): Look {
  const present = has(sample, test);
  const base = { hue: sample.look as Hue, layer: false, precipitate: false };
  if (!tube.first && !tube.second) return { ...base, words: `The test tube holds ${plain[sample.look] ?? 'the sample'}.` };
  switch (test) {
    case 'iodine':
      return present ? { ...base, hue: 'blue-black', words: 'The mixture has turned blue-black.' }
        : { ...base, hue: 'iodine', words: 'The mixture is yellowish-brown, the colour of the iodine solution.' };
    case 'benedict': {
      if (!present || tube.heated <= 0) {
        return { ...base, hue: 'blue', words: tube.heated >= 1 ? 'After heating, the mixture is still blue.' : 'The mixture is blue, the colour of Benedict’s solution.' };
      }
      if (tube.heated < 0.3) return { ...base, hue: 'blue', words: 'The mixture is blue and warming up.' };
      if (tube.heated < 0.55) return { ...base, hue: 'green', words: 'The mixture is turning green.' };
      if (tube.heated < 0.8) return { ...base, hue: 'yellow', words: 'The mixture is turning yellow.' };
      if (tube.heated < 1) return { ...base, hue: 'orange', words: 'The mixture is turning orange.' };
      return { ...base, hue: 'brick-red', precipitate: true, words: 'A brick-red precipitate has formed.' };
    }
    case 'biuret':
      // Copper(II) tetraoxosulphate(VI) alone, with no alkali, is only its own pale blue.
      if (!tube.second) return { ...base, words: 'Sodium hydroxide solution has been added. The mixture looks as it did before.' };
      if (!tube.first) return { ...base, hue: 'pale-blue', words: 'The mixture is pale blue.' };
      return present ? { ...base, hue: 'violet', words: 'The mixture has turned violet.' } : { ...base, hue: 'blue', words: 'The mixture is blue.' };
    case 'sudan':
      return present ? { ...base, hue: 'clear', layer: true, words: 'A red-stained layer of oil floats on top of the water.' }
        : { ...base, hue: 'pink', words: 'The red dye is spread evenly through the liquid. No layer separates.' };
  }
  return { ...base, words: '' };
}

// One row of the table: the sample and test it records.
export interface Slot { row: number; sample: number; test: Test }

export function slotsOf(lab: FoodTestsLab): Slot[] {
  return (lab.rows ?? []).map((r, row) => ({ row, sample: r.sample, test: r.test as Test }));
}
