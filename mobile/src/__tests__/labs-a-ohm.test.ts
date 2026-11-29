// Ported from web/src/labs/ohm.test.ts (vitest to jest); the bench's
// logic is the website's own, copied into features/labs/bench.
import { ohmTask } from '@/features/labs/bench/fixtures';
import { current, meters, needleAngle, rheostatAt, scaleMarks, settingsOf, sliderSteps } from '@/features/labs/bench/ohm';

const lab = ohmTask().lab!.ohm!;

describe('the Ohm’s law circuit', () => {
  // The same numbers as internal/qbank/practical_labs2_test.go.
  it('carries the current the server says it does', () => {
    expect(current(lab, 0)).toBeCloseTo(0.7627118644067796, 12);
    expect(current(lab, 20)).toBeCloseTo(0.17374517374517373, 12);
    expect(current(lab, 16.6)).toBeCloseTo(0.2, 12);
  });

  it('has all the rheostat in at one end of the slider and none at the other', () => {
    expect(rheostatAt(lab, 0)).toBe(20);
    expect(rheostatAt(lab, sliderSteps)).toBe(0);
    expect(rheostatAt(lab, 170)).toBeCloseTo(16.6, 9);
    expect(rheostatAt(lab, 5000)).toBe(0);
  });

  it('reads nothing with the key open, and V = IR across the wire with it closed', () => {
    expect(meters(lab, 170, false)).toEqual({ amps: 0, volts: 0 });
    const m = meters(lab, 170, true);
    expect(m.amps).toBeCloseTo(0.2, 9);
    expect(m.volts).toBeCloseTo(0.88, 9);
  });

  it('can be set close enough to every current the table asks for', () => {
    for (const s of settingsOf(ohmTask(), lab)) {
      const nearest = Math.min(...Array.from({ length: sliderSteps + 1 }, (_, i) => Math.abs(current(lab, rheostatAt(lab, i)) - s.amps)));
      // Well inside a fifth of the ammeter's smallest division.
      expect(nearest).toBeLessThan(lab.ammeter_division / 5);
    }
  });

  it('takes the currents to set from the table', () => {
    expect(settingsOf(ohmTask(), lab)).toEqual([
      { row: 0, shown: '0.20', amps: 0.2 }, { row: 1, shown: '0.40', amps: 0.4 }, { row: 2, shown: '0.60', amps: 0.6 }]);
  });

  it('draws scales a learner can read', () => {
    const amp = scaleMarks(1, 0.02);
    expect(amp).toHaveLength(51);
    expect(amp.filter((m) => m.kind === 'numbered').map((m) => m.text)).toEqual(['0.0', '0.2', '0.4', '0.6', '0.8', '1.0']);
    const volt = scaleMarks(5, 0.1);
    expect(volt.filter((m) => m.kind === 'numbered').map((m) => m.text)).toEqual(['0', '1', '2', '3', '4', '5']);
    expect(needleAngle(0, 5)).toBe(-60);
    expect(needleAngle(2.5, 5)).toBe(0);
    expect(needleAngle(5, 5)).toBe(60);
    // Past the end, the needle rests on its stop.
    expect(needleAngle(9, 5)).toBeCloseTo(63.6, 6);
  });
});
