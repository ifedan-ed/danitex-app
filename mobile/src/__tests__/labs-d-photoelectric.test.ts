import { photoelectricTask } from '@/features/labs/bench/fixtures';
import { eyeLimitUA, linesOf, needle, overloaded, pdAt, pdSteps, photoCurrent, photoCutoffSeen, photonFrequency, rangeOf, readingOf, roomCurrent,
  seenCutoff, stepV, stoppingPotential, totalCurrent, type Setting } from '@/features/labs/bench/photoelectric';

// The photoelectric bench's rules on the phone, ported from
// web/src/labs/photoelectric.test.ts (vitest to jest) with the same
// numbers as internal/qbank/practical_lab_photoelectric_test.go: the bench
// in the app and the server's rules must agree.
describe('the photoelectric bench', () => {
  const task = photoelectricTask();
  const lab = task.lab!.photoelectric!;
  const lines = linesOf(task, lab);
  const set = (i: number, v: number, more: Partial<Setting> = {}): Setting => ({ line: lines[i], covered: false, lid: true, iris: 'open', v, ...more });
  // The first 5 mV step from zero at which the needle rests on zero.
  const zeroAt = (i: number, range: 'coarse' | 'sensitive', more: Partial<Setting> = {}): number | null => {
    for (let k = 0; k <= pdSteps(lab); k += 1) if (needle(rangeOf(range), totalCurrent(lab, set(i, pdAt(k), more))) === 0) return pdAt(k);
    return null;
  };

  it('stops the electrons where Einstein says: eV_s = hf − φ, with the syllabus’s constants', () => {
    expect(photonFrequency(365)).toBeCloseTo(3e8 / 365e-9, 0);
    expect(stoppingPotential(2.1, 365)).toBeCloseTo((6.63e-34 * 3e8) / (365e-9 * 1.6e-19) - 2.1, 12);
    expect(stoppingPotential(2.1, 578)).toBeCloseTo(1.989e-25 / (578e-9 * 1.6e-19) - 2.1, 12);
    // The lesson's own readings, to two places.
    expect([365, 404.7, 435.8, 546.1].map((nm) => Math.round(stoppingPotential(2.1, nm) * 100) / 100)).toEqual([1.31, 0.97, 0.75, 0.18]);
    expect(stoppingPotential(2.1, 600)).toBeLessThan(0);
    expect(lines.map((l) => l.nm)).toEqual([365, 404.7, 435.8, 491.6, 546.1, 578]);
  });

  it('lets the current die away as I₀(1 − V/V_s)², and shows only what a needle can', () => {
    expect(photoCurrent(4, 1, 0.5)).toBeCloseTo(1, 12);
    expect(photoCurrent(4, 1, 1)).toBe(0);
    expect(photoCurrent(4, 1, 1.2)).toBe(0);
    expect(photoCurrent(4, 1, 0)).toBe(4);
    const vs = stoppingPotential(2.1, 365);
    expect(photoCutoffSeen(4, vs, 0.0002)).toBeCloseTo(vs * (1 - Math.sqrt(0.00005)), 12);
    expect(eyeLimitUA(rangeOf('sensitive'))).toBeCloseTo(0.0002, 15);
    expect(eyeLimitUA(rangeOf('coarse'))).toBeCloseTo(0.02, 15);
    // 0.01 µA is a tenth of a division on the 5 µA range (zero to the eye), ten on the 50 nA.
    expect(needle(rangeOf('coarse'), 0.01)).toBe(0);
    expect(needle(rangeOf('sensitive'), 0.01)).toBeCloseTo(10, 12);
    expect(overloaded(rangeOf('sensitive'), 0.06)).toBe(true);
    expect(stepV).toBe(0.005);
  });

  it('reaches zero where the careful learner reads V_s, on the 50 nA range, whatever the iris', () => {
    expect(lines.map((_, i) => zeroAt(i, 'sensitive'))).toEqual([1.3, 0.965, 0.75, 0.425, 0.175, 0.05]);
    expect(lines.map((_, i) => zeroAt(i, 'sensitive', { iris: 'quarter' }))).toEqual([1.29, 0.96, 0.745, 0.42, 0.175, 0.05]);
    // On the 5 µA range the needle comes to zero early: by a tenth of a volt in the ultraviolet.
    expect(lines.map((_, i) => zeroAt(i, 'coarse'))).toEqual([1.215, 0.895, 0.705, 0.365, 0.16, 0.035]);
    expect(seenCutoff(lab, lines[0]!, 'open')).toBeCloseTo(stoppingPotential(2.1, 365) * (1 - Math.sqrt(0.00005)), 12);
  });

  it('lets the room’s light in with the lid off: a current of its own that never reaches zero on the 50 nA range', () => {
    expect(roomCurrent(lab, 0)).toBeCloseTo(0.1, 12);
    expect(roomCurrent(lab, 1.5) * 1000).toBeGreaterThan(0.2);
    expect(lines.map((_, i) => zeroAt(i, 'sensitive', { lid: false }))).toEqual([null, null, null, null, null, null]);
    expect(lines.map((_, i) => zeroAt(i, 'coarse', { lid: false })).slice(3)).toEqual([0.535, 0.535, 0.535]);
    // In the dark with the lid on the meter is on zero; with the lid off it is not.
    expect(totalCurrent(lab, set(0, 0, { covered: true }))).toBe(0);
    expect(needle(rangeOf('coarse'), totalCurrent(lab, set(0, 0, { covered: true, lid: false })))).toBeCloseTo(0.1, 12);
  });

  it('tells the guide what the needle does', () => {
    const coarse = rangeOf('coarse');
    const sensitive = rangeOf('sensitive');
    expect(readingOf(lab, set(0, 0), coarse)).toBe('flows');
    expect(readingOf(lab, set(0, 0.5), coarse)).toBeNull();
    expect(readingOf(lab, set(0, 1.25), coarse)).toBe('coarse_zero');
    expect(readingOf(lab, set(0, 1.25), sensitive)).toBeNull();
    expect(readingOf(lab, set(0, 1.0), sensitive)).toBe('overload');
    expect(readingOf(lab, set(0, 1.3), sensitive)).toBe('cutoff');
    expect(readingOf(lab, set(0, 1.35), sensitive)).toBe('beyond');
    expect(readingOf(lab, set(4, 0.1, { lid: false }), sensitive)).toBe('overload');
    expect(readingOf(lab, set(4, 0.3, { lid: false }), sensitive)).toBe('stray');
    expect(readingOf(lab, set(4, 0.3, { lid: false }), coarse)).toBe('stray');
    expect(readingOf(lab, set(0, 1.45, { lid: false }), sensitive)).toBe('stray');
  });
});
