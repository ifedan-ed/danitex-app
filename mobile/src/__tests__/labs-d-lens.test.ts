import { lensTask } from '@/features/labs/bench/fixtures';
import { blurCm, distancesOf, eyeBlurCm, imageDistance, lensMark, looksSharp, onScreen, screenLimits, sharpRange, sideOf } from '@/features/labs/bench/lens';

// The physics benches' rules on the phone, ported from
// web/src/labs/lens.test.ts (vitest to jest) with the same numbers as
// internal/qbank/practical_physlabs_test.go: the phone, the website and
// the server must agree.

describe('the converging lens', () => {
  const lab = lensTask().lab!.lens!;

  it('forms the image where the server says (1/v = 1/f − 1/u)', () => {
    expect(imageDistance(15, 20)).toBeCloseTo(60, 12);
    expect(imageDistance(15, 30)).toBeCloseTo(30, 12);
    expect(imageDistance(15, 50)).toBeCloseTo(21.428571428571427, 12);
    expect(imageDistance(15, 18)).toBeCloseTo(90, 12);
    expect(imageDistance(15, 15)).toBe(Infinity);
    expect(imageDistance(15, 10)).toBeLessThan(0);
  });

  it('looks sharp over a range about the image, wider for a further image, and blurs either side of it', () => {
    const [lo, hi] = sharpRange(lab, 20);
    // ±0.05 × 60 / 4 = ±0.75 cm about v = 60 cm.
    expect(lo).toBeCloseTo(59.25, 9);
    expect(hi).toBeCloseTo(60.75, 9);
    const [lo50, hi50] = sharpRange(lab, 50);
    expect(hi50 - lo50).toBeCloseTo(0.5357, 3);
    expect(looksSharp(blurCm(lab, 20, 60))).toBe(true);
    expect(looksSharp(blurCm(lab, 20, 60.7))).toBe(true);
    expect(looksSharp(blurCm(lab, 20, 61))).toBe(false);
    expect(blurCm(lab, 20, 61)).toBeCloseTo((4 * 1) / 60, 12);
    // The blur is the same either side: the middle of the range is the image.
    expect(blurCm(lab, 20, 58)).toBeCloseTo(blurCm(lab, 20, 62), 12);
    expect(sideOf(lab, 20, 58)).toBe('near');
    expect(sideOf(lab, 20, 60.2)).toBe('sharp');
    expect(sideOf(lab, 20, 62)).toBe('far');
  });

  it('draws the blur the eye forgives as none, an inverted image v/u as high, dimmer the larger it is', () => {
    const sharp = onScreen(lab, 20, 60.5);
    expect(sharp.extraBlurCm).toBe(0);
    expect(sharp.heightCm).toBeCloseTo(2 * 60.5 / 20, 9);
    expect(onScreen(lab, 20, 64).extraBlurCm).toBeCloseTo(4 * 4 / 60 - eyeBlurCm, 9);
    expect(onScreen(lab, 50, 21.4).brightness).toBe(1);
    expect(onScreen(lab, 20, 60).brightness).toBeLessThan(1);
    // Inside f no image forms: a wide faint patch.
    expect(onScreen(lab, 10, 30).image).toBe(false);
  });

  it('places the lens u from the cross-wire and keeps the screen on the bench beyond it', () => {
    const d = distancesOf(lensTask(), lab);
    expect(d.map((x) => x.u)).toEqual([20, 25, 30, 40, 50]);
    expect(d[3]?.row).toBe(3);
    expect(lensMark(lab, 20)).toBe(30);
    expect(screenLimits(lab, 20)).toEqual([33, 99]);
    // Every image of the practical lands on the bench.
    for (const x of d) expect(lensMark(lab, x.u) + imageDistance(15, x.u)).toBeLessThan(99);
  });
});
