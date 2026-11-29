// Copied from web/src/complabs/graphics/drawTasks.ts; keep the two in step.
// The drawing program's tasks. A task is checked from the objects in the
// drawing at the end: what kind each is, where it is and how big (to
// within a few units, as a drawing made by hand to a brief would be
// marked), its colours, which is in front, what is grouped. Never from
// which buttons were pressed. No React here.

import type { Cond, LabTask } from '../task';
import { colourName, type Colour } from './colours';
import { bounds, centre, drawingOf, flat, kinds, leafOf, norm, type Box, type Drawing, type Kind, type Leaf, type Placed, type Shape } from './vector';

// The drawing a task starts from, with the picture to be copied (if any) kept beside it.
export interface DrawState extends Drawing { target: readonly Shape[] | null }
export const stateOf = (d: Drawing, target: Drawing | null = null): DrawState => ({ ...d, target: target ? target.shapes : null });

// Which objects a condition is about: by kind, and by colour or words where given.
export interface Spec { kind: Kind; fill?: Colour | null; stroke?: Colour | null; text?: string }
const same = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();
const fits = (l: Leaf, s: Spec) => l.kind === s.kind && (s.fill === undefined || l.fill === s.fill) && (s.stroke === undefined || l.stroke === s.stroke) && (s.text === undefined || same(l.text ?? '', s.text));
export const find = (d: Drawing, s: Spec): Placed[] => flat(d).filter((p) => fits(p.leaf, s));
export const nameOf = (s: Spec) => (s.kind === 'text' ? `the text "${s.text ?? ''}"` : `the ${s.fill ? `${colourName[s.fill]} ` : ''}${kinds[s.kind]}`);
const Name = (s: Spec) => nameOf(s).replace(/^./, (c) => c.toUpperCase());

// How far, in the page's units, a hand-made drawing may be from the brief.
export const TOL = 6;
const near = (a: number, b: number, tol = TOL) => Math.abs(a - b) <= tol;
const boxNear = (a: Box, b: Box, tol = TOL) => near(a.x, b.x, tol) && near(a.y, b.y, tol) && near(a.w, b.w, tol) && near(a.h, b.h, tol);

type C = Cond<DrawState>;

export const there = (s: Spec): C => ({ says: s.kind === 'text' ? `${Name(s)} is on the page` : `There is ${nameOf(s).replace(/^the /, s.kind === 'ellipse' ? 'an ' : 'a ')}`, met: (d) => find(d, s).length > 0 });

export const count = (n: number): C => ({ says: `There are exactly ${n} objects, with nothing extra`, met: (d) => flat(d).length === n });

export const placed = (s: Spec, b: Box): C => ({
  says: s.kind === 'line'
    ? `${Name(s)} runs from (${b.x}, ${b.y}) to (${b.x + b.w}, ${b.y + b.h})`
    : `${Name(s)} is ${b.w} × ${b.h}, with its top-left corner at (${b.x}, ${b.y})`,
  met: (d) => find(d, s).some(({ leaf }) => {
    if (s.kind !== 'line') return boxNear(norm(leaf), b);
    // A line drawn from either end is the same line.
    const fwd = near(leaf.x, b.x) && near(leaf.y, b.y) && near(leaf.x + leaf.w, b.x + b.w) && near(leaf.y + leaf.h, b.y + b.h);
    const rev = near(leaf.x + leaf.w, b.x) && near(leaf.y + leaf.h, b.y) && near(leaf.x, b.x + b.w) && near(leaf.y, b.y + b.h);
    return fwd || rev;
  }),
});

export const outlined = (s: Spec, colour: Colour | null, width?: number): C => ({
  says: colour === null ? `${Name(s)} has no outline` : `${Name(s)} has a ${colourName[colour]} outline${width ? ` ${width} wide` : ''}`,
  met: (d) => find(d, s).some(({ leaf }) => (colour === null ? leaf.stroke === null : leaf.stroke === colour && (width === undefined || leaf.width === width))),
});

export const textSized = (s: Spec, h: number): C => ({ says: `${Name(s)} is ${h} high`, met: (d) => find(d, s).some(({ leaf }) => near(leaf.h, h, 2)) });

// Front and back: some A is painted after (so over) some B.
export const inFront = (a: Spec, b: Spec): C => ({
  says: `${Name(a)} is in front of ${nameOf(b)}`,
  met: (d) => { const as = find(d, a); const bs = find(d, b); return as.length > 0 && bs.length > 0 && as.some((x) => bs.some((y) => x.order > y.order)); },
});
export const behind = (a: Spec, b: Spec): C => ({ ...inFront(b, a), says: `${Name(a)} is behind ${nameOf(b)}` });

// Within: A's box lies inside B's.
export const within = (a: Spec, b: Spec): C => ({
  says: `${Name(a)} is inside ${nameOf(b)}`,
  met: (d) => find(d, a).some((x) => find(d, b).some((y) => { const p = norm(x.leaf); const q = norm(y.leaf); return p.x >= q.x && p.y >= q.y && p.x + p.w <= q.x + q.w && p.y + p.h <= q.y + q.h; })),
});

// Grouped: all of them in one and the same group (not merely chosen together).
export const grouped = (specs: readonly Spec[], what: string): C => ({
  says: `${what} are grouped together`,
  met: (d) => {
    const tops = specs.map((s) => find(d, s).map((p) => p.top));
    if (tops.some((t) => t.length === 0)) return false;
    const group = d.shapes.find((s) => s.kind === 'group' && tops.every((t) => t.includes(s.id)));
    return group !== undefined;
  },
});

// Lined up: their centres on one upright line (x), within a unit or two.
export const centredAt = (specs: readonly Spec[], x: number, what: string): C => ({
  says: `${what} have their centres on one upright line, x = ${x}`,
  met: (d) => specs.every((s) => find(d, s).some((p) => near(centre(norm(p.leaf)).x, x, 2))),
});
export const lined = (specs: readonly Spec[], what: string): C => ({
  says: `${what} have their centres on one upright line`,
  met: (d) => {
    const xs = specs.map((s) => find(d, s)[0]).map((p) => (p ? centre(norm(p.leaf)).x : NaN));
    return xs.every((x) => Number.isFinite(x)) && Math.max(...xs) - Math.min(...xs) <= 1;
  },
});

// ------------------------------------------------------------ the tasks

const leaf = (kind: Kind, b: Box, fill: Colour | null, stroke: Colour | null = null, width = 0, text?: string) => leafOf(kind, b, { fill, stroke, width }, text);

const rect: Spec = { kind: 'rect' };
const ellipse: Spec = { kind: 'ellipse' };

export const guided: readonly LabTask<DrawState>[] = [
  {
    id: 'shapes', title: 'Drawing shapes',
    ask: 'Draw a rectangle and an ellipse anywhere on the page.',
    start: () => stateOf(drawingOf()),
    conditions: [there(rect), there(ellipse)],
    how: [
      'A vector drawing is made of objects, not pixels: the program keeps each shape as what it is, where it is, its size and its colours.',
      'Choose Rectangle, then press on the page and drag to the opposite corner. A tap alone makes one of a standard size.',
      'Choose Ellipse and do the same. Drawn in a square, an ellipse is a circle.',
    ],
  },
  {
    id: 'style', title: 'Fill and outline',
    ask: 'Give the rectangle a yellow fill and a black outline 4 wide. Take the outline off the ellipse and fill it blue.',
    start: () => stateOf(drawingOf(leaf('rect', { x: 40, y: 80, w: 140, h: 100 }, 'sky', 'black', 2), leaf('ellipse', { x: 230, y: 80, w: 120, h: 120 }, 'sky', 'black', 2))),
    conditions: [{ ...there({ kind: 'rect', fill: 'yellow' }), says: 'The rectangle is filled yellow' }, outlined({ kind: 'rect' }, 'black', 4), { ...there({ kind: 'ellipse', fill: 'blue' }), says: 'The ellipse is filled blue' }, outlined({ kind: 'ellipse' }, null)],
    how: [
      'Choose the Select tool and click an object: handles appear round it. What you set now applies to it.',
      'Fill is the colour inside a shape. Outline is the colour of its edge, and Outline width how thick the edge is.',
      'None as the outline colour takes the outline away.',
    ],
  },
  {
    id: 'size', title: 'Move and resize',
    ask: 'Make the circle 100 by 100 with its top-left corner at (40, 40). Move the square so that its top-left corner is at (240, 160), keeping its size.',
    start: () => stateOf(drawingOf(leaf('ellipse', { x: 150, y: 110, w: 60, h: 60 }, 'red'), leaf('rect', { x: 60, y: 180, w: 80, h: 80 }, 'green'))),
    conditions: [placed({ kind: 'ellipse', fill: 'red' }, { x: 40, y: 40, w: 100, h: 100 }), placed({ kind: 'rect', fill: 'green' }, { x: 240, y: 160, w: 80, h: 80 })],
    how: [
      'Drag an object to move it. Drag a corner handle to resize it. The page is 400 units wide and 300 high, with (0, 0) at its top-left; the grid lines are 20 apart.',
      'For exact numbers, type them in the X, Y, W and H boxes: X and Y are the top-left corner, W and H the width and height.',
      'With an object chosen, the arrow keys move it 1 unit; with Shift, 10.',
    ],
  },
  {
    id: 'order', title: 'Front and back',
    ask: 'The sun should be behind the cloud, but still in front of the blue sky.',
    start: () => stateOf(drawingOf(leaf('rect', { x: 0, y: 0, w: 400, h: 300 }, 'sky'), leaf('ellipse', { x: 150, y: 100, w: 180, h: 90 }, 'white', 'grey', 2), leaf('ellipse', { x: 110, y: 60, w: 100, h: 100 }, 'yellow'))),
    conditions: [behind({ kind: 'ellipse', fill: 'yellow' }, { kind: 'ellipse', fill: 'white' }), inFront({ kind: 'ellipse', fill: 'yellow' }, { kind: 'rect', fill: 'sky' })],
    how: [
      'Objects are painted in order, the last over the others. The list of objects shows the order, front at the top.',
      'Choose the sun and Send backward: it moves one place back, behind the cloud.',
      'Send to back would put it behind the sky as well, where it cannot be seen. Bring it forward again if that happens.',
    ],
  },
  {
    id: 'group', title: 'Group and duplicate',
    ask: 'Group the wheel and its hub. Then duplicate the group and put the copy with its top-left corner at (240, 160), so the car has two wheels.',
    start: () => stateOf(drawingOf(leaf('rect', { x: 40, y: 100, w: 320, h: 90 }, 'red'), leaf('ellipse', { x: 70, y: 160, w: 80, h: 80 }, 'black'), leaf('ellipse', { x: 100, y: 190, w: 20, h: 20 }, 'grey'))),
    conditions: [
      { says: 'There are two wheels, each with its hub in its middle', met: (d) => wheels(d).length === 2 },
      { says: 'Each wheel is grouped with its own hub', met: (d) => { const w = wheels(d); return w.length === 2 && w.every((x) => x.grouped); } },
      placed({ kind: 'ellipse', fill: 'black' }, { x: 240, y: 160, w: 80, h: 80 }),
      placed({ kind: 'ellipse', fill: 'black' }, { x: 70, y: 160, w: 80, h: 80 }),
    ],
    how: [
      'Click the wheel, then hold Shift and click the hub (on a phone: Add to selection, then tap it). Both are chosen. Choose Group.',
      'Now a click on either chooses both, and they move and resize as one. Ungroup takes them apart again.',
      'Duplicate makes a copy a little down and to the right. Type 240 and 160 in its X and Y, or drag it there.',
    ],
  },
  {
    id: 'align', title: 'Align',
    ask: 'Line up the three lights one above the other, on the same centre line, using Align centre.',
    start: () => stateOf(drawingOf(leaf('rect', { x: 150, y: 20, w: 100, h: 260 }, 'black'), leaf('ellipse', { x: 160, y: 35, w: 60, h: 60 }, 'red'), leaf('ellipse', { x: 185, y: 120, w: 60, h: 60 }, 'yellow'), leaf('ellipse', { x: 170, y: 205, w: 60, h: 60 }, 'green'))),
    conditions: [lined([{ kind: 'ellipse', fill: 'red' }, { kind: 'ellipse', fill: 'yellow' }, { kind: 'ellipse', fill: 'green' }], 'The red, yellow and green lights')],
    how: [
      'Choose the three lights together: click one, then Shift and click the others.',
      'Align centre moves each so that their centres are on one upright line. Align left, right, top, middle and bottom line up those edges instead.',
      'With one object chosen, Align lines it up with the page instead: Align centre puts it in the middle of the page\'s width.',
    ],
  },
  {
    id: 'text', title: 'Text',
    ask: 'Add the text "Unity College" in blue, 20 high, with its top-left corner at (120, 140).',
    start: () => stateOf(drawingOf(leaf('rect', { x: 100, y: 120, w: 200, h: 60 }, 'yellow', 'blue', 2))),
    conditions: [there({ kind: 'text', text: 'Unity College' }), { ...there({ kind: 'text', text: 'Unity College', fill: 'blue' }), says: 'The text is blue' }, textSized({ kind: 'text', text: 'Unity College' }, 20),
      { says: 'Its top-left corner is at (120, 140)', met: (d) => find(d, { kind: 'text', text: 'Unity College' }).some(({ leaf: l }) => near(l.x, 120) && near(l.y, 140)) },
      inFront({ kind: 'text', text: 'Unity College' }, rect)],
    how: [
      'Choose Text and click where the words should start. Type the words in the Text box.',
      'Text is coloured with Fill. Its size is its height, H.',
      'In a vector drawing the words stay words: they can be changed at any time, and stay sharp at any size.',
    ],
  },
];

// The wheels of the group task: each black ellipse, whether a grey hub sits
// at its middle, and whether the two are one group.
function wheels(d: Drawing) {
  const hubs = find(d, { kind: 'ellipse', fill: 'grey' });
  return find(d, { kind: 'ellipse', fill: 'black' }).flatMap((w) => {
    const c = centre(norm(w.leaf));
    const hub = hubs.find((h) => { const k = centre(norm(h.leaf)); return near(k.x, c.x, 2) && near(k.y, c.y, 2); });
    if (!hub) return [];
    return [{ grouped: hub.top === w.top && hub.top !== w.leaf.id }];
  });
}

const club = drawingOf(
  leaf('rect', { x: 80, y: 60, w: 240, h: 180 }, 'blue', 'black', 4),
  leaf('ellipse', { x: 140, y: 75, w: 120, h: 120 }, 'yellow'),
  leaf('text', { x: 133, y: 205, w: 0, h: 20 }, 'white', null, 0, 'SCIENCE CLUB'),
);
const flag = drawingOf(
  leaf('rect', { x: 100, y: 60, w: 60, h: 120 }, 'green', 'black', 2),
  leaf('rect', { x: 160, y: 60, w: 60, h: 120 }, 'white', 'black', 2),
  leaf('rect', { x: 220, y: 60, w: 60, h: 120 }, 'green', 'black', 2),
  leaf('line', { x: 100, y: 60, w: 0, h: 200 }, null, 'brown', 6),
);
const clubText: Spec = { kind: 'text', text: 'SCIENCE CLUB' };

export const practice: readonly LabTask<DrawState>[] = [
  {
    id: 'club', title: 'A club\'s badge',
    ask: 'Draw the Science Club\'s badge, as in the picture beside the page.',
    given: ['A blue rectangle 240 × 180, top-left at (80, 60), black outline 4', 'A yellow circle 120 × 120, top-left at (140, 75), no outline', 'The text "SCIENCE CLUB", white, 20 high, on the rectangle below the circle'],
    start: () => stateOf(drawingOf(), club),
    conditions: [
      placed({ kind: 'rect', fill: 'blue' }, { x: 80, y: 60, w: 240, h: 180 }), outlined({ kind: 'rect', fill: 'blue' }, 'black', 4),
      placed({ kind: 'ellipse', fill: 'yellow' }, { x: 140, y: 75, w: 120, h: 120 }), outlined({ kind: 'ellipse', fill: 'yellow' }, null),
      { ...there({ ...clubText, fill: 'white' }), says: 'The text "SCIENCE CLUB" is there, in white' }, textSized(clubText, 20),
      within(clubText, { kind: 'rect', fill: 'blue' }), { says: 'The text is below the circle', met: (d) => find(d, clubText).some((t) => find(d, { kind: 'ellipse', fill: 'yellow' }).some((e) => norm(t.leaf).y >= bounds(e.leaf).y + bounds(e.leaf).h - 2)) },
      inFront(clubText, { kind: 'rect', fill: 'blue' }), inFront({ kind: 'ellipse', fill: 'yellow' }, { kind: 'rect', fill: 'blue' }),
      count(3),
    ],
    how: [
      'Draw the big shape first, at the back. Things drawn later go in front of it.',
      'Set each one\'s numbers in X, Y, W and H. A circle is an ellipse with W and H the same.',
      'Add the text last, then drag it under the circle.',
    ],
  },
  {
    id: 'flag', title: 'A flag on a pole',
    ask: 'Draw the flag on its pole, as in the picture, and group the four parts so the flag moves as one.',
    given: ['Three rectangles 60 × 120, top-left at (100, 60), (160, 60) and (220, 60): green, white, green, each with a black outline 2', 'A brown line 6 wide from (100, 60) down to (100, 260)', 'All four grouped'],
    start: () => stateOf(drawingOf(), flag),
    conditions: [
      placed({ kind: 'rect', fill: 'green' }, { x: 100, y: 60, w: 60, h: 120 }), placed({ kind: 'rect', fill: 'white' }, { x: 160, y: 60, w: 60, h: 120 }), placed({ kind: 'rect', fill: 'green' }, { x: 220, y: 60, w: 60, h: 120 }),
      { says: 'Each stripe has a black outline 2 wide', met: (d) => find(d, rect).length > 0 && find(d, rect).every((p) => p.leaf.stroke === 'black' && p.leaf.width === 2) },
      placed({ kind: 'line', stroke: 'brown' }, { x: 100, y: 60, w: 0, h: 200 }), { says: 'The pole is 6 wide', met: (d) => find(d, { kind: 'line', stroke: 'brown' }).some((p) => p.leaf.width === 6) },
      grouped([{ kind: 'rect', fill: 'green' }, { kind: 'rect', fill: 'white' }, { kind: 'line', stroke: 'brown' }], 'The stripes and the pole'),
      { says: 'Both green stripes are in that group too', met: (d) => { const g = find(d, { kind: 'rect', fill: 'green' }); return g.length === 2 && g[0]?.top === g[1]?.top && g[0]?.top !== g[0]?.leaf.id; } },
      count(4),
    ],
    how: [
      'Draw one stripe with its outline and set its numbers, then Duplicate it twice and set each copy\'s X and fill.',
      'Choose Line for the pole: drag from the top to the bottom, then set its outline colour and width.',
      'Choose all four (Shift and click, or Select all) and Group.',
    ],
  },
];

// ------------------------------------------------------------ the check

const dawnText: Spec = { kind: 'text', text: 'NEW DAWN' };
const meritText: Spec = { kind: 'text', text: 'MERIT' };
const lights: readonly Spec[] = [{ kind: 'ellipse', fill: 'red' }, { kind: 'ellipse', fill: 'yellow' }, { kind: 'ellipse', fill: 'green' }];

export interface Brief { id: string; ask: string; given: readonly string[]; picture: Drawing; conditions: readonly C[] }

export const briefs: readonly Brief[] = [
  {
    id: 'dawn', ask: 'Draw the New Dawn logo to this brief: a sun rising from behind a green hill.',
    given: ['An orange circle 120 × 120, top-left at (140, 60), no outline', 'A green rectangle 400 × 120, top-left at (0, 180), no outline, in front of the sun', 'The text "NEW DAWN", white, 30 high, on the green rectangle'],
    picture: drawingOf(leaf('ellipse', { x: 140, y: 60, w: 120, h: 120 }, 'orange'), leaf('rect', { x: 0, y: 180, w: 400, h: 120 }, 'green'), leaf('text', { x: 133, y: 225, w: 0, h: 30 }, 'white', null, 0, 'NEW DAWN')),
    conditions: [
      placed({ kind: 'ellipse', fill: 'orange' }, { x: 140, y: 60, w: 120, h: 120 }), outlined({ kind: 'ellipse', fill: 'orange' }, null),
      placed({ kind: 'rect', fill: 'green' }, { x: 0, y: 180, w: 400, h: 120 }), outlined({ kind: 'rect', fill: 'green' }, null),
      behind({ kind: 'ellipse', fill: 'orange' }, { kind: 'rect', fill: 'green' }),
      { ...there({ ...dawnText, fill: 'white' }), says: 'The text "NEW DAWN" is there, in white' }, textSized(dawnText, 30), within(dawnText, { kind: 'rect', fill: 'green' }), inFront(dawnText, { kind: 'rect', fill: 'green' }),
      count(3),
    ],
  },
  {
    id: 'lights', ask: 'Draw a traffic light to this brief, grouped so that it moves as one.',
    given: ['A black rectangle 100 × 240, top-left at (150, 30)', 'Three circles 60 × 60, red at the top, yellow, green at the bottom, their tops at y = 45, 120 and 195', 'The circles\' centres on the rectangle\'s centre line, x = 200', 'All four grouped'],
    picture: drawingOf(leaf('rect', { x: 150, y: 30, w: 100, h: 240 }, 'black'), leaf('ellipse', { x: 170, y: 45, w: 60, h: 60 }, 'red'), leaf('ellipse', { x: 170, y: 120, w: 60, h: 60 }, 'yellow'), leaf('ellipse', { x: 170, y: 195, w: 60, h: 60 }, 'green')),
    conditions: [
      placed({ kind: 'rect', fill: 'black' }, { x: 150, y: 30, w: 100, h: 240 }),
      placed({ kind: 'ellipse', fill: 'red' }, { x: 170, y: 45, w: 60, h: 60 }), placed({ kind: 'ellipse', fill: 'yellow' }, { x: 170, y: 120, w: 60, h: 60 }), placed({ kind: 'ellipse', fill: 'green' }, { x: 170, y: 195, w: 60, h: 60 }),
      centredAt(lights, 200, 'The three circles'),
      ...lights.map((l) => inFront(l, { kind: 'rect', fill: 'black' })),
      grouped([{ kind: 'rect', fill: 'black' }, ...lights], 'The rectangle and the three circles'),
      count(4),
    ],
  },
  {
    id: 'merit', ask: 'Draw the merit badge to this brief.',
    given: ['A white circle 200 × 200, top-left at (100, 30), black outline 6', 'A red star 120 × 120, top-left at (140, 70), in front of the circle', 'The circle and the star grouped', 'The text "MERIT", black, 30 high, its top at y = 250, centred across the page'],
    picture: drawingOf(leaf('ellipse', { x: 100, y: 30, w: 200, h: 200 }, 'white', 'black', 6), leaf('star', { x: 140, y: 70, w: 120, h: 120 }, 'red'), leaf('text', { x: 158, y: 250, w: 0, h: 30 }, 'black', null, 0, 'MERIT')),
    conditions: [
      placed({ kind: 'ellipse', fill: 'white' }, { x: 100, y: 30, w: 200, h: 200 }), outlined({ kind: 'ellipse', fill: 'white' }, 'black', 6),
      placed({ kind: 'star', fill: 'red' }, { x: 140, y: 70, w: 120, h: 120 }), inFront({ kind: 'star', fill: 'red' }, { kind: 'ellipse', fill: 'white' }),
      grouped([{ kind: 'ellipse', fill: 'white' }, { kind: 'star', fill: 'red' }], 'The circle and the star'),
      { ...there({ ...meritText, fill: 'black' }), says: 'The text "MERIT" is there, in black' }, textSized(meritText, 30),
      { says: 'The text\'s top is at y = 250 and it is centred across the page', met: (d) => find(d, meritText).some(({ leaf: l }) => near(l.y, 250) && near(centre(norm(l)).x, 200)) },
      count(3),
    ],
  },
];

export const checkDrawTask = (n: number): LabTask<DrawState> => {
  const b = briefs[((n % briefs.length) + briefs.length) % briefs.length] as Brief;
  return { id: `check-${b.id}`, title: 'A drawing', ask: b.ask, given: b.given, start: () => stateOf(drawingOf(), b.picture), conditions: b.conditions, how: [] };
};

