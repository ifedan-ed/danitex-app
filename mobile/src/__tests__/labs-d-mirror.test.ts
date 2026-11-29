import { mirrorTask } from '@/features/labs/bench/fixtures';
import {
  distancesOf, eyeLimit, fullSway, imageDistance, inSight, movePin, noParallax, objectMark, parting, pinLimits, rimMark, sagitta, says, seen,
  sideOf, swayLimit, view,
} from '@/features/labs/bench/mirror';

// The concave mirror's rules on the phone, ported from
// web/src/labs/mirror.test.ts (vitest to jest) with the same numbers as
// internal/qbank/practical_lab_mirror_test.go: the phone, the website and
// the server must agree.

describe('the concave mirror by no parallax', () => {
  const lab = mirrorTask().lab!.concave_mirror!;

  it('forms the image where the server says (1/u + 1/v = 1/f), and puts the pole a sagitta behind the rim', () => {
    expect(imageDistance(15, 20)).toBeCloseTo(60, 12);
    expect(imageDistance(15, 30)).toBeCloseTo(30, 12);
    expect(imageDistance(15, 50)).toBeCloseTo(21.428571428571427, 12);
    expect(imageDistance(15, 15)).toBe(Infinity);
    expect(imageDistance(15, 10)).toBeLessThan(0);
    expect(sagitta(30, 10)).toBeCloseTo(0.41960108450192024, 12);
    expect(rimMark(lab)).toBeCloseTo(5.4196, 4);
    expect(swayLimit(10, 95, 60)).toBeCloseTo(2.9166666666666665, 12);
  });

  it('parts two tips by h × separation ÷ (product of their distances from the eye), the nearer moving against the head', () => {
    // Head 2 cm right; the pin 8 cm from the pole (87 cm from the eye), the image 60 cm out (35 cm from it).
    expect(parting(lab, 2, 8, 60)).toBeCloseTo((2 * (60 - 8)) / (87 * 35), 12);
    // The pin further from the eye than the image moves with the head (to the right); nearer, against it.
    expect(parting(lab, 2, 8, 60)).toBeGreaterThan(0);
    expect(parting(lab, 2, 62, 60)).toBeLessThan(0);
    // On the axis every tip lines up, whatever its distance.
    expect(parting(lab, 0, 8, 60)).toBe(0);
    expect(seen(eyeLimit * 0.99)).toBe(0);
    expect(seen(eyeLimit * 1.01)).toBeCloseTo(eyeLimit * 1.01, 12);
  });

  it('keeps pin and image together over a range about the image, narrower the further the head moves', () => {
    // u = 20: the head can go only 2.92 cm before the image slides off the mirror.
    expect(fullSway(lab, 20)).toBeCloseTo(2.9166666666666665, 12);
    expect(fullSway(lab, 25)).toBe(5);
    const [lo, hi] = noParallax(lab, 20, fullSway(lab, 20));
    expect(lo).toBeCloseTo(64.754, 3);
    expect(hi).toBeCloseTo(65.243, 3);
    const [lo50, hi50] = noParallax(lab, 50, 5);
    expect(lo50).toBeCloseTo(25.793, 3);
    expect(hi50).toBeCloseTo(27.053, 3);
    // Its middle is the image to well under a millimetre.
    expect(Math.abs((lo50 + hi50) / 2 - objectMark(lab, imageDistance(15, 50)))).toBeLessThan(0.01);
    // With the head moved only a centimetre the range is five times as wide.
    const [lo1, hi1] = noParallax(lab, 50, 1);
    expect(hi1 - lo1).toBeGreaterThan(5 * (hi50 - lo50) * 0.95);
    expect(sideOf(lab, 50, 25.7)).toBe('near');
    expect(sideOf(lab, 50, 26.4)).toBe('in');
    expect(sideOf(lab, 50, 27.1)).toBe('far');
  });

  it('loses the image off the mirror past the sway limit, and slides the mirror’s disc across the view as the head moves', () => {
    expect(inSight(lab, 20, 2.9)).toBe(true);
    expect(inSight(lab, 20, 3.0)).toBe(false);
    expect(inSight(lab, 20, -3.0)).toBe(false);
    const v = view(lab, 20, 65, 2);
    expect(v.disc.x).toBeCloseTo((2 * 60) / (95 * 35), 12);
    expect(v.disc.r).toBeCloseTo(5 / 95, 12);
    expect(v.pin.x).toBe(0);
    // The image is magnified v/u = 3 and inverted: three times the pin's thickness at its distance.
    expect(v.image.width).toBeCloseTo((0.06 * 3) / 35, 12);
    expect(says(lab, 20, 65, 2)).toBe('The tip of I is on the tip of the image.');
    expect(says(lab, 20, 13, 2)).toBe('The tip of I is to the right of the tip of the image.');
    expect(says(lab, 20, 65, 3)).toBe('The image is out of sight, off the edge of the mirror.');
    // At the centre of curvature the image falls on O itself.
    expect(says(lab, 30, 40, 3)).toMatch(/The tip of O is on the tip of its image\.$/);
  });

  it('stands O u from the pole, and lifts I over O’s stand rather than through it', () => {
    const d = distancesOf(mirrorTask(), lab);
    expect(d.map((x) => x.u)).toEqual([20, 25, 30, 35, 40, 50]);
    expect(objectMark(lab, 20)).toBe(25);
    expect(pinLimits(lab)).toEqual([8.5, 85]);
    expect(movePin(lab, 20, 22, 23.5)).toBeCloseTo(27, 9);
    expect(movePin(lab, 20, 28, 26.5)).toBeCloseTo(23, 9);
    expect(movePin(lab, 20, 22, 200)).toBeCloseTo(85, 9);
  });
});
