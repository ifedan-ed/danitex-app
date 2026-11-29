// Copied from web/src/complabs/graphics/bitmap.ts; keep the two in step.
// The paint program's picture: a bitmap, a grid of pixels each holding one
// colour, and the tools a paint program has (pencil, eraser, line,
// rectangle, fill, colour picker) as functions on it, with undo. Every
// operation returns a new bitmap; nothing here knows about React or the
// screen. This is what "a bitmap image is made of pixels" means, done.

import type { Cond } from '../task';
import { colourName, letter, type Colour } from './colours';

export interface Bitmap {
  w: number;
  h: number;
  // Row by row from the top-left pixel: px[y * w + x].
  px: readonly Colour[];
}

export interface Point { x: number; y: number }

export function blank(w: number, h: number, colour: Colour = 'white'): Bitmap {
  return { w, h, px: Array.from({ length: w * h }, () => colour) };
}

// A picture written as rows of letters (colours.ts `letter`), as the
// lab's pictures are kept in the source: every row the same length.
export function parse(rows: readonly string[]): Bitmap {
  const w = rows[0]?.length ?? 0;
  const px: Colour[] = [];
  for (const row of rows) {
    if (row.length !== w) throw new Error(`bitmap.parse: row "${row}" is not ${w} pixels wide`);
    for (const ch of row) {
      const c = letter[ch];
      if (!c) throw new Error(`bitmap.parse: no colour for "${ch}"`);
      px.push(c);
    }
  }
  return { w, h: rows.length, px };
}

export const inside = (b: Bitmap, p: Point) => p.x >= 0 && p.y >= 0 && p.x < b.w && p.y < b.h;
export const at = (b: Bitmap, p: Point): Colour | undefined => (inside(b, p) ? b.px[p.y * b.w + p.x] : undefined);

// Pixels set to a colour, all at once: one new bitmap, however many pixels.
function paint(b: Bitmap, points: Iterable<Point>, colour: Colour): Bitmap {
  let px: Colour[] | null = null;
  for (const p of points) {
    if (!inside(b, p)) continue;
    const i = p.y * b.w + p.x;
    if (b.px[i] === colour) continue;
    px ??= [...b.px];
    px[i] = colour;
  }
  // Nothing changed: the same bitmap, so a click that paints nothing new is not a step to undo.
  return px ? { ...b, px } : b;
}

// The pencil: one pixel. The eraser is the pencil in white, the paper's colour.
export const pencil = (b: Bitmap, p: Point, colour: Colour) => paint(b, [p], colour);

// The pixels of a straight line between two pixels (Bresenham's: the
// pixels nearest the true line, with no gaps), ends included. A pencil
// dragged fast is joined up the same way, so it leaves no gaps either.
export function linePoints(a: Point, z: Point): Point[] {
  const out: Point[] = [];
  const dx = Math.abs(z.x - a.x);
  const dy = -Math.abs(z.y - a.y);
  const sx = a.x < z.x ? 1 : -1;
  const sy = a.y < z.y ? 1 : -1;
  let err = dx + dy;
  let { x, y } = a;
  for (;;) {
    out.push({ x, y });
    if (x === z.x && y === z.y) return out;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}
export const line = (b: Bitmap, a: Point, z: Point, colour: Colour) => paint(b, linePoints(a, z), colour);

// A rectangle with two opposite corners at the pixels given: its outline
// one pixel thick, or filled.
export function rectPoints(a: Point, z: Point, filled: boolean): Point[] {
  const [x0, x1] = [Math.min(a.x, z.x), Math.max(a.x, z.x)];
  const [y0, y1] = [Math.min(a.y, z.y), Math.max(a.y, z.y)];
  const out: Point[] = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (filled || x === x0 || x === x1 || y === y0 || y === y1) out.push({ x, y });
    }
  }
  return out;
}
export const rect = (b: Bitmap, a: Point, z: Point, colour: Colour, filled: boolean) => paint(b, rectPoints(a, z, filled), colour);

// Fill (the paint bucket): the pixel clicked and every pixel joined to it
// by an edge through pixels of the same colour. Corners do not join, as in
// Paint, so a diagonal line holds the fill back but a one-pixel gap in an
// outline lets it out, which is the lesson of the fill task.
export function fillPoints(b: Bitmap, p: Point): Point[] {
  const from = at(b, p);
  if (from === undefined) return [];
  const seen = new Uint8Array(b.w * b.h);
  const out: Point[] = [];
  const stack: Point[] = [p];
  while (stack.length > 0) {
    const q = stack.pop() as Point;
    if (!inside(b, q)) continue;
    const i = q.y * b.w + q.x;
    if (seen[i] || b.px[i] !== from) continue;
    seen[i] = 1;
    out.push(q);
    stack.push({ x: q.x + 1, y: q.y }, { x: q.x - 1, y: q.y }, { x: q.x, y: q.y + 1 }, { x: q.x, y: q.y - 1 });
  }
  return out;
}
export const fill = (b: Bitmap, p: Point, colour: Colour) => paint(b, fillPoints(b, p), colour);

// ------------------------------------------------------------- the program

export type Tool = 'pencil' | 'eraser' | 'line' | 'rect' | 'box' | 'fill' | 'picker';
export const tools: Record<Tool, { name: string; does: string }> = {
  pencil: { name: 'Pencil', does: 'colours one pixel; drag to colour a trail of them' },
  eraser: { name: 'Eraser', does: 'turns pixels back to white, the colour of the paper' },
  line: { name: 'Line', does: 'press at one end and let go at the other: the pixels nearest a straight line' },
  rect: { name: 'Rectangle', does: 'drag from one corner to the opposite one: an outline one pixel thick' },
  box: { name: 'Filled rectangle', does: 'drag from one corner to the opposite one: every pixel inside is coloured' },
  fill: { name: 'Fill', does: 'colours the pixel and every pixel of the same colour joined to it' },
  picker: { name: 'Colour picker', does: 'takes the colour of the pixel clicked as the colour to paint with' },
};

// What a tool does to the picture as it was when the press began, given
// where the press began and where the pointer is now. Line and rectangle
// are drawn afresh from the start on every move, so the shape follows the
// pointer until it is let go; the pencil and eraser instead add to the
// picture as they go (`trail`).
export function shapeTo(start: Bitmap, tool: Tool, from: Point, to: Point, colour: Colour): Bitmap {
  switch (tool) {
    case 'line': return line(start, from, to, colour);
    case 'rect': return rect(start, from, to, colour, false);
    case 'box': return rect(start, from, to, colour, true);
    case 'fill': return fill(start, to, colour);
    case 'pencil': return pencil(start, to, colour);
    case 'eraser': return pencil(start, to, 'white');
    case 'picker': return start;
  }
}
// The pencil or eraser moved from one pixel to the next: the pixels between are coloured too.
export const trail = (b: Bitmap, tool: 'pencil' | 'eraser', from: Point, to: Point, colour: Colour) => line(b, from, to, tool === 'eraser' ? 'white' : colour);

// The program's state: the picture, what can be undone, and the picture to
// copy shown beside it (a task's), if any.
export interface Paint {
  bmp: Bitmap;
  past: readonly Bitmap[];
  target: Bitmap | null;
}
const UNDO = 50;

export const paintOf = (bmp: Bitmap, target: Bitmap | null = null): Paint => ({ bmp, past: [], target });

// A finished stroke: the picture before it can be had back with Undo. A
// stroke that changed nothing is not kept, so Undo never seems to do nothing.
export function commit(p: Paint, before: Bitmap, after: Bitmap): Paint {
  if (after === before || after.px.every((c, i) => c === before.px[i])) return p.bmp === before ? p : { ...p, bmp: before };
  return { ...p, bmp: after, past: [...p.past, before].slice(-UNDO) };
}
export function undo(p: Paint): Paint | string {
  const last = p.past[p.past.length - 1];
  if (!last) return 'There is nothing to undo.';
  return { ...p, bmp: last, past: p.past.slice(0, -1) };
}

// ----------------------------------------------------------- marking

// The pixels that differ from the picture to be copied, by their place in px.
export function wrongPixels(b: Bitmap, target: Bitmap): number[] {
  if (b.w !== target.w || b.h !== target.h) return target.px.map((_, i) => i);
  const out: number[] = [];
  b.px.forEach((c, i) => { if (c !== target.px[i]) out.push(i); });
  return out;
}

// The conditions for a copied picture: each colour of it in its place, and
// nothing painted where it has only paper. Together they are "pixel for
// pixel"; apart they tell the learner which part is wrong. One pixel out of
// place fails, as in an examination's mark scheme for a drawn bitmap.
export function copyOf(target: Bitmap): Cond<Paint>[] {
  const used = [...new Set(target.px)].filter((c) => c !== 'white');
  const conds: Cond<Paint>[] = used.map((c) => {
    const n = target.px.filter((x) => x === c).length;
    return {
      says: `The ${n} ${colourName[c]} pixel${n === 1 ? ' is' : 's are'} ${colourName[c]}, each in its place`,
      met: (p: Paint) => p.bmp.w === target.w && p.bmp.h === target.h && target.px.every((x, i) => x !== c || p.bmp.px[i] === c),
    };
  });
  conds.push({
    says: 'Every other pixel is still white',
    met: (p) => p.bmp.w === target.w && p.bmp.h === target.h && target.px.every((x, i) => x !== 'white' || p.bmp.px[i] === 'white'),
  });
  return conds;
}
