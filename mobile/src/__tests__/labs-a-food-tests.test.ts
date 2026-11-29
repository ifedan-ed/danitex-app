// Ported from web/src/labs/foodTests.test.ts (vitest to jest); the bench's
// logic is the website's own, copied into features/labs/bench.
import { foodTask } from '@/features/labs/bench/fixtures';
import { cleanTube, inference, inferences, look, observation, observations, slotsOf, tests, type FoodSample } from '@/features/labs/bench/foodTests';

const lab = foodTask().lab!.food_tests!;
const [starch, sugar, protein, oil] = lab.samples as [FoodSample, FoodSample, FoodSample, FoodSample];
const done = { first: true, second: true, heated: 1 };

describe('the food tests', () => {
  // The same words as internal/qbank/practical_lab_food.go.
  it('records the server’s words', () => {
    expect(observation('benedict', true)).toBe('Brick-red precipitate');
    expect(observation('iodine', false)).toBe('Stays yellowish-brown');
    expect(inference('sudan', true)).toBe('Fat present');
    expect(inference('biuret', false)).toBe('Protein absent');
    expect(Object.values(tests).map((t) => [t.positive, t.absent])).toEqual([
      ['Blue-black colour', 'Stays yellowish-brown'], ['Brick-red precipitate', 'Stays blue'],
      ['Violet colour', 'Stays blue'], ['Red-stained oil layer on top', 'No red oil layer']]);
    expect(observations).toHaveLength(7);
    expect(inferences).toHaveLength(8);
  });

  it('shows the sample as it is until a reagent goes in', () => {
    expect(look(starch, 'iodine', cleanTube())).toMatchObject({ hue: 'cloudy', words: 'The test tube holds a cloudy white suspension.' });
    expect(look(oil, 'sudan', cleanTube()).hue).toBe('oil');
  });

  it('turns iodine blue-black only with starch', () => {
    expect(look(starch, 'iodine', { ...cleanTube(), first: true }).hue).toBe('blue-black');
    for (const s of [sugar, protein, oil]) expect(look(s, 'iodine', { ...cleanTube(), first: true }).hue).toBe('iodine');
  });

  it('needs heat for Benedict’s test: blue in the cold, through green, yellow and orange to a brick-red precipitate', () => {
    const at = (heated: number) => look(sugar, 'benedict', { first: true, second: false, heated });
    expect(at(0).hue).toBe('blue');
    expect([0.2, 0.4, 0.7, 0.9].map((h) => at(h).hue)).toEqual(['blue', 'green', 'yellow', 'orange']);
    expect(at(1)).toMatchObject({ hue: 'brick-red', precipitate: true });
    // No reducing sugar: blue however long it is heated.
    expect(look(starch, 'benedict', done)).toMatchObject({ hue: 'blue', precipitate: false, words: 'After heating, the mixture is still blue.' });
  });

  it('needs the sodium hydroxide before the copper(II) tetraoxosulphate(VI) for the biuret test', () => {
    expect(look(protein, 'biuret', { first: true, second: false, heated: 0 }).hue).toBe('clear');
    expect(look(protein, 'biuret', done).hue).toBe('violet');
    expect(look(protein, 'biuret', { first: false, second: true, heated: 0 }).hue).toBe('pale-blue');
    expect(look(sugar, 'biuret', done).hue).toBe('blue');
  });

  it('floats a red layer on an oil with Sudan III, and none on the others', () => {
    expect(look(oil, 'sudan', done)).toMatchObject({ layer: true });
    expect(look(protein, 'sudan', done)).toMatchObject({ layer: false, hue: 'pink' });
  });

  it('knows which row of the table each test on each sample is recorded in', () => {
    const slots = slotsOf(lab);
    expect(slots).toHaveLength(lab.rows!.length);
    expect(slots[5]).toEqual({ row: 5, sample: 1, test: 'benedict' });
  });
});
