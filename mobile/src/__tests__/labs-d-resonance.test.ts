import { resonanceTask } from '@/features/labs/bench/fixtures';
import { amplitude, atPeak, endCorrection, forksOf, heard, isFaint, isShort, loudness, resonanceLength, resonancesOf, resonanceWidth, response, returned,
  sideOf, soundSpeed, topMark } from '@/features/labs/bench/resonance';

// The resonance tube's rules on the phone, ported from
// web/src/labs/resonance.test.ts (vitest to jest) with the same numbers as
// internal/qbank/practical_lab_resonance_test.go: the bench in the browser
// and the server's rules must agree.

describe('the resonance tube', () => {
  const lab = resonanceTask().lab!.resonance_tube!;

  it('resonates where the server says: l = (2n − 1)V/(4f) − c, V = 331 + 0.6θ, c = 0.3d', () => {
    expect(soundSpeed(28)).toBeCloseTo(347.8, 12);
    expect(endCorrection(3)).toBeCloseTo(0.9, 12);
    expect(resonanceLength(lab, 256)).toBeCloseTo(34780 / 1024 - 0.9, 12);
    expect(resonanceLength(lab, 512)).toBeCloseTo(34780 / 2048 - 0.9, 12);
    expect(resonanceLength(lab, 512, 2)).toBeCloseTo((3 * 34780) / 2048 - 0.9, 12);
    expect(resonanceWidth(lab, 256)).toBeCloseTo(34780 / (1024 * 30), 12);
    // The tube's 65 cm reaches the second resonance of the two highest forks only.
    expect(resonancesOf(lab, 384)).toHaveLength(1);
    expect(resonancesOf(lab, 426.7)).toHaveLength(2);
    expect(resonancesOf(lab, 512)).toHaveLength(2);
  });

  it('answers the fork most at each resonance, falling to half a width apart: the quality factor', () => {
    for (const f of [256, 384, 512]) {
      const at = resonanceLength(lab, f);
      const w = resonanceWidth(lab, f);
      expect(response(lab, f, at)).toBeCloseTo(1, 9);
      expect(response(lab, f, at - w / 2)).toBeCloseTo(0.5, 2);
      expect(response(lab, f, at + w / 2)).toBeCloseTo(0.5, 2);
      // Halfway between resonances it hardly answers at all.
      expect(response(lab, f, at + (34780 / (4 * f)))).toBeLessThan(0.001);
    }
    expect(response(lab, 512, resonanceLength(lab, 512, 2))).toBeCloseTo(1, 9);
    expect(returned(30)).toBeGreaterThan(0.94);
    expect(returned(30)).toBeLessThan(0.96);
  });

  it('is loudest just after a strike and dies away: too faint to judge after about nine seconds', () => {
    const at = resonanceLength(lab, 320);
    expect(loudness(lab, 320, at, 0)).toBeCloseTo(10, 9);
    expect(loudness(lab, 320, at, 8)).toBeCloseTo(10 * Math.exp(-2), 9);
    expect(loudness(lab, 320, at, null)).toBe(0);
    // Off resonance only the fork's own faint sound.
    expect(loudness(lab, 320, at + 5, 0)).toBeLessThan(0.5);
    expect(amplitude(lab, 8)).toBeCloseTo(Math.exp(-1), 12);
    expect(isFaint(lab, 9.1)).toBe(false);
    expect(isFaint(lab, 9.3)).toBe(true);
    expect(isFaint(lab, null)).toBe(true);
  });

  it('finds a millimetre at the peak of every fork, and tells the first from the second', () => {
    for (const f of [256, 288, 320, 384, 426.7, 512]) {
      const mm = Math.round(resonanceLength(lab, f) * 10) / 10;
      expect(atPeak(lab, f, mm)).toBe(1);
      // At half loudness past it, not at the peak.
      expect(atPeak(lab, f, resonanceLength(lab, f) + resonanceWidth(lab, f) / 2)).toBeNull();
    }
    expect(atPeak(lab, 512, Math.round(resonanceLength(lab, 512, 2) * 10) / 10)).toBe(2);
    const at = resonanceLength(lab, 256);
    const w = resonanceWidth(lab, 256);
    expect([sideOf(lab, 256, at - w), sideOf(lab, 256, at), sideOf(lab, 256, at + w)]).toEqual(['below', 'peak', 'above']);
    expect(isShort(lab, 256, at - 3.5 * w)).toBe(true);
    expect(isShort(lab, 256, at - 2.5 * w)).toBe(false);
  });

  it('stands the tube l above the water on the rule, reads its forks from the table, and never says where the peak is', () => {
    expect(topMark(lab, 33.1)).toBeCloseTo(45.5, 12);
    expect(forksOf(resonanceTask(), lab).map((x) => x.f)).toEqual([256, 288, 320, 384, 426.7, 512]);
    expect(heard(lab, 256, 33.1, null)).toBe('The fork is silent: strike it.');
    expect(heard(lab, 256, 33.1, 0)).toBe('The column resonates loudly.');
    expect(heard(lab, 256, 40, 0)).toBe('The fork hums over the tube.');
    expect(heard(lab, 256, 33.1, 12)).toBe('The fork has faded: strike it again.');
  });
});
