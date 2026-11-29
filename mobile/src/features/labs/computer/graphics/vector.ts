// Copied from web/src/complabs/graphics/vector.ts; keep the two in step.
// The drawing program's picture: a vector drawing, a list of objects
// (rectangle, ellipse, triangle, star, line, text), each kept as what it
// is and where (its box, fill, outline), not as pixels. The order of the
// list is the order they are painted: the last is in front. Objects can be
// grouped, so that they move and resize as one. Every operation returns a
// new drawing, or the reason it cannot be done in the learner's words.
// No React here.

import { colourName, type Colour } from './colours';

// The page, in the program's own units (as points on a printed page).
export const PAGE = { w: 400, h: 300 } as const;
// Where a drag lands is rounded to this many units, as a drawing program's
// "snap to grid": a finger can then place a shape exactly.
export const SNAP = 5;

export type Kind = 'rect' | 'ellipse' | 'triangle' | 'star' | 'line' | 'text';
export const kinds: Record<Kind, string> = { rect: 'rectangle', ellipse: 'ellipse', triangle: 'triangle', star: 'star', line: 'line', text: 'text' };

export interface Box { x: number; y: number; w: number; h: number }

export interface Leaf extends Box {
  id: number;
  kind: Kind;
  // A line runs from (x, y) to (x + w, y + h), so its w and h may be
  // negative; every other object's box has its top-left at (x, y).
  fill: Colour | null;
  stroke: Colour | null;
  // The outline's width in units; 0 with no outline.
  width: number;
  // Text only: the words. Its h is the size of the letters.
  text?: string;
}
export interface Group { id: number; kind: 'group'; children: readonly Shape[] }
export type Shape = Leaf | Group;

export interface Drawing {
  // Back to front.
  shapes: readonly Shape[];
  // The objects chosen (top-level ones: choosing a grouped object chooses its group).
  selected: readonly number[];
  nextId: number;
}

export const isGroup = (s: Shape): s is Group => s.kind === 'group';

// A text's width follows its letters: a drawing program sets the width of
// a line of text from its font, and the learner sizes text by its height.
export const textWidth = (text: string, h: number) => Math.max(1, Math.round(text.length * h * 0.56));

// ------------------------------------------------------------ geometry

// A box with its corners in order (a line's may be drawn right to left).
export const norm = (b: Box): Box => ({ x: Math.min(b.x, b.x + b.w), y: Math.min(b.y, b.y + b.h), w: Math.abs(b.w), h: Math.abs(b.h) });

export function bounds(s: Shape): Box {
  if (!isGroup(s)) return norm(s);
  return union(s.children.map(bounds));
}
export function union(boxes: readonly Box[]): Box {
  if (boxes.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const r = Math.max(...boxes.map((b) => b.x + b.w));
  const b2 = Math.max(...boxes.map((b) => b.y + b.h));
  return { x, y, w: r - x, h: b2 - y };
}
export const centre = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

const round = (n: number) => Math.round(n * 100) / 100;

function shift(s: Shape, dx: number, dy: number): Shape {
  if (isGroup(s)) return { ...s, children: s.children.map((c) => shift(c, dx, dy)) };
  return { ...s, x: round(s.x + dx), y: round(s.y + dy) };
}

// An object stretched from one box to another: a group's members keep
// their places within it, as when a grouped drawing is resized.
function refit(s: Shape, from: Box, to: Box): Shape {
  const sx = from.w === 0 ? 1 : to.w / from.w;
  const sy = from.h === 0 ? 1 : to.h / from.h;
  const map = (b: Leaf): Leaf => {
    const next = { ...b, x: round(to.x + (b.x - from.x) * sx), y: round(to.y + (b.y - from.y) * sy), w: round(b.w * sx), h: round(b.h * sy) };
    return next.kind === 'text' ? { ...next, w: textWidth(next.text ?? '', next.h) } : next;
  };
  if (isGroup(s)) return { ...s, children: s.children.map((c) => refit(c, from, to)) };
  return map(s);
}

// Every object, groups opened, front last, with the top-level object it belongs to.
export interface Placed { leaf: Leaf; top: number; order: number }
export function flat(d: Drawing): Placed[] {
  const out: Placed[] = [];
  const walk = (s: Shape, top: number) => {
    if (isGroup(s)) s.children.forEach((c) => walk(c, top));
    else out.push({ leaf: s, top, order: out.length });
  };
  d.shapes.forEach((s) => walk(s, s.id));
  return out;
}

// The object at a point on the page, front first: what a click there chooses.
export function hit(d: Drawing, p: { x: number; y: number }): number | null {
  for (const placed of flat(d).reverse()) {
    const l = placed.leaf;
    const b = norm(l);
    // A thin line is hard to click: it counts within a few units of itself.
    const pad = l.kind === 'line' ? Math.max(6, l.width) : l.width / 2;
    if (p.x < b.x - pad || p.x > b.x + b.w + pad || p.y < b.y - pad || p.y > b.y + b.h + pad) continue;
    if (l.kind === 'line') {
      const len = Math.hypot(l.w, l.h) || 1;
      const dist = Math.abs(l.h * (p.x - l.x) - l.w * (p.y - l.y)) / len;
      if (dist > pad) continue;
    }
    return placed.top;
  }
  return null;
}

// ------------------------------------------------------------ making

export interface Style { fill: Colour | null; stroke: Colour | null; width: number }
export const drawingOf = (...shapes: Omit<Leaf, 'id'>[]): Drawing => ({ shapes: shapes.map((s, i) => ({ ...s, id: i + 1 })), selected: [], nextId: shapes.length + 1 });

// A new object's own look: a line has an outline and no inside; text is
// coloured by its fill and has no outline.
export function leafOf(kind: Kind, box: Box, style: Style, text?: string): Omit<Leaf, 'id'> {
  if (kind === 'line') return { kind, ...box, fill: null, stroke: style.stroke ?? 'black', width: Math.max(1, style.width) };
  if (kind === 'text') {
    const words = text ?? 'Text';
    const h = Math.max(10, Math.abs(box.h));
    return { kind, x: box.x, y: box.y, w: textWidth(words, h), h, fill: style.fill ?? 'black', stroke: null, width: 0, text: words };
  }
  const b = norm(box);
  return { kind, ...b, fill: style.fill, stroke: style.stroke, width: style.stroke ? style.width : 0 };
}

export function add<D extends Drawing>(d: D, leaf: Omit<Leaf, 'id'>): D {
  const id = d.nextId;
  return { ...d, shapes: [...d.shapes, { ...leaf, id }], selected: [id], nextId: id + 1 };
}

// A click on an object chooses it; with Shift (or "Add to selection" on a
// phone) it is added to, or taken from, what is chosen. A click on the
// empty page chooses nothing.
export function select<D extends Drawing>(d: D, id: number | null, adding = false): D {
  if (id === null) return adding ? d : { ...d, selected: [] };
  if (!d.shapes.some((s) => s.id === id)) return d;
  if (!adding) return { ...d, selected: [id] };
  return { ...d, selected: d.selected.includes(id) ? d.selected.filter((x) => x !== id) : [...d.selected, id] };
}
export const selectAll = <D extends Drawing>(d: D): D => ({ ...d, selected: d.shapes.map((s) => s.id) });

const chosen = (d: Drawing): Shape[] => d.shapes.filter((s) => d.selected.includes(s.id));
const NONE = 'Choose an object first: click it, or pick it in the list of objects.';

export function moveBy<D extends Drawing>(d: D, dx: number, dy: number): D | string {
  if (d.selected.length === 0) return NONE;
  return { ...d, shapes: d.shapes.map((s) => (d.selected.includes(s.id) ? shift(s, dx, dy) : s)) };
}

// The chosen object's position and size typed in, or dragged by a corner.
// A line's box keeps its direction; a text's width follows its height.
export function setBox<D extends Drawing>(d: D, patch: Partial<Box>): D | string {
  const [only, ...more] = chosen(d);
  if (!only) return NONE;
  if (more.length > 0) return 'Size and position are for one object at a time. Group them first to size them as one.';
  const from = isGroup(only) ? bounds(only) : (only as Leaf);
  const to = { ...from, ...patch };
  if ((isGroup(only) || only.kind !== 'line') && (to.w < 1 || to.h < 1)) return 'A width or height must be at least 1.';
  if (!isGroup(only) && only.kind === 'line' && to.w === 0 && to.h === 0) return 'A line must have some length.';
  // A single object takes the numbers as given; a group is stretched, its members with it.
  const next: Shape = isGroup(only) ? refit(only, from, to) : only.kind === 'text' ? { ...only, ...to, w: textWidth(only.text ?? '', to.h) } : { ...only, ...to };
  return { ...d, shapes: d.shapes.map((s) => (s.id === only.id ? next : s)) };
}

function restyle(s: Shape, f: (l: Leaf) => Leaf): Shape {
  return isGroup(s) ? { ...s, children: s.children.map((c) => restyle(c, f)) } : f(s);
}
const leavesOf = (s: Shape): Leaf[] => (isGroup(s) ? s.children.flatMap(leavesOf) : [s]);

// Fill colour: the inside of a shape, or the colour of text. A line has no
// inside, so it is refused rather than quietly ignored.
export function setFill<D extends Drawing>(d: D, fill: Colour | null): D | string {
  const all = chosen(d);
  if (all.length === 0) return NONE;
  const leaves = all.flatMap(leavesOf);
  if (leaves.every((l) => l.kind === 'line')) return 'A line has no inside to fill. Its colour is its outline colour.';
  if (fill === null && leaves.every((l) => l.kind === 'text')) return 'Text needs a fill: it is the colour of the letters.';
  return { ...d, shapes: d.shapes.map((s) => (d.selected.includes(s.id) ? restyle(s, (l) => (l.kind === 'line' || (l.kind === 'text' && fill === null) ? l : { ...l, fill })) : s)) };
}

// Outline colour and width. A line with no outline would be invisible, so
// a line keeps one.
export function setStroke<D extends Drawing>(d: D, stroke: Colour | null, width?: number): D | string {
  const all = chosen(d);
  if (all.length === 0) return NONE;
  const leaves = all.flatMap(leavesOf);
  if (leaves.every((l) => l.kind === 'text')) return 'This lab\'s text has no outline. Change its colour with Fill.';
  if (stroke === null && leaves.every((l) => l.kind === 'line')) return 'A line with no outline cannot be seen. Delete it instead, or give it a colour.';
  return {
    ...d,
    shapes: d.shapes.map((s) => (d.selected.includes(s.id) ? restyle(s, (l) => {
      if (l.kind === 'text') return l;
      if (stroke === null) return l.kind === 'line' ? l : { ...l, stroke: null, width: 0 };
      return { ...l, stroke, width: width ?? (l.width || 2) };
    }) : s)),
  };
}
export function setWidth<D extends Drawing>(d: D, width: number): D | string {
  const all = chosen(d);
  if (all.length === 0) return NONE;
  if (width < 1) return 'An outline is at least 1 unit wide. For no outline, choose None as its colour.';
  const leaves = all.flatMap(leavesOf);
  if (!leaves.some((l) => l.stroke !== null)) return 'There is no outline to make thicker. Give it an outline colour first.';
  return { ...d, shapes: d.shapes.map((s) => (d.selected.includes(s.id) ? restyle(s, (l) => (l.stroke ? { ...l, width } : l)) : s)) };
}

export function setText<D extends Drawing>(d: D, text: string): D | string {
  const [only] = chosen(d);
  if (!only || isGroup(only) || only.kind !== 'text' || d.selected.length !== 1) return 'Choose one text object to type into.';
  return { ...d, shapes: d.shapes.map((s) => (s.id === only.id ? { ...only, text, w: textWidth(text, only.h) } : s)) };
}

// ------------------------------------------------------------ order

// Bring forward and send backward move the chosen object one place in
// the order of painting; to the front and to the back, all the way.
export function reorder<D extends Drawing>(d: D, how: 'forward' | 'backward' | 'front' | 'back'): D | string {
  if (d.selected.length === 0) return NONE;
  const list = [...d.shapes];
  const picked = (s: Shape) => d.selected.includes(s.id);
  if (how === 'front' || how === 'back') {
    const mine = list.filter(picked);
    const rest = list.filter((s) => !picked(s));
    return { ...d, shapes: how === 'front' ? [...rest, ...mine] : [...mine, ...rest] };
  }
  // One step: each chosen object swaps with the unchosen neighbour on that side.
  if (how === 'forward') {
    for (let i = list.length - 2; i >= 0; i--) if (picked(list[i] as Shape) && !picked(list[i + 1] as Shape)) [list[i], list[i + 1]] = [list[i + 1] as Shape, list[i] as Shape];
  } else {
    for (let i = 1; i < list.length; i++) if (picked(list[i] as Shape) && !picked(list[i - 1] as Shape)) [list[i], list[i - 1]] = [list[i - 1] as Shape, list[i] as Shape];
  }
  return { ...d, shapes: list };
}

// ------------------------------------------------------------ group

// The chosen objects made one: the group stands where the frontmost of
// them stood, and its members keep their order among themselves.
export function group<D extends Drawing>(d: D): D | string {
  if (d.selected.length < 2) return 'Grouping needs two or more objects. Hold Shift and click each one (on a phone, Add to selection), then Group.';
  const members = d.shapes.filter((s) => d.selected.includes(s.id));
  const g: Group = { id: d.nextId, kind: 'group', children: members };
  const last = Math.max(...members.map((m) => d.shapes.indexOf(m)));
  const shapes: Shape[] = [];
  d.shapes.forEach((s, i) => {
    if (i === last) shapes.push(g);
    else if (!d.selected.includes(s.id)) shapes.push(s);
  });
  return { ...d, shapes, selected: [g.id], nextId: d.nextId + 1 };
}
export function ungroup<D extends Drawing>(d: D): D | string {
  const groups = chosen(d).filter(isGroup);
  if (groups.length === 0) return 'Only a group can be ungrouped. Choose a group first.';
  const shapes = d.shapes.flatMap((s) => (groups.includes(s as Group) ? [...(s as Group).children] : [s]));
  return { ...d, shapes, selected: groups.flatMap((g) => g.children.map((c) => c.id)) };
}

// ------------------------------------------------------------ align

export type Align = 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom';
export const aligns: Record<Align, string> = { left: 'Align left', centre: 'Align centre', right: 'Align right', top: 'Align top', middle: 'Align middle', bottom: 'Align bottom' };

// Several objects line up with each other (on the edge or centre line of
// all of them together); one object alone lines up with the page.
export function align<D extends Drawing>(d: D, how: Align): D | string {
  const all = chosen(d);
  if (all.length === 0) return NONE;
  const frame = all.length === 1 ? { x: 0, y: 0, w: PAGE.w, h: PAGE.h } : union(all.map(bounds));
  return {
    ...d,
    shapes: d.shapes.map((s) => {
      if (!d.selected.includes(s.id)) return s;
      const b = bounds(s);
      const dx = how === 'left' ? frame.x - b.x : how === 'right' ? frame.x + frame.w - (b.x + b.w) : how === 'centre' ? frame.x + frame.w / 2 - (b.x + b.w / 2) : 0;
      const dy = how === 'top' ? frame.y - b.y : how === 'bottom' ? frame.y + frame.h - (b.y + b.h) : how === 'middle' ? frame.y + frame.h / 2 - (b.y + b.h / 2) : 0;
      return shift(s, dx, dy);
    }),
  };
}

// ------------------------------------------------------------ copy, delete

function renumber(s: Shape, next: () => number): Shape {
  return isGroup(s) ? { ...s, id: next(), children: s.children.map((c) => renumber(c, next)) } : { ...s, id: next() };
}
// Duplicate: a copy of each chosen object, a little down and to the right
// of it and in front of everything, chosen in place of the originals.
export function duplicate<D extends Drawing>(d: D): D | string {
  const all = chosen(d);
  if (all.length === 0) return NONE;
  let n = d.nextId;
  const next = () => n++;
  const copies = all.map((s) => shift(renumber(s, next), 10, 10));
  return { ...d, shapes: [...d.shapes, ...copies], selected: copies.map((c) => c.id), nextId: n };
}
export function remove<D extends Drawing>(d: D): D | string {
  if (d.selected.length === 0) return NONE;
  return { ...d, shapes: d.shapes.filter((s) => !d.selected.includes(s.id)), selected: [] };
}

// ------------------------------------------------------------ naming

// An object in words, for the list of objects and for screen readers:
// "Rectangle, green, black outline 4" or "Group of 3".
export function describe(s: Shape): string {
  if (isGroup(s)) return `Group of ${leavesOf(s).length}`;
  const name = kinds[s.kind].replace(/^./, (c) => c.toUpperCase());
  if (s.kind === 'text') return `Text "${s.text ?? ''}", ${s.fill ? colourName[s.fill] : 'no colour'}`;
  if (s.kind === 'line') return `Line, ${s.stroke ? colourName[s.stroke] : 'no colour'} ${s.width}`;
  const fill = s.fill ? colourName[s.fill] : 'no fill';
  const outline = s.stroke ? `, ${colourName[s.stroke]} outline ${s.width}` : '';
  return `${name}, ${fill}${outline}`;
}

// The points of a star (five, upright) or a triangle (upright, isosceles)
// in its box, for drawing it.
export function polygon(l: Leaf): { x: number; y: number }[] {
  const b = norm(l);
  if (l.kind === 'triangle') return [{ x: b.x + b.w / 2, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h }];
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 1 : 0.4;
    // A regular star's points do not reach the bottom of a square box, so it is stretched to fill it.
    pts.push({ x: b.x + b.w / 2 + (Math.cos(a) * r * b.w) / 2, y: b.y + ((Math.sin(a) * r + 1) / 1.809) * b.h });
  }
  return pts;
}

export const snap = (n: number) => Math.round(n / SNAP) * SNAP;
