// Ported from web/src/complabs/graphics/graphics.test.ts (the same cases against the app's copy of the logic).
import { checkTask, type LabTask } from '@/features/labs/computer/task';
import type { Colour } from '@/features/labs/computer/graphics/colours';
import { blank, commit, fill, fillPoints, line, linePoints, paintOf, parse, pencil, rect, shapeTo, trail, undo, wrongPixels, type Bitmap, type Paint } from '@/features/labs/computer/graphics/bitmap';
import { briefs, checkDrawTask, guided as drawGuided, practice as drawPractice, type DrawState } from '@/features/labs/computer/graphics/drawTasks';
import { checkPaintTask, checkPictures, guided as paintGuided, pictures, practice as paintPractice } from '@/features/labs/computer/graphics/pictures';
import { answerOf, bitsFor, checkRound, fileSize, mark, practiceRound, readNumber, working, type Question } from '@/features/labs/computer/graphics/resolution';
import {
  add, align, bounds, drawingOf, duplicate, flat, group, hit, leafOf, moveBy, polygon, remove, reorder, select, selectAll, setBox, setFill, setStroke, setText, setWidth, ungroup,
  type Drawing, type Kind, type Shape,
} from '@/features/labs/computer/graphics/vector';

// ------------------------------------------------------------ helpers

const ok = <T>(r: T | string): T => {
  if (typeof r === 'string') throw new Error(`refused: ${r}`);
  return r;
};
const done = <S>(task: LabTask<S>, s: S) => checkTask(task, s).done;
// Paint a whole picture with the pencil, pixel by pixel, as a learner could.
function pencilled(start: Bitmap, target: Bitmap): Bitmap {
  let b = start;
  target.px.forEach((c, i) => { b = pencil(b, { x: i % target.w, y: Math.floor(i / target.w) }, c); });
  return b;
}
const withBmp = (p: Paint, bmp: Bitmap): Paint => commit(p, p.bmp, bmp);
const style = (fill: Colour | null, stroke: Colour | null = null, width = 0) => ({ fill, stroke, width });
const draw = <D extends Drawing>(d: D, kind: Kind, box: { x: number; y: number; w: number; h: number }, fillC: Colour | null, stroke: Colour | null = null, width = 0, text?: string) =>
  add(d, leafOf(kind, box, style(fillC, stroke, width), text));
const idOf = (d: Drawing, pred: (s: Shape) => boolean) => (d.shapes.find(pred) as Shape).id;

// ------------------------------------------------------------ bitmap

describe('the bitmap', () => {
  it('a line is the pixels nearest the true line, with no gaps, from either end', () => {
    expect(linePoints({ x: 0, y: 0 }, { x: 4, y: 2 })).toEqual([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 2 }, { x: 4, y: 2 }]);
    expect(linePoints({ x: 3, y: 3 }, { x: 0, y: 0 })).toHaveLength(4);
    for (const [a, z] of [[{ x: 0, y: 0 }, { x: 9, y: 3 }], [{ x: 7, y: 1 }, { x: 0, y: 8 }]] as const) {
      const pts = linePoints(a, z);
      pts.slice(1).forEach((p, i) => expect(Math.max(Math.abs(p.x - (pts[i] as typeof p).x), Math.abs(p.y - (pts[i] as typeof p).y))).toBe(1));
    }
  });

  it('a rectangle is an outline one pixel thick, or filled, from either pair of corners', () => {
    const o = rect(blank(5, 5), { x: 4, y: 4 }, { x: 0, y: 0 }, 'black', false);
    expect(o.px.filter((c) => c === 'black')).toHaveLength(16);
    expect(o.px[12]).toBe('white');
    expect(rect(blank(5, 5), { x: 1, y: 1 }, { x: 3, y: 3 }, 'red', true).px.filter((c) => c === 'red')).toHaveLength(9);
  });

  it('fill spreads through joined pixels of one colour, not across corners, and leaks through a gap', () => {
    const closed = rect(blank(6, 6), { x: 0, y: 0 }, { x: 5, y: 5 }, 'black', false);
    expect(fill(closed, { x: 2, y: 2 }, 'red').px.filter((c) => c === 'red')).toHaveLength(16);
    // A diagonal of black holds a fill back: corners do not join.
    const diag = line(blank(4, 4), { x: 0, y: 3 }, { x: 3, y: 0 }, 'black');
    expect(fillPoints(diag, { x: 0, y: 0 })).toHaveLength(6);
    // A gap lets it out to the whole page.
    const gap = pencil(closed, { x: 5, y: 2 }, 'white');
    expect(fill(gap, { x: 2, y: 2 }, 'red').px.filter((c) => c === 'red')).toHaveLength(17);
    expect(fill(gap, { x: 2, y: 2 }, 'white')).toBe(gap);
  });

  it('a stroke is undone whole; a stroke that changes nothing is not kept; undo says when there is nothing', () => {
    let p = paintOf(blank(4, 4));
    const before = p.bmp;
    let b = shapeTo(before, 'pencil', { x: 0, y: 0 }, { x: 0, y: 0 }, 'black');
    b = trail(b, 'pencil', { x: 0, y: 0 }, { x: 3, y: 0 }, 'black');
    p = commit(p, before, b);
    expect(p.past).toHaveLength(1);
    expect(p.bmp.px.slice(0, 4)).toEqual(['black', 'black', 'black', 'black']);
    p = commit(p, p.bmp, pencil(p.bmp, { x: 0, y: 0 }, 'black'));
    expect(p.past).toHaveLength(1);
    p = ok(undo(p));
    expect(p.bmp).toBe(before);
    expect(undo(p)).toBe('There is nothing to undo.');
    expect(shapeTo(b, 'eraser', { x: 0, y: 0 }, { x: 1, y: 0 }, 'red').px[1]).toBe('white');
  });

  it('pictures parse to their size, and a wrong letter or a ragged row is refused', () => {
    expect(pictures.nigeria).toMatchObject({ w: 12, h: 6 });
    expect(pictures.traffic).toMatchObject({ w: 8, h: 14 });
    expect(() => parse(['..', '...'])).toThrow();
    expect(() => parse(['.Q'])).toThrow();
  });
});

// ------------------------------------------------------------ paint tasks

describe('the paint tasks', () => {
  const all = [...paintGuided, ...paintPractice, ...checkPictures.map((_, i) => checkPaintTask(i))];

  it('no task is done at its start; each is done by painting its picture', () => {
    for (const t of all) {
      const s = t.start();
      expect(done(t, s)).toBe(false);
      expect(done(t, withBmp(s, pencilled(s.bmp, s.target as Bitmap)))).toBe(true);
    }
  });

  it('one pixel wrong fails, and says which colour is out', () => {
    for (const t of all) {
      const s = t.start();
      const target = s.target as Bitmap;
      const right = pencilled(s.bmp, target);
      const i = target.px.findIndex((c) => c !== 'white');
      const off = withBmp(s, pencil(right, { x: i % target.w, y: Math.floor(i / target.w) }, 'white'));
      expect(done(t, off)).toBe(false);
      const stray = target.px.findIndex((c) => c === 'white');
      if (stray >= 0) expect(done(t, withBmp(s, pencil(right, { x: stray % target.w, y: Math.floor(stray / target.w) }, 'black')))).toBe(false);
      expect(wrongPixels(off.bmp, target)).toEqual([i]);
    }
  });

  it('the flag of Nigeria is two filled rectangles; three stripes of the wrong widths fail', () => {
    const t = paintPractice[0] as LabTask<Paint>;
    const s = t.start();
    let b = rect(s.bmp, { x: 0, y: 0 }, { x: 3, y: 5 }, 'green', true);
    b = rect(b, { x: 8, y: 0 }, { x: 11, y: 5 }, 'green', true);
    expect(done(t, withBmp(s, b))).toBe(true);
    const wide = rect(b, { x: 4, y: 0 }, { x: 4, y: 5 }, 'green', true);
    expect(checkTask(t, withBmp(s, wide)).conditions.filter((c) => !c.met).map((c) => c.says)).toEqual(['Every other pixel is still white']);
  });

  it('the fill task: filled through the gap it leaks and fails; the gap closed first, it passes', () => {
    const t = paintGuided.find((x) => x.id === 'fill') as LabTask<Paint>;
    const s = t.start();
    expect(done(t, withBmp(s, fill(s.bmp, { x: 4, y: 4 }, 'red')))).toBe(false);
    const closed = pencil(s.bmp, { x: 9, y: 4 }, 'black');
    expect(done(t, withBmp(s, fill(closed, { x: 4, y: 4 }, 'red')))).toBe(true);
  });

  it('the line and rectangle tasks are done by the tools themselves', () => {
    const line1 = paintGuided.find((x) => x.id === 'line') as LabTask<Paint>;
    const s = line1.start();
    expect(done(line1, withBmp(s, line(line(s.bmp, { x: 0, y: 0 }, { x: 9, y: 9 }, 'red'), { x: 9, y: 0 }, { x: 0, y: 9 }, 'blue')))).toBe(true);
    const r = paintGuided.find((x) => x.id === 'rect') as LabTask<Paint>;
    const s2 = r.start();
    expect(done(r, withBmp(s2, rect(rect(s2.bmp, { x: 0, y: 0 }, { x: 9, y: 9 }, 'black', false), { x: 6, y: 6 }, { x: 3, y: 3 }, 'yellow', true)))).toBe(true);
    // A square of 5 by 5 is one pixel too many each way.
    expect(done(r, withBmp(s2, rect(rect(s2.bmp, { x: 0, y: 0 }, { x: 9, y: 9 }, 'black', false), { x: 3, y: 3 }, { x: 7, y: 7 }, 'yellow', true)))).toBe(false);
  });

  it('the check paints a different picture on a retake', () => {
    expect(checkPaintTask(0).id).not.toBe(checkPaintTask(1).id);
    expect(checkPaintTask(-1).id).toBe(checkPaintTask(checkPictures.length - 1).id);
  });
});

// ------------------------------------------------------------ vector

describe('the drawing', () => {
  it('adds, chooses, moves and sizes objects; a line keeps no fill and text sizes by its height', () => {
    let d = draw(drawingOf(), 'rect', { x: 100, y: 80, w: -60, h: 40 }, 'red');
    expect(d.shapes[0]).toMatchObject({ x: 40, y: 80, w: 60, h: 40 });
    expect(d.selected).toEqual([1]);
    d = ok(moveBy(d, 10, -5));
    expect(d.shapes[0]).toMatchObject({ x: 50, y: 75 });
    d = ok(setBox(d, { w: 100 }));
    expect(d.shapes[0]).toMatchObject({ w: 100, h: 40 });
    expect(setBox(d, { w: 0 })).toBe('A width or height must be at least 1.');
    d = draw(d, 'line', { x: 0, y: 0, w: 50, h: 50 }, 'blue', null, 0);
    expect(d.shapes[1]).toMatchObject({ fill: null, stroke: 'black', width: 1 });
    expect(setFill(d, 'red')).toBe('A line has no inside to fill. Its colour is its outline colour.');
    expect(setStroke(d, null)).toMatch(/cannot be seen/);
    d = draw(d, 'text', { x: 0, y: 0, w: 0, h: 20 }, 'black', null, 0, 'Hi');
    d = ok(setBox(d, { h: 40 }));
    expect(d.shapes[2]).toMatchObject({ h: 40, w: Math.round(2 * 40 * 0.56) });
    d = ok(setText(d, 'Hello'));
    expect(d.shapes[2]).toMatchObject({ text: 'Hello' });
    expect(setStroke(d, 'red')).toMatch(/text has no outline/);
    expect(moveBy(select(d, null), 1, 1)).toMatch(/Choose an object first/);
  });

  it('clicks choose the frontmost object; Shift adds and takes away; a line is hit near itself', () => {
    let d = draw(drawingOf(), 'rect', { x: 0, y: 0, w: 100, h: 100 }, 'red');
    d = draw(d, 'ellipse', { x: 50, y: 50, w: 100, h: 100 }, 'blue');
    d = draw(d, 'line', { x: 200, y: 0, w: 100, h: 100 }, null, 'black', 2);
    expect(hit(d, { x: 60, y: 60 })).toBe(2);
    expect(hit(d, { x: 10, y: 10 })).toBe(1);
    expect(hit(d, { x: 252, y: 49 })).toBe(3);
    expect(hit(d, { x: 290, y: 10 })).toBeNull();
    d = select(select(d, 1), 2, true);
    expect(d.selected).toEqual([1, 2]);
    expect(select(d, 1, true).selected).toEqual([2]);
    expect(select(d, null).selected).toEqual([]);
  });

  it('outline: none takes it off; a width needs an outline; at least 1', () => {
    let d = draw(drawingOf(), 'rect', { x: 0, y: 0, w: 10, h: 10 }, 'red');
    expect(setWidth(d, 4)).toMatch(/no outline to make thicker/);
    d = ok(setStroke(d, 'black'));
    expect(d.shapes[0]).toMatchObject({ stroke: 'black', width: 2 });
    d = ok(setWidth(d, 6));
    expect(setWidth(d, 0)).toMatch(/at least 1/);
    d = ok(setStroke(d, null));
    expect(d.shapes[0]).toMatchObject({ stroke: null, width: 0 });
  });

  it('order: forward and backward one place, front and back all the way', () => {
    let d = drawingOf(leafOf('rect', { x: 0, y: 0, w: 1, h: 1 }, style('red')), leafOf('rect', { x: 0, y: 0, w: 1, h: 1 }, style('blue')), leafOf('rect', { x: 0, y: 0, w: 1, h: 1 }, style('green')));
    const order = (x: Drawing) => x.shapes.map((s) => s.id);
    d = select(d, 1);
    expect(order(ok(reorder(d, 'forward')))).toEqual([2, 1, 3]);
    expect(order(ok(reorder(d, 'front')))).toEqual([2, 3, 1]);
    expect(order(ok(reorder(select(d, 3), 'backward')))).toEqual([1, 3, 2]);
    expect(order(ok(reorder(select(d, 3), 'back')))).toEqual([3, 1, 2]);
    expect(order(ok(reorder(d, 'backward')))).toEqual([1, 2, 3]);
  });

  it('a group stands where its frontmost member stood, moves and resizes as one, and ungroups', () => {
    let d = drawingOf(leafOf('rect', { x: 0, y: 0, w: 100, h: 100 }, style('red')), leafOf('ellipse', { x: 200, y: 0, w: 50, h: 50 }, style('blue')), leafOf('rect', { x: 0, y: 200, w: 10, h: 10 }, style('green')));
    expect(group(select(d, 1))).toMatch(/two or more objects/);
    d = ok(group(select(select(d, 1), 3, true)));
    expect(d.shapes.map((s) => s.kind)).toEqual(['ellipse', 'group']);
    expect(bounds(d.shapes[1] as Shape)).toEqual({ x: 0, y: 0, w: 100, h: 210 });
    d = ok(setBox(d, { x: 10, w: 200, h: 420 }));
    expect(flat(d).map((p) => p.leaf).filter((l) => l.kind === 'rect').map((l) => [l.x, l.y, l.w, l.h])).toEqual([[10, 0, 200, 200], [10, 400, 20, 20]]);
    expect(hit(d, { x: 15, y: 405 })).toBe(d.shapes[1]?.id);
    expect(ungroup(select(d, 2))).toMatch(/Only a group/);
    d = ok(ungroup(d));
    expect(d.shapes).toHaveLength(3);
    expect(d.selected).toHaveLength(2);
  });

  it('align lines several up with each other, one with the page', () => {
    let d = drawingOf(leafOf('rect', { x: 0, y: 0, w: 100, h: 20 }, style('red')), leafOf('rect', { x: 50, y: 50, w: 20, h: 20 }, style('blue')));
    d = selectAll(d);
    const c = ok(align(d, 'centre'));
    expect(c.shapes.map((s) => (s as { x: number }).x)).toEqual([0, 40]);
    const b = ok(align(d, 'bottom'));
    expect(b.shapes.map((s) => (s as { y: number }).y)).toEqual([50, 50]);
    const one = ok(align(select(d, 2), 'centre'));
    expect((one.shapes[1] as { x: number }).x).toBe(190);
  });

  it('duplicate puts a copy in front, down and to the right, chosen; delete takes the chosen away', () => {
    let d = drawingOf(leafOf('rect', { x: 0, y: 0, w: 10, h: 10 }, style('red')), leafOf('rect', { x: 50, y: 0, w: 10, h: 10 }, style('blue')));
    d = ok(group(selectAll(d)));
    d = ok(duplicate(d));
    expect(d.shapes).toHaveLength(2);
    expect(bounds(d.shapes[1] as Shape)).toEqual({ x: 10, y: 10, w: 60, h: 10 });
    expect(new Set(flat(d).map((p) => p.leaf.id)).size).toBe(4);
    d = ok(remove(d));
    expect(d.shapes).toHaveLength(1);
    expect(remove(d)).toMatch(/Choose an object first/);
  });

  it('a star and a triangle fill their box', () => {
    const star = polygon({ ...leafOf('star', { x: 0, y: 0, w: 100, h: 100 }, style('red')), id: 1 });
    expect(Math.min(...star.map((p) => p.y))).toBeCloseTo(0);
    expect(Math.max(...star.map((p) => p.y))).toBeCloseTo(100);
    expect(polygon({ ...leafOf('triangle', { x: 0, y: 0, w: 100, h: 50 }, style('red')), id: 1 })).toEqual([{ x: 50, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }]);
  });
});

// ------------------------------------------------------------ draw tasks

// A written solution for every drawing task: the moves a learner makes.
const solve: Record<string, (d: DrawState) => DrawState> = {
  shapes: (d) => draw(draw(d, 'rect', { x: 20, y: 20, w: 100, h: 60 }, 'sky'), 'ellipse', { x: 200, y: 50, w: 80, h: 80 }, 'sky'),
  style: (d) => {
    let x = select(d, 1);
    x = ok(setFill(x, 'yellow'));
    x = ok(setWidth(x, 4));
    x = select(x, 2);
    x = ok(setStroke(x, null));
    return ok(setFill(x, 'blue'));
  },
  size: (d) => {
    const x = ok(setBox(select(d, 1), { x: 40, y: 40, w: 100, h: 100 }));
    return ok(setBox(select(x, 2), { x: 240, y: 160 }));
  },
  order: (d) => ok(reorder(select(d, 3), 'backward')),
  group: (d) => {
    let x = ok(group(select(select(d, 2), 3, true)));
    x = ok(duplicate(x));
    return ok(setBox(x, { x: 240, y: 160 }));
  },
  align: (d) => ok(align(select(select(select(d, 2), 3, true), 4, true), 'centre')),
  text: (d) => draw(d, 'text', { x: 120, y: 140, w: 0, h: 20 }, 'blue', null, 0, 'Unity College'),
  club: (d) => {
    let x = draw(d, 'rect', { x: 80, y: 60, w: 240, h: 180 }, 'blue', 'black', 4);
    x = draw(x, 'ellipse', { x: 140, y: 75, w: 120, h: 120 }, 'yellow');
    return draw(x, 'text', { x: 135, y: 207, w: 0, h: 20 }, 'white', null, 0, 'SCIENCE CLUB');
  },
  flag: (d) => {
    let x = draw(d, 'rect', { x: 100, y: 60, w: 60, h: 120 }, 'green', 'black', 2);
    x = ok(duplicate(x));
    x = ok(setBox(x, { x: 160, y: 60 }));
    x = ok(setFill(x, 'white'));
    x = ok(duplicate(x));
    x = ok(setBox(x, { x: 220, y: 60 }));
    x = ok(setFill(x, 'green'));
    x = draw(x, 'line', { x: 100, y: 260, w: 0, h: -200 }, null, 'brown', 6);
    return ok(group(selectAll(x)));
  },
  'check-dawn': (d) => {
    let x = draw(d, 'rect', { x: 0, y: 180, w: 400, h: 120 }, 'green');
    x = draw(x, 'ellipse', { x: 140, y: 60, w: 120, h: 120 }, 'orange');
    x = ok(reorder(x, 'back'));
    return draw(x, 'text', { x: 140, y: 230, w: 0, h: 30 }, 'white', null, 0, 'New Dawn');
  },
  'check-lights': (d) => {
    let x = draw(d, 'rect', { x: 150, y: 30, w: 100, h: 240 }, 'black');
    x = draw(x, 'ellipse', { x: 172, y: 45, w: 60, h: 60 }, 'red');
    x = draw(x, 'ellipse', { x: 165, y: 120, w: 60, h: 60 }, 'yellow');
    x = draw(x, 'ellipse', { x: 175, y: 195, w: 60, h: 60 }, 'green');
    x = ok(align(selectAll(x), 'centre'));
    return ok(group(selectAll(x)));
  },
  'check-merit': (d) => {
    let x = draw(d, 'ellipse', { x: 100, y: 30, w: 200, h: 200 }, 'white', 'black', 6);
    x = draw(x, 'star', { x: 140, y: 70, w: 120, h: 120 }, 'red');
    x = ok(group(selectAll(x)));
    x = draw(x, 'text', { x: 0, y: 250, w: 0, h: 30 }, 'black', null, 0, 'MERIT');
    return ok(align(x, 'centre'));
  },
};

describe('the drawing tasks', () => {
  const all = [...drawGuided, ...drawPractice, ...briefs.map((_, i) => checkDrawTask(i))];

  it('no task is done at its start; each is done by its written solution', () => {
    for (const t of all) {
      const s = t.start();
      expect(done(t, s)).toBe(false);
      const f = solve[t.id];
      expect(f).toBeDefined();
      const end = (f as (d: DrawState) => DrawState)(s);
      expect(checkTask(t, end).conditions.filter((c) => !c.met).map((c) => c.says)).toEqual([]);
      // The picture to copy stays beside the page through every move.
      expect(end.target).toBe(s.target);
    }
  });

  const near = (id: string, wrong: (d: DrawState) => DrawState, says: RegExp) => {
    const t = all.find((x) => x.id === id) as LabTask<DrawState>;
    const end = wrong((solve[id] as (d: DrawState) => DrawState)(t.start()));
    const missed = checkTask(t, end).conditions.filter((c) => !c.met).map((c) => c.says);
    expect(missed.join(' | ')).toMatch(says);
  };

  it('near misses fail, each with what is wrong', () => {
    // The sun sent right to the back, behind the sky as well.
    near('order', (d) => ok(reorder(select(d, idOf(d, (s) => s.kind === 'ellipse' && (s as { fill: string }).fill === 'yellow')), 'back')), /in front of the sky blue rectangle/);
    // Two wheels chosen together but never grouped: the copy has no hub.
    near('group', (d) => ok(ungroup(selectAll(d))), /grouped with its own hub/);
    // A circle 12 units too wide.
    near('size', (d) => ok(setBox(select(d, idOf(d, (s) => s.kind === 'ellipse')), { w: 112 })), /red ellipse is 100 × 100/);
    // An extra object left on the page.
    near('club', (d) => draw(d, 'rect', { x: 0, y: 0, w: 5, h: 5 }, 'red'), /exactly 3 objects/);
    // The text behind the rectangle.
    near('check-dawn', (d) => ok(reorder(select(d, idOf(d, (s) => s.kind === 'text')), 'back')), /NEW DAWN" is in front of the green rectangle/);
    // Chosen together but left ungrouped; one light nudged off the centre line.
    near('check-lights', (d) => ok(ungroup(d)), /grouped together/);
    near('check-lights', (d) => { const x = ok(ungroup(d)); return ok(moveBy(select(x, idOf(x, (s) => s.kind === 'ellipse')), 4, 0)); }, /centres on one upright line, x = 200/);
    // The star sent behind the circle.
    near('check-merit', (d) => { const x = ok(ungroup(select(d, idOf(d, (s) => s.kind === 'group')))); return ok(reorder(select(x, idOf(x, (s) => s.kind === 'star')), 'back')); }, /red star is in front of the white ellipse/);
  });
});

// ------------------------------------------------------------ resolution

describe('pixels and resolution', () => {
  it('works out sizes, colours and depths', () => {
    expect(fileSize(640, 480, 24)).toMatchObject({ pixels: 307200, bits: 7372800, bytes: 921600, kb: 900 });
    expect(bitsFor(256)).toBe(8);
    expect(bitsFor(257)).toBe(9);
    expect(bitsFor(2)).toBe(1);
    expect(answerOf({ kind: 'colours', depth: 24 })).toBe(16777216);
    expect(answerOf({ kind: 'pixels', inW: 4, inH: 3, ppi: 300 })).toBe(1080000);
    expect(answerOf({ kind: 'print', w: 1200, ppi: 300 })).toBe(4);
    expect(answerOf({ kind: 'size', w: 1920, h: 1080, depth: 24, unit: 'MB' })).toBe(5.93);
  });

  it('reads numbers as written, with commas and a unit', () => {
    expect(readNumber('921,600 bytes')).toBe(921600);
    expect(readNumber(' 900KB ')).toBe(900);
    expect(readNumber('5.93')).toBe(5.93);
    expect(readNumber('about 5')).toBeNull();
  });

  it('a wrong size is answered with the slip that gave it', () => {
    const q: Question = { kind: 'size', w: 640, h: 480, depth: 24, unit: 'KB' };
    expect(mark(q, '900').right).toBe(true);
    expect(mark(q, '7200').why).toMatch(/without first dividing by 8/);
    expect(mark(q, '921.6').why).toMatch(/1024 bytes, not 1000/);
    expect(mark(q, '921600').why).toMatch(/size in bytes/);
    expect(mark(q, '300').why).toMatch(/leaves out the colour depth/);
    const mb: Question = { kind: 'size', w: 1920, h: 1080, depth: 24, unit: 'MB' };
    expect(mark(mb, '5.93').right).toBe(true);
    expect(mark(mb, '5.9').right).toBe(false);
    expect(mark(mb, '6075').why).toMatch(/in KB/);
    expect(working(mb)).toEqual([
      'Pixels = width × height = 1,920 × 1,080 = 2,073,600',
      'Bits = pixels × colour depth = 2,073,600 × 24 = 49,766,400 bits',
      'Bytes = bits ÷ 8 = 49,766,400 ÷ 8 = 6,220,800 bytes',
      'KB = bytes ÷ 1024 = 6,220,800 ÷ 1024 = 6,075 KB',
      'MB = KB ÷ 1024 = 6,075 ÷ 1024 = 5.93 MB',
    ]);
  });

  it('colours, depths, pixels and prints: the right answer passes, the usual slips are named', () => {
    expect(mark({ kind: 'colours', depth: 8 }, '16').why).toMatch(/Not 2 × 8/);
    expect(mark({ kind: 'colours', depth: 8 }, '256').right).toBe(true);
    expect(mark({ kind: 'bits', colours: 200 }, '7').why).toMatch(/only 2\^7 = 128/);
    expect(mark({ kind: 'bits', colours: 200 }, '16').why).toMatch(/smallest/);
    expect(mark({ kind: 'pixels', inW: 4, inH: 3, ppi: 100 }, '1200').why).toMatch(/each direction/);
    expect(mark({ kind: 'pixels', inW: 4, inH: 3, ppi: 100 }, '700').why).toMatch(/not added/);
    expect(mark({ kind: 'print', w: 600, ppi: 300 }, '180000').why).toMatch(/Divide/);
    expect(mark({ kind: 'lossy', format: 'JPEG' }, 'lossy').right).toBe(true);
    expect(mark({ kind: 'lossy', format: 'PNG' }, 'lossy').why).toMatch(/lossless/);
    expect(mark({ kind: 'format', case: { id: 'x', says: '', answer: 'SVG', because: 'vector' } }, 'PNG').why).toBe('vector');
  });

  it('every question of many rounds has a working and is right by its own answer', () => {
    for (let seed = 1; seed < 200; seed++) {
      for (const q of [...practiceRound(seed), ...checkRound(seed)]) {
        expect(mark(q, String(answerOf(q))).right).toBe(true);
        expect(working(q).length).toBeGreaterThan(0);
      }
    }
    expect(checkRound(1)).not.toEqual(checkRound(2));
    expect(checkRound(5).map((q) => q.kind)[0]).toBe('size');
  });
});
