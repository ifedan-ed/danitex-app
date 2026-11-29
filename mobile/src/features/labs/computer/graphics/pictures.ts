// Copied from web/src/complabs/graphics/pictures.ts; keep the two in step.
// The paint program's tasks: pictures to copy pixel for pixel, each shown
// beside the canvas. The pictures are written as rows of letters
// (colours.ts `letter`: G green, K black, '.' white, …) so each can be
// read and checked by eye here. No React here.

import type { LabTask } from '../task';
import { blank, copyOf, linePoints, paintOf, parse, rectPoints, type Bitmap, type Paint, type Point } from './bitmap';
import type { Colour } from './colours';

// A picture built from shapes on a white page, for the tasks whose target
// is "this line, that rectangle" (so the target is exactly what the tool
// makes, Bresenham's pixels and all).
function drawn(w: number, h: number, parts: readonly (readonly [Point[], Colour])[]): Bitmap {
  const px = [...blank(w, h).px];
  for (const [points, c] of parts) for (const p of points) px[p.y * w + p.x] = c;
  return { w, h, px };
}

export const pictures = {
  letterT: parse([
    '........',
    '.KKKKKK.',
    '...KK...',
    '...KK...',
    '...KK...',
    '...KK...',
    '...KK...',
    '........',
  ]),
  crossing: drawn(10, 10, [[linePoints({ x: 0, y: 0 }, { x: 9, y: 9 }), 'red'], [linePoints({ x: 0, y: 9 }, { x: 9, y: 0 }), 'blue']]),
  frame: drawn(10, 10, [[rectPoints({ x: 0, y: 0 }, { x: 9, y: 9 }, false), 'black'], [rectPoints({ x: 3, y: 3 }, { x: 6, y: 6 }, true), 'yellow']]),
  // The fill task's box: closed, its inside red.
  box: parse([
    '............',
    '............',
    '..KKKKKKKK..',
    '..KRRRRRRK..',
    '..KRRRRRRK..',
    '..KRRRRRRK..',
    '..KRRRRRRK..',
    '..KKKKKKKK..',
    '............',
    '............',
  ]),
  smiley: parse([
    '..........',
    '...YYYY...',
    '..YYYYYY..',
    '.YYPYYPYY.',
    '.YYYYYYYY.',
    '.YPYYYYPY.',
    '.YYPPPPYY.',
    '..YYYYYY..',
    '...YYYY...',
    '..........',
  ]),
  nigeria: parse([
    'GGGG....GGGG',
    'GGGG....GGGG',
    'GGGG....GGGG',
    'GGGG....GGGG',
    'GGGG....GGGG',
    'GGGG....GGGG',
  ]),
  house: parse([
    '............',
    '.....RR.....',
    '....RRRR....',
    '...RRRRRR...',
    '..RRRRRRRR..',
    '.RRRRRRRRRR.',
    '..YYYYYYYY..',
    '..YSSYYYYY..',
    '..YSSYNNYY..',
    '..YYYYNNYY..',
    '..YYYYNNYY..',
    'GGGGGGGGGGGG',
  ]),
  ghana: parse([
    'RRRRRRRRRRRR',
    'RRRRRRRRRRRR',
    'RRRRRRRRRRRR',
    'YYYYYKKYYYYY',
    'YYYYKKKKYYYY',
    'YYYYKYYKYYYY',
    'GGGGGGGGGGGG',
    'GGGGGGGGGGGG',
    'GGGGGGGGGGGG',
  ]),
  traffic: parse([
    '.KKKKKK.',
    '.KKRRKK.',
    '.KRRRRK.',
    '.KKRRKK.',
    '.KKKKKK.',
    '.KKYYKK.',
    '.KYYYYK.',
    '.KKYYKK.',
    '.KKKKKK.',
    '.KKGGKK.',
    '.KGGGGK.',
    '.KKGGKK.',
    '.KKKKKK.',
    '...AA...',
  ]),
  tree: parse([
    '...GGGG...',
    '..GGGGGG..',
    '.GGGGGGGG.',
    '.GGGGGGGG.',
    'GGGGGGGGGG',
    '.GGGGGGGG.',
    '..GGGGGG..',
    '....NN....',
    '....NN....',
    '....NN....',
    '....NN....',
    'NNNNNNNNNN',
  ]),
  letterE: parse([
    '........',
    '.BBBBBB.',
    '.BB.....',
    '.BB.....',
    '.BBBBB..',
    '.BBBBB..',
    '.BB.....',
    '.BB.....',
    '.BBBBBB.',
    '........',
  ]),
} as const;

// The fill task begins with the box drawn but one pixel of its outline missing.
const leakyBox = (): Bitmap => {
  const px = [...pictures.box.px].map((c) => (c === 'red' ? 'white' : c)) as Colour[];
  px[4 * 12 + 9] = 'white';
  return { ...pictures.box, px };
};
// The picker task begins with the smiley's eyes black and a stray red pixel.
const smileyToMend = (): Bitmap => {
  const px = [...pictures.smiley.px];
  px[3 * 10 + 3] = 'black';
  px[3 * 10 + 6] = 'black';
  px[1 * 10 + 8] = 'red';
  return { ...pictures.smiley, px };
};

const copyTask = (id: string, title: string, ask: string, target: Bitmap, how: readonly string[], start?: () => Bitmap, given?: readonly string[]): LabTask<Paint> => ({
  id, title, ask, given, how,
  start: () => paintOf(start ? start() : blank(target.w, target.h), target),
  conditions: copyOf(target),
});

export const guided: readonly LabTask<Paint>[] = [
  copyTask('pencil', 'Pencil and pixels', 'Paint the letter T in black, exactly as in the picture beside the canvas.', pictures.letterT, [
    'A bitmap is a grid of pixels (picture elements), and each pixel holds one colour. The canvas is drawn large so that each pixel can be seen and clicked.',
    'Choose the Pencil and the colour black, then click a pixel to colour it. Drag to colour a row of pixels in one stroke.',
    'A wrong pixel: take the Eraser and click it, or press Undo (Ctrl + Z) to take back the last stroke.',
  ]),
  copyTask('line', 'The line tool', 'Draw a red line from the top-left pixel to the bottom-right one, and a blue line from the bottom-left pixel to the top-right one.', pictures.crossing, [
    'Choose Line and a colour. Press on the pixel at one end, drag to the pixel at the other end, and let go.',
    'The program colours the pixels nearest to the true line. A slanting line on a bitmap is a staircase of pixels: that is why edges in a bitmap look jagged when enlarged.',
  ]),
  copyTask('rect', 'Rectangles', 'Give the picture a black frame one pixel thick round its edge, and a filled yellow square of 4 by 4 pixels in its middle.', pictures.frame, [
    'Choose Rectangle and black. Drag from the top-left pixel to the bottom-right pixel: the outline is drawn one pixel thick.',
    'Choose Filled rectangle and yellow. Drag from the fourth pixel across and down (column 4, row 4) to the seventh: four by four pixels.',
  ]),
  copyTask('fill', 'Fill', 'Colour the inside of the box red, and nothing outside it.', pictures.box, [
    'Fill (the paint bucket) colours the pixel clicked and every pixel of the same colour joined to it, side to side or up and down.',
    'Look closely before filling: the right side of the box has a one-pixel gap. A fill pours out through any gap and colours the whole background.',
    'Close the gap with the Pencil in black first, then Fill inside the box with red. If the fill leaks, Undo it.',
  ], leakyBox),
  copyTask('picker', 'Colour picker', 'Make the two eyes the same colour as the mouth, and rub out the red pixel by the top-right of the face.', pictures.smiley, [
    'The Colour picker (the dropper) takes the colour of a pixel you click, so you paint with exactly that colour.',
    'Choose the Colour picker and click the mouth. The colour to paint with is now the mouth\'s. Then the Pencil, and click each eye.',
    'Choose the Eraser and click the red pixel: it goes back to white, the paper.',
  ], smileyToMend),
];

export const practice: readonly LabTask<Paint>[] = [
  copyTask('nigeria', 'The flag of Nigeria', 'Paint the flag of Nigeria, 12 pixels wide and 6 high, as in the picture.', pictures.nigeria, [
    'Three upright stripes of equal width: 12 ÷ 3 = 4 pixels each. Green, white, green.',
    'Filled rectangle in green from the top-left pixel to the fourth pixel of the bottom row; the same for the last four columns. The white stripe is the paper.',
  ], undefined, ['Size: 12 × 6 pixels', 'Stripes, left to right: green, white, green, each 4 pixels wide']),
  copyTask('house', 'A house', 'Paint the house exactly as in the picture: roof, walls, window, door and grass.', pictures.house, [
    'Work from big areas to small ones: the walls as a filled rectangle, then the window and the door on top of them.',
    'The roof is a triangle: a line down each side, then Fill inside it. The grass is a line along the bottom row.',
    'Count pixels in the picture before each stroke. Undo whatever goes wrong.',
  ]),
];

// The mastery check paints one of these, chosen afresh each time.
export const checkPictures: readonly { id: string; ask: string; target: Bitmap; given?: readonly string[] }[] = [
  { id: 'ghana', ask: 'Paint the flag of Ghana exactly as in the picture, with its black star.', target: pictures.ghana, given: ['Size: 12 × 9 pixels', 'Stripes, top to bottom: red, yellow, green, each 3 pixels high'] },
  { id: 'traffic', ask: 'Paint the traffic light exactly as in the picture.', target: pictures.traffic, given: ['Size: 8 × 14 pixels'] },
  { id: 'tree', ask: 'Paint the tree exactly as in the picture.', target: pictures.tree, given: ['Size: 10 × 12 pixels'] },
  { id: 'letterE', ask: 'Paint the letter E exactly as in the picture.', target: pictures.letterE, given: ['Size: 8 × 10 pixels'] },
];

export const checkPaintTask = (n: number): LabTask<Paint> => {
  const p = checkPictures[((n % checkPictures.length) + checkPictures.length) % checkPictures.length] as (typeof checkPictures)[number];
  return copyTask(`check-${p.id}`, 'A picture', p.ask, p.target, [], undefined, p.given);
};
