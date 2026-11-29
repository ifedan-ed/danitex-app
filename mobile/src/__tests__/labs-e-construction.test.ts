// Ported from web/src/labs/construction.test.ts (vitest to jest): the
// sheet's geometry is the website's own, copied into features/labs/bench.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  aim, along, angleAt, arcArc, described, dist, figureOf, fromStored, givenItems, labelPlace, lineArc, lineLine, MAX_STROKES, nameAt, onArc, pencilEnd,
  protractorDegrees, protractorMark, protractorRim, rulerMark, snap, sweepTo, toStored, TURN, type Arc, type ConstructionLab, type Item, type Line, type Pt,
} from '@/features/labs/bench/construction';

const line = (ax: number, ay: number, bx: number, by: number): Line => ({ kind: 'line', a: { x: ax, y: ay }, b: { x: bx, y: by } });
const circle = (c: Pt, r: number): Arc => ({ kind: 'arc', c, r, from: 0, sweep: TURN });
const rad = (deg: number) => (deg * Math.PI) / 180;
// An arc from one compass bearing to another, as a hand swings it (degrees, clockwise on the page).
const arc = (c: Pt, r: number, from: number, to: number): Arc => ({ kind: 'arc', c, r, from: rad(from), sweep: rad(to - from) });
// The higher on the page of two crossings (y runs down).
const upper = (ps: Pt[]): Pt => [...ps].sort((p, q) => p.y - q.y)[0] as Pt;
const lower = (ps: Pt[]): Pt => [...ps].sort((p, q) => q.y - p.y)[0] as Pt;
const close = (p: Pt, x: number, y: number) => {
  expect(p.x).toBeCloseTo(x, 6);
  expect(p.y).toBeCloseTo(y, 6);
};

describe('where drawn things cross', () => {
  it('finds the crossing of two lines, and none where they are parallel or stop short', () => {
    close(lineLine(line(0, 0, 100, 0), line(40, -30, 40, 30))[0] as Pt, 40, 0);
    expect(lineLine(line(0, 0, 100, 0), line(0, 10, 100, 10))).toEqual([]);
    // The second line stops 5 mm above the first: it would cross if produced, but it is not.
    expect(lineLine(line(0, 0, 100, 0), line(40, -30, 40, -5))).toEqual([]);
    // A line drawn just to another touches it, as a pencil line does on paper.
    expect(lineLine(line(0, 0, 100, 0), line(40, -30, 40, -0.3))).toHaveLength(1);
  });

  it('finds where a line cuts an arc: twice, once at a tangent, or not on the part drawn', () => {
    const base = line(0, 0, 100, 0);
    const two = lineArc(base, circle({ x: 50, y: 0 }, 25));
    expect(two.map((p) => p.x).sort((a, b) => a - b)).toEqual([25, 75]);
    const tangent = lineArc(base, circle({ x: 50, y: -25 }, 25));
    expect(tangent).toHaveLength(1);
    close(tangent[0] as Pt, 50, 0);
    expect(lineArc(base, circle({ x: 50, y: -30 }, 25))).toEqual([]);
    // Only the quarter above the right of the centre is drawn: it does not come down to the line on the left.
    const quarter = lineArc(base, arc({ x: 50, y: 0 }, 25, -90, 0));
    expect(quarter).toHaveLength(1);
    close(quarter[0] as Pt, 75, 0);
  });

  it('finds where two arcs cross: a 3-4-5 triangle on its hypotenuse', () => {
    const both = arcArc(circle({ x: 0, y: 0 }, 30), circle({ x: 50, y: 0 }, 40));
    expect(both).toHaveLength(2);
    close(upper(both), 18, -24);
    close(lower(both), 18, 24);
    // Arcs swung only above the base cross once.
    expect(arcArc(arc({ x: 0, y: 0 }, 30, -90, -20), arc({ x: 50, y: 0 }, 40, -170, -110))).toHaveLength(1);
    // Too far apart, one inside the other, and the same centre: never.
    expect(arcArc(circle({ x: 0, y: 0 }, 30), circle({ x: 80, y: 0 }, 40))).toEqual([]);
    expect(arcArc(circle({ x: 0, y: 0 }, 50), circle({ x: 5, y: 0 }, 10))).toEqual([]);
    expect(arcArc(circle({ x: 0, y: 0 }, 30), circle({ x: 0, y: 0 }, 30))).toEqual([]);
  });

  it('knows which directions an arc was drawn through, either way round and across the half-turn', () => {
    const forward = arc({ x: 0, y: 0 }, 30, 150, 210);
    expect(onArc(forward, rad(180))).toBe(true);
    expect(onArc(forward, rad(-170))).toBe(true);
    expect(onArc(forward, rad(100))).toBe(false);
    const back = arc({ x: 0, y: 0 }, 30, 10, -40);
    expect(onArc(back, rad(-20))).toBe(true);
    expect(onArc(back, rad(30))).toBe(false);
    expect(onArc(circle({ x: 0, y: 0 }, 30), rad(123))).toBe(true);
  });
});

describe('the drawing as the instruments meet it', () => {
  // A triangle with sides 8, 7 and 6 cm, drawn as on the sheet.
  const A = { x: 20, y: 90 };
  const B = { x: 100, y: 90 };
  const drawn: Item[] = [{ kind: 'line', a: A, b: B }, arc(A, 70, -90, -30), arc(B, 60, -150, -90)];
  const fig = figureOf(drawn);
  const C = fig.crossings[0] as Pt;

  it('has the ends of its lines as points and one crossing where the two arcs meet', () => {
    expect(fig.points).toEqual([A, B]);
    expect(fig.crossings).toHaveLength(1);
    expect(dist(A, C)).toBeCloseTo(70, 9);
    expect(dist(B, C)).toBeCloseTo(60, 9);
    // The angle the practical asks for: cos C = 0.25.
    expect(angleAt(C, A, B)).toBeCloseTo(75.522, 3);
  });

  it('brings a hand to rest on the nearest point or crossing, then a mark, then the line, then nowhere', () => {
    expect(snap({ x: 21, y: 91 }, fig, 3)).toEqual({ p: A, to: 'point' });
    expect(snap({ x: C.x + 1, y: C.y - 1 }, fig, 3)).toEqual({ p: C, to: 'crossing' });
    // Along the base, a ruler lying on it offers its millimetre marks before the line itself.
    const ruler = { zero: A, dir: 0 };
    expect(snap({ x: 67.3, y: 90.6 }, fig, 3, { ruler })).toEqual({ p: { x: 67, y: 90 }, to: 'mark' });
    const onLine = snap({ x: 67.3, y: 90.6 }, fig, 3);
    expect(onLine.to).toBe('curve');
    close(onLine.p, 67.3, 90);
    const onArcNow = snap(along(A, rad(-60), 71), fig, 3);
    expect(onArcNow.to).toBe('curve');
    expect(dist(onArcNow.p, A)).toBeCloseTo(70, 9);
    expect(snap({ x: 60, y: 20 }, fig, 3)).toEqual({ p: { x: 60, y: 20 }, to: 'free' });
  });

  it('takes the nearer of a point and a crossing, and the point when a crossing has been marked', () => {
    const near = figureOf([{ kind: 'line', a: { x: 0, y: 0 }, b: { x: 100, y: 0 } }, { kind: 'line', a: { x: 4, y: -20 }, b: { x: 4, y: 20 } }]);
    // The crossing at (4, 0) is nearer the hand than the line's end at (0, 0).
    expect(snap({ x: 3.5, y: 0.5 }, near, 5).p).toEqual({ x: 4, y: 0 });
    expect(snap({ x: 0.5, y: 0.5 }, near, 5).p).toEqual({ x: 0, y: 0 });
    const marked = figureOf([...drawn, { kind: 'point', p: C }]);
    expect(snap({ x: C.x + 1, y: C.y }, marked, 3)).toEqual({ p: C, to: 'point' });
  });

  it('names points, moves a name given again and renames a point named again', () => {
    const named = figureOf([...drawn, { kind: 'label', p: A, text: 'A' }, { kind: 'label', p: B, text: 'C' }, { kind: 'label', p: B, text: 'B' }, { kind: 'label', p: C, text: 'C' }]);
    expect(nameAt(named, A)).toBe('A');
    expect(nameAt(named, B)).toBe('B');
    expect(nameAt(named, C)).toBe('C');
    expect(named.labels).toHaveLength(3);
    // A letter is written on the side of its point away from the rest of the figure.
    expect(labelPlace(named, A).x).toBeLessThan(A.x);
    expect(labelPlace(named, B).x).toBeGreaterThan(B.x);
  });
});

describe('the ruler and the pencil', () => {
  const fig = figureOf([{ kind: 'line', a: { x: 20, y: 90 }, b: { x: 100, y: 90 } }, { kind: 'point', p: { x: 60, y: 30 } }]);

  it('offers a lying ruler’s whole millimetres, from 0 to its length', () => {
    const ruler = { zero: { x: 10, y: 10 }, dir: rad(90) };
    close(rulerMark(ruler, { x: 12, y: 47.4 }), 10, 47);
    close(rulerMark(ruler, { x: 12, y: 2 }), 10, 10);
    close(rulerMark(ruler, { x: 12, y: 400 }), 10, 210);
  });

  it('lays a straight edge through a point near it, but not one behind or far off', () => {
    const from = { x: 20, y: 90 };
    expect(aim(from, { x: 80, y: 1 }, fig, 2)).toBeCloseTo(Math.atan2(-60, 40), 9);
    // 20 mm off the edge: the hand is followed, not the point.
    expect(aim(from, { x: 100, y: 30 }, fig, 2)).toBeCloseTo(Math.atan2(-60, 80), 9);
    expect(aim(from, { x: -20, y: 150 }, fig, 2)).toBeCloseTo(Math.atan2(60, -40), 9);
  });

  it('ends a pencil line on a whole millimetre, on a point it reaches, or on a line it meets', () => {
    const from = { x: 20, y: 20 };
    // Free paper: 50.3 mm along becomes 50.
    const free = pencilEnd(from, { x: 70.3, y: 20 }, figureOf([]), 2);
    close(free, 70, 20);
    // Through the marked point and on: the edge takes the point's direction, the length a whole millimetre.
    const through = pencilEnd({ x: 20, y: 90 }, { x: 73.6, y: 9 }, fig, 2);
    expect(Math.atan2(through.y - 90, through.x - 20)).toBeCloseTo(Math.atan2(-60, 40), 9);
    expect(dist({ x: 20, y: 90 }, through) % 1).toBeCloseTo(0, 9);
    // Stopping at the point itself.
    expect(pencilEnd({ x: 20, y: 90 }, { x: 60.5, y: 30.8 }, fig, 2)).toEqual({ x: 60, y: 30 });
    // Coming down on the base between its ends: the line stops on the base, not a millimetre short of it.
    const down = pencilEnd({ x: 60, y: 30 }, { x: 47.2, y: 89.3 }, fig, 2);
    expect(down.y).toBeCloseTo(90, 9);
  });
});

describe('the compasses', () => {
  it('carry an arc on round the way the hand goes, past the half-turn, and stop at a whole turn', () => {
    let sweep = 0;
    for (let d = 10; d <= 350; d += 10) sweep = sweepTo(0, sweep, rad(d));
    expect(sweep).toBeCloseTo(rad(350), 9);
    for (let d = 0; d <= 90; d += 10) sweep = sweepTo(0, sweep, rad(d));
    expect(sweep).toBe(TURN);
    // The other way round.
    let back = 0;
    for (let d = -10; d >= -200; d -= 10) back = sweepTo(rad(30), back, rad(30 + d));
    expect(back).toBeCloseTo(rad(-200), 9);
  });
});

describe('the protractor', () => {
  const centre = { x: 50, y: 50 };

  it('reads the angle from its 0° line round to a place, on the side its scale is on', () => {
    const pr = { centre, dir: 0, flipped: false };
    expect(protractorDegrees(pr, { x: 90, y: 50 })).toBeCloseTo(0, 9);
    expect(protractorDegrees(pr, { x: 50, y: 10 })).toBeCloseTo(90, 9);
    expect(protractorDegrees(pr, along(centre, rad(-37), 30))).toBeCloseTo(37, 9);
    expect(protractorDegrees(pr, { x: 10, y: 50 })).toBeCloseTo(180, 9);
    // Below the line there is no scale, until it is turned over.
    expect(protractorDegrees(pr, { x: 50, y: 90 })).toBeNull();
    expect(protractorDegrees({ ...pr, flipped: true }, { x: 50, y: 90 })).toBeCloseTo(90, 9);
    expect(protractorDegrees({ ...pr, flipped: true }, { x: 50, y: 10 })).toBeNull();
  });

  it('reads the same angle whichever way it is turned on the sheet', () => {
    const A = { x: 20, y: 90 };
    const B = { x: 100, y: 90 };
    const C = upper(arcArc(circle(A, 70), circle(B, 60)));
    // Laid along CA it reads the angle at C; along CB, turned over, the same.
    expect(protractorDegrees({ centre: C, dir: Math.atan2(A.y - C.y, A.x - C.x), flipped: false }, B)).toBeCloseTo(75.522, 3);
    expect(protractorDegrees({ centre: C, dir: Math.atan2(B.y - C.y, B.x - C.x), flipped: true }, A)).toBeCloseTo(75.522, 3);
    // The wrong way up for this arm, the other arm is off the scale.
    expect(protractorDegrees({ centre: C, dir: Math.atan2(A.y - C.y, A.x - C.x), flipped: true }, B)).toBeNull();
  });

  it('offers its whole degrees on the rim for marking an angle off', () => {
    const pr = { centre, dir: rad(20), flipped: false };
    const mark = protractorMark(pr, along(centre, rad(20 - 63.4), 47)) as Pt;
    expect(dist(centre, mark)).toBeCloseTo(50, 9);
    expect(protractorDegrees(pr, mark)).toBeCloseTo(63, 9);
    close(protractorRim(pr, 63), mark.x, mark.y);
    expect(protractorMark(pr, along(centre, rad(20 + 40), 47))).toBeNull();
  });
});

// The practicals in the bank (internal/qbank/testdata/lab_construction_*.json,
// which gen_construction.py writes and checks by its own arithmetic). Here
// each figure is built again with the sheet's own geometry, arc by arc as a
// learner builds it, and measured: what a careful learner reads must be
// what the practical marks right.
describe('the practicals’ figures, built on the sheet', () => {
  const dir = resolve(__dirname, '..', '..', '..', 'internal', 'qbank', 'testdata');
  interface Step { prompt: string; unit?: string; answer?: number; tolerance?: number }
  const steps = (name: string): Step[] =>
    (JSON.parse(readFileSync(resolve(dir, `lab_construction_${name}.json`), 'utf8')) as { practical: { steps: Step[] } }).practical.steps.filter((s) => s.answer !== undefined);
  // A measurement is what the instrument shows: a ruler to the millimetre, a protractor to the degree.
  const ruled = (mm: number) => Math.round(mm) / 10;
  const read = (degrees: number) => Math.round(degrees);
  const marks = (name: string, measured: number[]) => {
    const asked = steps(name);
    expect(measured).toHaveLength(asked.length);
    asked.forEach((s, i) => {
      // jest's expect takes no message: the prompt goes in with the miss, so a failure names its step.
      expect({ step: s.prompt, within: Math.abs((measured[i] as number) - (s.answer as number)) <= (s.tolerance as number) + 1e-9 }).toEqual({ step: s.prompt, within: true });
    });
  };
  // The crossing of the lines through two pairs of points.
  const meet = (a: Pt, b: Pt, c: Pt, d: Pt): Pt => {
    const far = (p: Pt, q: Pt): Line => ({ kind: 'line', a: along(p, Math.atan2(q.y - p.y, q.x - p.x), -400), b: along(p, Math.atan2(q.y - p.y, q.x - p.x), 400) });
    return lineLine(far(a, b), far(c, d))[0] as Pt;
  };
  const toward = (p: Pt, q: Pt, d: number): Pt => along(p, Math.atan2(q.y - p.y, q.x - p.x), d);
  const furthestFrom = (v: Pt, ps: Pt[]): Pt => [...ps].sort((p, q) => dist(v, q) - dist(v, p))[0] as Pt;
  // The second point of an angle's bisector: equal arcs on both arms, then equal arcs from those.
  const bisect = (v: Pt, p: Pt, q: Pt, r: number): Pt => furthestFrom(v, arcArc(circle(toward(v, p, r), r), circle(toward(v, q, r), r)));

  it('has every construction practical in the bank here', () => {
    expect(readdirSync(dir).filter((f) => f.startsWith('lab_construction_')).sort()).toEqual(
      ['angles_asa', 'bisectors', 'circumcircle', 'incircle', 'loci_lines', 'loci_points', 'parallel', 'parallelogram', 'rectangle', 'rhombus', 'trapezium',
        'triangle_sas', 'triangle_sss'].map((n) => `lab_construction_${n}.json`));
  });

  it('a triangle from three sides: its three angles, the perpendicular from C and the area', () => {
    const A = { x: 30, y: 80 };
    const B = along(A, 0, 80);
    const base: Line = { kind: 'line', a: A, b: B };
    const C = upper(arcArc(circle(A, 70), circle(B, 60)));
    // An arc from C cuts AB twice, between A and B; equal arcs from the two cuts cross below AB.
    const cuts = lineArc(base, circle(C, 55));
    expect(cuts).toHaveLength(2);
    const under = lower(arcArc(circle(cuts[0] as Pt, 30), circle(cuts[1] as Pt, 30)));
    expect(under.y).toBeLessThan(120);
    const N = meet(C, under, A, B);
    expect(angleAt(N, C, B)).toBeCloseTo(90, 9);
    const cn = ruled(dist(C, N));
    marks('triangle_sss', [read(angleAt(C, A, B)), read(angleAt(B, A, C)), read(angleAt(A, B, C)), cn, 0.5 * 8 * cn]);
  });

  it('two sides and 60° by compasses: the third side and an angle', () => {
    const P = { x: 30, y: 100 };
    const Q = along(P, 0, 70);
    const X = toward(P, Q, 40);
    const Y = upper(arcArc(circle(P, 40), circle(X, 40)));
    expect(angleAt(P, Q, Y)).toBeCloseTo(60, 9);
    const R = toward(P, Y, 90);
    // The third value is calculated, to three significant figures.
    marks('triangle_sas', [ruled(dist(Q, R)), read(angleAt(Q, P, R)), Number(Math.sqrt(67).toPrecision(3))]);
  });

  it('bisectors in a triangle: where they cut, and the point on both', () => {
    const A = { x: 30, y: 80 };
    const B = along(A, 0, 90);
    const C = upper(arcArc(circle(A, 60), circle(B, 70)));
    const D = meet(A, bisect(A, B, C, 30), B, C);
    // Arcs of 5 cm from A and B: both crossings are on the sheet, and clear of C.
    const ends = arcArc(circle(A, 50), circle(B, 50));
    for (const e of ends) expect(e.y > 0 && e.y < 120).toBe(true);
    const P = meet(ends[0] as Pt, ends[1] as Pt, A, D);
    expect(dist(P, A)).toBeCloseTo(dist(P, B), 9);
    marks('bisectors', [ruled(dist(B, D)), ruled(dist(D, C)), ruled(dist(A, D)), ruled(dist(A, P)), read(angleAt(A, B, D))]);
  });

  it('45° and 30° at the ends of a line: the two sides and the third angle', () => {
    const X = { x: 40, y: 90 };
    const Y = along(X, 0, 100);
    const [E, F] = [along(X, Math.PI, 25), along(X, 0, 25)];
    const G = upper(arcArc(circle(E, 40), circle(F, 40)));
    expect(angleAt(X, Y, G)).toBeCloseTo(90, 9);
    const J = bisect(X, Y, G, 25);
    const K = toward(Y, X, 30);
    const L = upper(arcArc(circle(Y, 30), circle(K, 30)));
    const M = bisect(Y, X, L, 30);
    const Z = meet(X, J, Y, M);
    marks('angles_asa', [ruled(dist(X, Z)), ruled(dist(Y, Z)), read(angleAt(Z, X, Y))]);
  });

  it('a parallelogram with 135°: both diagonals and the acute angle', () => {
    const A = { x: 20, y: 90 };
    const B = along(A, 0, 80);
    const [E, F] = [along(B, Math.PI, 25), along(B, 0, 25)];
    const G = upper(arcArc(circle(E, 40), circle(F, 40)));
    const J = bisect(B, F, G, 25);
    expect(angleAt(B, A, J)).toBeCloseTo(135, 9);
    const C = toward(B, J, 55);
    // Arcs equal to the opposite sides, copied with the compasses.
    const D = upper(arcArc(circle(A, dist(B, C)), circle(C, dist(A, B))));
    marks('parallelogram', [ruled(dist(A, C)), ruled(dist(B, D)), read(angleAt(A, B, D))]);
  });

  it('the circumcircle: its radius, the angle at C, and the sine rule', () => {
    const A = { x: 35, y: 80 };
    const B = along(A, 0, 90);
    const C = upper(arcArc(circle(A, 70), circle(B, 80)));
    const ab = arcArc(circle(A, 50), circle(B, 50));
    const ac = arcArc(circle(A, 50), circle(C, 50));
    for (const e of [...ab, ...ac]) expect(e.x > 0 && e.x < 160 && e.y > 0 && e.y < 120).toBe(true);
    const O = meet(ab[0] as Pt, ab[1] as Pt, ac[0] as Pt, ac[1] as Pt);
    // The circle through A passes through B and C, and stays on a 16 by 12 cm sheet.
    const round = circle(O, dist(O, A));
    expect(dist(O, B)).toBeCloseTo(round.r, 9);
    expect(dist(O, C)).toBeCloseTo(round.r, 9);
    expect(O.y + round.r).toBeLessThan(120);
    expect(O.y - round.r).toBeGreaterThan(0);
    const angle = read(angleAt(C, A, B));
    marks('circumcircle', [ruled(round.r), angle, 9 / (2 * Math.sin(rad(angle)))]);
  });

  // The foot of the perpendicular from a point to a line, by compasses: an
  // arc from the point cuts the line twice, and equal arcs from the two
  // cuts cross on the far side.
  const dropped = (p: Pt, a: Pt, b: Pt, r: number, r2: number): Pt => {
    const cuts = lineArc({ kind: 'line', a, b }, circle(p, r));
    expect(cuts).toHaveLength(2);
    const far = furthestFrom(p, arcArc(circle(cuts[0] as Pt, r2), circle(cuts[1] as Pt, r2)));
    return meet(p, far, a, b);
  };
  const sheet = (name: string): ConstructionLab =>
    (JSON.parse(readFileSync(resolve(dir, `lab_construction_${name}.json`), 'utf8')) as { practical: { lab: { construction: ConstructionLab } } }).practical.lab.construction;

  it('a parallel through a given point: the figure printed on the sheet, the perpendicular and the rhombus', () => {
    // The line AB and the point P come with the sheet, not from the learner.
    const fig = figureOf(givenItems(sheet('parallel').given));
    expect(fig.lines).toHaveLength(1);
    expect(fig.labels.map((l) => l.text).sort()).toEqual(['A', 'B', 'P']);
    const at = (name: string) => (fig.labels.find((l) => l.text === name) as { p: Pt }).p;
    const [A, B, P] = [at('A'), at('B'), at('P')];
    const N = dropped(P, A, B, 50, 35);
    const X = toward(A, B, dist(A, P));
    const Y = furthestFrom(A, arcArc(circle(P, dist(A, P)), circle(X, dist(A, P))));
    // PY is parallel to AB: as far from it at Y as at P.
    expect(Y.y).toBeCloseTo(P.y, 9);
    const Q = toward(P, Y, 60);
    marks('parallel', [ruled(dist(P, N)), read(angleAt(A, P, B)), ruled(dist(Q, B))]);
  });

  it('the incircle: its radius along the perpendicular, the tangent from A, and AI', () => {
    const A = { x: 30, y: 90 };
    const B = along(A, 0, 95);
    const C = upper(arcArc(circle(A, 70), circle(B, 60)));
    const I = meet(A, bisect(A, B, C, 30), B, bisect(B, A, C, 30));
    const T = dropped(I, A, B, 30, 30);
    const round = circle(I, dist(I, T));
    // The circle touches the other two sides: each cuts it once, as a tangent.
    expect(lineArc({ kind: 'line', a: A, b: C }, round)).toHaveLength(1);
    expect(lineArc({ kind: 'line', a: B, b: C }, round)).toHaveLength(1);
    // T is beyond the midpoint of AB, on B's side.
    expect(dist(A, T)).toBeGreaterThan(dist(A, B) / 2);
    marks('incircle', [ruled(round.r), ruled(dist(A, T))]);
  });

  it('loci from two points and a circle: the point on both, inside the triangle', () => {
    // As the guide places it on the 16 by 14 cm sheet: A 4 cm in, 3.5 cm above the bottom.
    const A = { x: 40, y: 105 };
    const B = along(A, 0, 80);
    const C = upper(arcArc(circle(A, 75), circle(B, 65)));
    const ends = arcArc(circle(A, 45), circle(B, 45));
    // l1 as drawn: from the lower crossing up through the upper one, and on until it meets AC.
    const l1: Line = { kind: 'line', a: lower(ends), b: meet(ends[0] as Pt, ends[1] as Pt, A, C) };
    const M = meet(l1.a, l1.b, A, B);
    // It meets the circle about C once: at P, inside the triangle.
    const on = lineArc(l1, circle(C, 40));
    expect(on).toHaveLength(1);
    const P = on[0] as Pt;
    expect(dist(P, A)).toBeCloseTo(dist(P, B), 9);
    // The whole circle, and the lower crossing, are on the sheet.
    expect(C.y - 40).toBeGreaterThan(0);
    expect(C.x - 40).toBeGreaterThan(0);
    expect(lower(ends).y).toBeLessThan(140);
    marks('loci_points', [ruled(dist(P, A)), ruled(dist(P, M))]);
  });

  it('loci from two lines: the bisector of 60° and the parallel 2.7 cm from PQ', () => {
    const P = { x: 30, y: 100 };
    const Q = along(P, 0, 90);
    const X = toward(P, Q, 40);
    const Y = upper(arcArc(circle(P, 40), circle(X, 40)));
    const G = furthestFrom(P, arcArc(circle(X, 40), circle(Y, 40)));
    // A perpendicular at a point of PQ, and 2.7 cm marked on it from the line.
    const mark = (e: Pt): Pt => {
      const above = upper(arcArc(circle(along(e, Math.PI, 15), 35), circle(along(e, 0, 15), 35)));
      // The arcs cross above the 2.7 cm mark, so the perpendicular drawn up to them passes it.
      expect(dist(e, above)).toBeGreaterThan(27);
      return toward(e, above, 27);
    };
    const T = meet(P, G, mark(along(P, 0, 30)), mark(along(P, 0, 70)));
    expect(angleAt(P, T, Q)).toBeCloseTo(30, 9);
    marks('loci_lines', [ruled(dist(P, T)), ruled(dist(T, Q)), read(angleAt(T, P, Q))]);
  });

  it('a rectangle: equal diagonals and the angle between them', () => {
    const A = { x: 20, y: 90 };
    const B = along(A, 0, 90);
    const G = upper(arcArc(circle(along(B, Math.PI, 25), 40), circle(along(B, 0, 25), 40)));
    const C = toward(B, G, 55);
    const D = [...arcArc(circle(A, dist(B, C)), circle(C, dist(A, B)))].sort((p, q) => p.x - q.x)[0] as Pt;
    const O = meet(A, C, B, D);
    marks('rectangle', [ruled(dist(A, C)), ruled(dist(B, D)), read(angleAt(O, B, C))]);
  });

  it('a rhombus from its diagonals: the side and the acute angle', () => {
    const P = { x: 30, y: 60 };
    const R = along(P, 0, 100);
    const ends = arcArc(circle(P, 65), circle(R, 65));
    for (const e of ends) expect(e.y > 0 && e.y < 120).toBe(true);
    const M = meet(ends[0] as Pt, ends[1] as Pt, P, R);
    const [Q, S] = [toward(M, upper(ends), 30), toward(M, lower(ends), 30)];
    expect(dist(P, Q)).toBeCloseTo(dist(R, S), 9);
    marks('rhombus', [ruled(dist(P, Q)), read(angleAt(P, Q, S))]);
  });

  it('a trapezium: 60° and a side together, the parallel by a rhombus', () => {
    const A = { x: 30, y: 90 };
    const B = along(A, 0, 100);
    const X = toward(A, B, 60);
    const D = upper(arcArc(circle(A, 60), circle(X, 60)));
    const Y = furthestFrom(A, arcArc(circle(D, 60), circle(X, 60)));
    expect(Y.y).toBeCloseTo(D.y, 9);
    const C = toward(D, Y, 50);
    marks('trapezium', [ruled(dist(B, C)), ruled(dist(A, C)), read(angleAt(B, A, C))]);
  });
});

describe('a figure printed on the sheet', () => {
  const given = { points: [{ name: 'A', x_cm: 2, y_cm: 8.5 }, { name: 'B', x_cm: 13, y_cm: 8.5 }, { name: 'P', x_cm: 5.5, y_cm: 4.3 }, { x_cm: 9, y_cm: 2 }], lines: [{ from: 0, to: 1 }] };

  it('is lines, points and names in millimetres, which the instruments meet like anything drawn', () => {
    const items = givenItems(given);
    expect(items).toHaveLength(8);
    const fig = figureOf(items);
    expect(fig.lines).toEqual([{ kind: 'line', a: { x: 20, y: 85 }, b: { x: 130, y: 85 } }]);
    expect(fig.points).toHaveLength(4);
    expect(nameAt(fig, { x: 55, y: 43 })).toBe('P');
    // The unlettered point has no name.
    expect(nameAt(fig, { x: 90, y: 20 })).toBeUndefined();
    expect(snap({ x: 56, y: 44 }, fig, 3)).toEqual({ p: { x: 55, y: 43 }, to: 'point' });
    // A pencil stroke crossing the given line makes a crossing on it.
    const both = figureOf([...items, { kind: 'line', a: { x: 55, y: 43 }, b: { x: 55, y: 100 } }]);
    expect(both.crossings).toEqual([{ x: 55, y: 85 }]);
  });

  it('is nothing where the practical gives none, and is said in the sheet’s description where it does', () => {
    expect(givenItems(undefined)).toEqual([]);
    expect(givenItems(null)).toEqual([]);
    const lab: ConstructionLab = { width_cm: 16, height_cm: 12, protractor: 'measure', given };
    expect(described([], lab)).toBe('A sheet of plain paper, 16 cm by 12 cm. A figure is given on it, with the points A, B, P. Drawn on it: 0 lines, 0 arcs and 0 marked points.');
  });
});

describe('the drawing as the answer keeps it', () => {
  const drawn: Item[] = [
    { kind: 'line', a: { x: 30, y: 100 }, b: { x: 100.004, y: 100 } },
    { kind: 'arc', c: { x: 30, y: 100 }, r: 40.123456, from: -Math.PI / 2 - TURN, sweep: 1.23456789 },
    { kind: 'arc', c: { x: 70, y: 100 }, r: 40, from: 0.5, sweep: -TURN },
    { kind: 'point', p: { x: 50, y: 65.3589838 } },
    { kind: 'label', p: { x: 50, y: 65.3589838 }, text: 'Y' },
  ];

  it('is strokes with short keys, places to a hundredth of a millimetre and angles within a turn', () => {
    expect(toStored(drawn)).toEqual({ items: [
      { k: 'l', x: 30, y: 100, u: 100, v: 100 },
      { k: 'a', x: 30, y: 100, r: 40.12, f: -1.5708, s: 1.2346 },
      { k: 'a', x: 70, y: 100, r: 40, f: 0.5, s: -6.2832 },
      { k: 'p', x: 50, y: 65.36 },
      { k: 'n', x: 50, y: 65.36, t: 'Y' },
    ] });
  });

  it('reads back as the same figure: the same crossings, the same letters, a whole turn still a circle', () => {
    const back = fromStored(JSON.parse(JSON.stringify(toStored(drawn))));
    expect(back).toHaveLength(5);
    const [was, is] = [figureOf(drawn), figureOf(back)];
    expect(is.crossings).toHaveLength(was.crossings.length);
    was.crossings.forEach((c, i) => expect(dist(c, is.crossings[i] as Pt)).toBeLessThan(0.02));
    expect(is.labels.map((l) => l.text)).toEqual(['Y']);
    expect((back[2] as Arc).sweep).toBe(-TURN);
  });

  it('leaves out what is not a stroke, and reads no more than a sheet holds', () => {
    expect(fromStored(null)).toEqual([]);
    expect(fromStored({ items: 'none' })).toEqual([]);
    expect(fromStored({ items: [{ k: 'l', x: 1, y: 1, u: 5, v: 5 }, { k: 'z', x: 1, y: 1 }, null, { k: 'p', x: 'left', y: 2 }, { k: 'a', x: 1, y: 1, r: 0, s: 1 }, { k: 'n', x: 3, y: 3 }] }))
      .toEqual([{ kind: 'line', a: { x: 1, y: 1 }, b: { x: 5, y: 5 } }]);
    const many = { items: Array.from({ length: MAX_STROKES + 50 }, (_, i) => ({ k: 'p', x: i, y: 1 })) };
    expect(fromStored(many)).toHaveLength(MAX_STROKES);
  });

  it('fits a full sheet in the answer’s 20,000 characters', () => {
    const full: Item[] = Array.from({ length: MAX_STROKES }, (_, i) => ({ kind: 'arc', c: { x: 123.456 + i / 7, y: 101.234 }, r: 142.357, from: -3.14159, sweep: -TURN }));
    expect(JSON.stringify({ figure: toStored(full) }).length).toBeLessThan(20000);
  });
});

// The copy and the website's file part only in their first lines (where the
// practical's type is imported from): a fix made on one side alone fails here.
describe('the copy of the website\'s geometry', () => {
  it('is the same as web/src/labs/construction.ts', () => {
    const repo = resolve(__dirname, '..', '..', '..');
    const own = (l: string) => l.startsWith('// Copied from') || l.startsWith('// test labs-e') || l.startsWith('import type');
    const body = (file: string) => readFileSync(resolve(repo, file), 'utf8').split('\n').filter((l) => !own(l)).join('\n');
    expect(body('mobile/src/features/labs/bench/construction.ts')).toBe(body('web/src/labs/construction.ts'));
  });
});
