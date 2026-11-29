// Ported from web/src/labs/osmosis.test.ts (vitest to jest); the bench's
// logic is the website's own, copied into features/labs/bench.
import { osmosisTask } from '@/features/labs/bench/fixtures';
import { balance, blot, immerse, mass, newStrips, swell, takeOut, wait, weigh } from '@/features/labs/bench/osmosis';

const lab = osmosisTask().lab!.osmosis!;
const facts = { initial_g: 5.48, final_g: 5.21 };

describe('the osmosis bench', () => {
  // The same numbers as internal/qbank/practical_labs2_test.go.
  it('weighs a strip as the server says it weighs', () => {
    expect(mass(lab, facts, { place: 'balance', soaked: 0, blotted: false })).toBe(5.48);
    expect(mass(lab, facts, { place: 'balance', soaked: 30, blotted: true })).toBe(5.21);
    expect(mass(lab, facts, { place: 'balance', soaked: 30, blotted: false })).toBe(5.33);
    expect(mass(lab, facts, { place: 'balance', soaked: 15, blotted: true })).toBe(5.35);
    expect(mass(lab, facts, { place: 'balance', soaked: 90, blotted: true })).toBe(5.21);
  });

  it('follows a strip from the tile to the balance, the beaker, the filter paper and the balance again', () => {
    let s = newStrips(lab);
    expect(balance(lab, s)).toBe(0);
    s = weigh(s, 0);
    expect(balance(lab, s)).toBe(5.42);
    // The pan holds one strip.
    s = weigh(s, 1);
    expect(s[0]?.place).toBe('tile');
    expect(balance(lab, s)).toBe(5.48);
    s = immerse(immerse(s, 0), 1);
    expect(balance(lab, s)).toBe(0);
    s = wait(s, lab.minutes);
    expect(s.map((x) => x.soaked)).toEqual([30, 30, 0]);
    // Wet from the beaker: heavier until it is blotted.
    s = weigh(takeOut(s, 0), 0);
    expect(s[0]?.blotted).toBe(false);
    expect(balance(lab, s)).toBe(6.13);
    s = blot(s, 0);
    expect(balance(lab, s)).toBe(6.01);
    s = weigh(blot(takeOut(s, 1), 1), 1);
    expect(balance(lab, s)).toBe(5.21);
  });

  it('leaves a strip unchanged that was never left in its solution', () => {
    let s = immerse(newStrips(lab), 2);
    s = weigh(takeOut(s, 2), 2);
    expect(s[2]?.blotted).toBe(true);
    expect(balance(lab, s)).toBe(5.44);
  });

  it('knows a turgid strip from a flaccid one', () => {
    expect(swell(lab, lab.strips![0]!, { place: 'tile', soaked: 30, blotted: true })).toBeGreaterThan(0.1);
    expect(swell(lab, lab.strips![2]!, { place: 'tile', soaked: 30, blotted: true })).toBeLessThan(-0.15);
    expect(swell(lab, lab.strips![2]!, { place: 'tile', soaked: 0, blotted: true })).toBeCloseTo(0, 12);
  });
});
