// The induction bench's rules on the phone (ported from web/src/labs/induction.test.ts), with the same numbers as internal/qbank/practical_lab_induction_test.go.
import { magnetCoilTask, transformerTask } from '@/features/labs/bench/fixtures';
import {
  actionFace, actionKick, advance, begin, benchReading, caught, dragSpeed, inside, kick, kickWay, linkage, linkageSlope, motion, needleStep,
  newRun, outside, primaryFrom, readings, supplyFor, testDivisions, transformerRows, trips, stepS, type Coil, type Setup,
} from '@/features/labs/bench/induction';

// The induction bench's rules, with the same numbers as
// internal/qbank/practical_lab_induction_test.go: the bench in the browser
// and the server's rules must agree.

describe('the magnet and the coil', () => {
  const ml = magnetCoilTask().lab!.induction!.magnet_coil!;
  const [c300, c600] = ml.coils as [Coil, Coil];

  it('links the dipole’s flux with the coil’s turns, and moves the magnet smoothly', () => {
    expect(linkage(ml, 0, 300, 1)).toBeCloseTo(0.000842977767724887, 15);
    expect(linkage(ml, -0.13, 300, 1)).toBeCloseTo(7.9938818468532e-06, 17);
    expect(linkageSlope(ml, -0.05, 300, 1)).toBeCloseTo(0.0166190234253367, 14);
    const m = motion(ml, 0.1, 40, true);
    expect(m.z).toBeCloseTo(-0.109345619396297, 13);
    expect(m.v).toBeCloseTo(0.541841954817014, 13);
    // At rest before and after; out is the same motion backwards.
    expect(motion(ml, 0, 40, true)).toEqual({ z: -0.13, v: 0 });
    expect(motion(ml, 1, 40, true).z).toBeCloseTo(0, 12);
    expect(motion(ml, 0.1, 40, false).v).toBeCloseTo(-0.541841954817014, 13);
  });

  it('kicks the needle as the server does: slow, quick, out, the S pole, more turns, two magnets', () => {
    expect(kick(ml, c300, 1, 'N', 5, true).divisions).toBeCloseTo(4.62336563470582, 9);
    const quick = kick(ml, c300, 1, 'N', 40, true);
    expect(quick.divisions).toBeCloseTo(13.4438842619601, 9);
    expect(quick.at).toBeCloseTo(0.2715, 9);
    expect(kick(ml, c300, 1, 'N', 40, false).divisions).toBeCloseTo(-13.3583487733386, 9);
    expect(kick(ml, c300, 1, 'S', 40, true).divisions).toBeCloseTo(-13.4438842619601, 9);
    expect(kick(ml, c600, 1, 'N', 40, true).divisions).toBeCloseTo(24.1989916715281, 9);
    expect(kick(ml, c300, 2, 'N', 40, true).divisions).toBeCloseTo(26.8877685239202, 9);
    expect(actionKick(ml, ml.actions![2]!)).toBe(0);
    expect(testDivisions(ml)).toBeCloseTo(1.49940023990404, 12);
  });

  it('names the near face by Lenz’s law, and the kick’s way', () => {
    expect(ml.actions!.map(actionFace)).toEqual(['N', 'N', 'none', 'S', 'S', 'N', 'N']);
    expect([kickWay(0.1), kickWay(3), kickWay(-3)]).toEqual(['none', 'right', 'left']);
  });

  it('turns a drag into a smooth push of the stroke’s mean speed, the same stroke the same speed', () => {
    expect(dragSpeed(10, 0.25)).toBe(40);
    expect(dragSpeed(-10, 0.25)).toBe(40);
    expect(dragSpeed(1, 10)).toBe(2);
    expect(dragSpeed(30, 0.05)).toBe(100);
  });

  it('runs a push on the server’s step grid, so the bench’s own needle reaches the server’s kick, and catches it late after it', () => {
    const setup: Setup = { coil: c300, magnets: 1, pole: 'N' };
    // The needle at rest, the push begun some steps into the run.
    let run = advance(ml, newRun(ml), setup, 1234);
    run = begin(ml, run, 40, true);
    run = advance(ml, run, setup, run.step + Math.round(0.2715 / stepS));
    expect(run.needle.at).toBeCloseTo(13.4438842619601, 9);
    expect(caught(ml, run, setup)).toBe('peak');
    run = advance(ml, run, setup, run.step + 1);
    expect(run.swing.peak).toBeCloseTo(13.4438842619601, 9);
    // A twentieth of a second after the turn: three divisions back.
    run = advance(ml, run, setup, run.step + 100);
    expect(13.44 - run.needle.at).toBeGreaterThan(2);
    expect(caught(ml, run, setup)).toBe('late');
    run = advance(ml, run, setup, run.step + 4000);
    expect(inside(run)).toBe(true);
    expect(Math.abs(run.needle.at)).toBeLessThan(0.01);
    run = advance(ml, begin(ml, run, 40, false), setup, run.step + 4000);
    expect(outside(ml, run)).toBe(true);
  });

  it('steps the needle as a damped oscillator', () => {
    // Driven to 10 divisions from rest, after one step it has moved ½ω₀²h² of the way, less a hair for the damping.
    const n = needleStep(ml, { at: 0, speed: 0 }, 0, () => 10);
    const w = (2 * Math.PI) / 0.4;
    expect(n.at / (10 * (w * stepS) ** 2 / 2)).toBeCloseTo(1, 2);
    expect(n.speed).toBeGreaterThan(0);
  });
});

describe('the transformer', () => {
  const task = transformerTask();
  const tl = task.lab!.induction!.transformer!;
  const sec = (n: number) => tl.secondaries!.find((s) => s.turns === n)!;

  it('gives the server’s readings with no load, on load and with the yoke loose', () => {
    const open = readings(tl, 4, sec(300), false, true);
    expect(open.vs).toBeCloseTo(3.8486159624711522, 12);
    expect(open.ip).toBeCloseTo(0.15606811313351435, 12);
    expect(open.is).toBe(0);
    expect(readings(tl, 4, sec(900), false, true).vs).toBeCloseTo(11.545847887413457, 12);
    const load = readings(tl, 4, sec(150), true, true);
    expect(load.vs).toBeCloseTo(1.7511753376377455, 12);
    expect(load.is).toBeCloseTo(0.8755876688188727, 12);
    expect(load.ip).toBeCloseTo(0.500219662468351, 12);
    expect((load.vs * load.is) / (load.vp * load.ip)).toBeCloseTo(0.7663171035746461, 9);
    expect(readings(tl, 4, sec(150), false, false).vs).toBeCloseTo(1.4983332820699882, 12);
  });

  it('loses volts inside the supply: more on load, so V₁ falls when the load goes on', () => {
    expect(supplyFor(tl, 4, sec(150), false, true)).toBeCloseTo(4.01660417668644, 12);
    expect(supplyFor(tl, 4, sec(150), true, true)).toBeCloseTo(4.26516978626784, 12);
    expect(primaryFrom(tl, 4.26516978626784, sec(150), true, true)).toBeCloseTo(4, 12);
    expect(primaryFrom(tl, 4.02, sec(150), true, true)).toBeCloseTo(3.77, 2);
    expect(benchReading(tl, false, 4, sec(150), true, true)).toEqual({ vp: 0, ip: 0, vs: 0, is: 0 });
    // 600 turns on load trips the supply; 150 does not.
    expect(trips(tl, benchReading(tl, true, 4.6, sec(600), true, true))).toBe(true);
    expect(trips(tl, benchReading(tl, true, 4.3, sec(150), true, true))).toBe(false);
  });

  it('finds each row by its secondary and its load', () => {
    expect(transformerRows(task, tl).map((r) => [r.turns, r.loaded])).toEqual([[75, false], [150, false], [300, false], [600, false], [900, false], [150, true]]);
  });
});
