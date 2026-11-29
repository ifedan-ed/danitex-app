// Copied from web/src/complabs/graphics/resolution.ts; keep the two in step.
// Pixels and resolution, apart from React: colour depth and the number of
// colours, an image's size in pixels from its print size and resolution,
// the size of an uncompressed bitmap file, and the file formats. Each
// calculation comes with its working, set out as a learner would write it
// in an examination, and a wrong answer is answered with the slip that
// most likely gave it (bits not divided by 8, 1000 taken for 1024).

import { rng, shuffled } from '../random';

// ------------------------------------------------------------ the sums

export const coloursOf = (bits: number) => 2 ** bits;
// The fewest bits per pixel that give at least n colours.
export function bitsFor(n: number): number {
  let b = 1;
  while (2 ** b < n) b++;
  return b;
}

export interface Size { pixels: number; bits: number; bytes: number; kb: number; mb: number }
// An uncompressed bitmap: every pixel stored, each in `depth` bits.
export function fileSize(w: number, h: number, depth: number): Size {
  const pixels = w * h;
  const bits = pixels * depth;
  const bytes = bits / 8;
  return { pixels, bits, bytes, kb: bytes / 1024, mb: bytes / 1024 / 1024 };
}

// Numbers as the working writes them: thousands apart, at most two decimals.
export const num = (n: number) => (Number.isInteger(n) ? n.toLocaleString('en-GB') : n.toLocaleString('en-GB', { maximumFractionDigits: 2 }));
export const dp2 = (n: number) => Math.round(n * 100) / 100;

// ------------------------------------------------------------ the formats

export type Format = 'JPEG' | 'PNG' | 'GIF' | 'BMP' | 'SVG';
export const formats: Record<Format, { ext: string; kind: 'bitmap' | 'vector'; compression: string; for: string; colours: string }> = {
  BMP: { ext: '.bmp', kind: 'bitmap', compression: 'none: every pixel is stored, so files are large', for: 'simple pictures where size does not matter; what Paint saved by default for years', colours: 'up to 24-bit (16.7 million)' },
  JPEG: { ext: '.jpg', kind: 'bitmap', compression: 'lossy: detail the eye barely notices is thrown away for good, so files are small', for: 'photographs', colours: '24-bit (16.7 million)' },
  PNG: { ext: '.png', kind: 'bitmap', compression: 'lossless: smaller, and opened again exactly as saved', for: 'screenshots, diagrams, pictures with text, a transparent background', colours: 'up to 24-bit, with transparency' },
  GIF: { ext: '.gif', kind: 'bitmap', compression: 'lossless, but limited to 256 colours', for: 'simple animations, icons, pictures with few colours', colours: '8-bit (256)' },
  SVG: { ext: '.svg', kind: 'vector', compression: 'not pixels at all: shapes written as text, so it scales to any size', for: 'logos, icons and diagrams that must stay sharp at any size', colours: 'any' },
};

// ------------------------------------------------------------ questions

export type Question =
  | { kind: 'size'; w: number; h: number; depth: number; unit: 'KB' | 'MB' }
  | { kind: 'colours'; depth: number }
  | { kind: 'bits'; colours: number }
  | { kind: 'pixels'; inW: number; inH: number; ppi: number }
  | { kind: 'print'; w: number; ppi: number }
  | { kind: 'format'; case: FormatCase }
  | { kind: 'lossy'; format: Format };

export interface FormatCase { id: string; says: string; answer: Format; because: string }
export const formatCases: readonly FormatCase[] = [
  { id: 'photo', says: 'A photograph of the school is to be emailed, and must be as small as possible. A little lost detail does not matter.', answer: 'JPEG', because: 'JPEG\'s lossy compression makes photographs much smaller, and the detail lost is hard to see.' },
  { id: 'logo', says: 'The school\'s logo must print sharp on a pen and on a 3-metre banner.', answer: 'SVG', because: 'A vector file (SVG) holds shapes, not pixels, so it is redrawn sharp at any size.' },
  { id: 'screenshot', says: 'A screenshot of a spreadsheet must keep every letter perfectly sharp, with a transparent background.', answer: 'PNG', because: 'PNG is lossless, so nothing is lost, and it can have a transparent background.' },
  { id: 'animation', says: 'A small moving picture of a spinning globe is wanted for a web page.', answer: 'GIF', because: 'GIF can hold several frames that play in turn, an animation; it is limited to 256 colours.' },
  { id: 'raw', says: 'A picture is to be saved with no compression at all, every pixel stored as it is.', answer: 'BMP', because: 'BMP stores every pixel uncompressed, which is also why its files are so large.' },
];

// The answer, as the learner must give it.
export function answerOf(q: Question): number | string {
  switch (q.kind) {
    case 'size': { const s = fileSize(q.w, q.h, q.depth); return dp2(q.unit === 'KB' ? s.kb : s.mb); }
    case 'colours': return coloursOf(q.depth);
    case 'bits': return bitsFor(q.colours);
    case 'pixels': return q.inW * q.ppi * q.inH * q.ppi;
    case 'print': return q.w / q.ppi;
    case 'format': return q.case.answer;
    case 'lossy': return q.format === 'JPEG' ? 'lossy' : 'lossless';
  }
}

export function ask(q: Question): string {
  switch (q.kind) {
    case 'size': {
      const s = fileSize(q.w, q.h, q.depth);
      const exact = Number.isInteger(q.unit === 'KB' ? s.kb : s.mb);
      return `An uncompressed bitmap image is ${num(q.w)} × ${num(q.h)} pixels with a colour depth of ${q.depth} bits. Work out its file size in ${q.unit}${exact ? '' : ', to two decimal places'}. (1 KB = 1024 bytes; 1 MB = 1024 KB.)`;
    }
    case 'colours': return `How many different colours can a pixel show with a colour depth of ${q.depth} bit${q.depth === 1 ? '' : 's'}?`;
    case 'bits': return `An image must be able to show ${num(q.colours)} different colours. What is the smallest colour depth, in bits per pixel, that allows this?`;
    case 'pixels': return `A photograph ${q.inW} inches wide and ${q.inH} inches high is scanned at ${q.ppi} pixels per inch (ppi). How many pixels does the image have altogether?`;
    case 'print': return `An image ${num(q.w)} pixels wide is printed at ${q.ppi} pixels per inch. How many inches wide is the print?`;
    case 'format': return `${q.case.says} Which file format should be used?`;
    case 'lossy': return `Is the compression of a ${q.format} file lossy or lossless?`;
  }
}

// The choices for the questions answered by choosing, in a fixed order.
export function choicesOf(q: Question): readonly string[] | null {
  if (q.kind === 'format') return ['JPEG', 'PNG', 'GIF', 'BMP', 'SVG'];
  if (q.kind === 'lossy') return ['lossy', 'lossless'];
  return null;
}
export const unitOf = (q: Question): string => (q.kind === 'size' ? q.unit : q.kind === 'colours' ? 'colours' : q.kind === 'bits' ? 'bits per pixel' : q.kind === 'pixels' ? 'pixels' : q.kind === 'print' ? 'inches' : '');

// What a learner typed, as a number: commas and spaces between thousands
// and a unit after it are allowed ("921,600 bytes", "900 KB").
export function readNumber(typed: string): number | null {
  const t = typed.trim().replace(/[,\s]/g, '').replace(/[a-z]+$/i, '');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

export interface Marked { right: boolean; why: string }

const sameNum = (a: number, b: number) => Math.abs(a - b) < 0.006;

// Whether an answer is right, and when it is not, the likeliest slip.
export function mark(q: Question, typed: string): Marked {
  const want = answerOf(q);
  if (typeof want === 'string') {
    const right = typed.trim().toLowerCase() === want.toLowerCase();
    if (right) return { right, why: '' };
    if (q.kind === 'format') return { right, why: q.case.because };
    if (q.kind !== 'lossy') return { right, why: '' };
    return { right, why: q.format === 'JPEG' ? 'JPEG throws detail away to make the file small: it is lossy.' : `${q.format} keeps every pixel exactly: it is lossless.` };
  }
  const n = readNumber(typed);
  if (n === null) return { right: false, why: 'The answer must be a number.' };
  if (sameNum(n, want)) return { right: true, why: '' };
  return { right: false, why: slip(q, n) };
}

function slip(q: Question, n: number): string {
  switch (q.kind) {
    case 'size': {
      const s = fileSize(q.w, q.h, q.depth);
      const k = q.unit === 'KB' ? 1024 : 1024 * 1024;
      if (sameNum(n, dp2(s.bits / k))) return 'That is the size in bits turned into KB or MB without first dividing by 8. There are 8 bits in a byte.';
      if (sameNum(n, dp2(s.bytes / (q.unit === 'KB' ? 1000 : 1000000)))) return `A KB is 1024 bytes, not 1000${q.unit === 'MB' ? ', and a MB is 1024 KB' : ''}.`;
      if (q.unit === 'MB' && sameNum(n, dp2(s.kb))) return 'That is the size in KB. Divide by 1024 once more for MB.';
      if (sameNum(n, s.bytes)) return `That is the size in bytes. Divide by 1024${q.unit === 'MB' ? ' twice' : ''}.`;
      if (sameNum(n, s.pixels) || sameNum(n, dp2(s.pixels / k))) return `That leaves out the colour depth: each pixel takes ${q.depth} bits.`;
      return 'Multiply width × height × bits per pixel for the bits, divide by 8 for bytes, then by 1024 for each step up.';
    }
    case 'colours':
      if (n === 2 * q.depth) return `Not 2 × ${q.depth}: each extra bit doubles the number of colours, so it is 2 to the power ${q.depth}.`;
      if (n === q.depth ** 2) return `Not ${q.depth} squared: it is 2 to the power ${q.depth}.`;
      return `Each bit has two values, so ${q.depth} bits give 2 × 2 × … (${q.depth} times) = 2^${q.depth} patterns.`;
    case 'bits':
      if (n < bitsFor(q.colours)) return `${n} bits give only 2^${n} = ${num(coloursOf(n))} colours, fewer than ${num(q.colours)}.`;
      return `${n} bits would do, but fewer are enough: the smallest depth is wanted.`;
    case 'pixels':
      if (n === q.inW * q.inH * q.ppi) return 'The ppi applies to each direction: multiply the width by the ppi and the height by the ppi, then the two together.';
      if (n === (q.inW + q.inH) * q.ppi) return 'The pixels across and the pixels down are multiplied, not added.';
      return 'Pixels across = inches wide × ppi; pixels down = inches high × ppi; altogether = across × down.';
    case 'print':
      if (n === q.w * q.ppi) return 'Divide the pixels by the pixels per inch, not multiply: each inch takes that many pixels.';
      return `Inches = pixels ÷ pixels per inch.`;
    default: return '';
  }
}

// The working, line by line.
export function working(q: Question): string[] {
  switch (q.kind) {
    case 'size': {
      const s = fileSize(q.w, q.h, q.depth);
      const lines = [
        `Pixels = width × height = ${num(q.w)} × ${num(q.h)} = ${num(s.pixels)}`,
        `Bits = pixels × colour depth = ${num(s.pixels)} × ${q.depth} = ${num(s.bits)} bits`,
        `Bytes = bits ÷ 8 = ${num(s.bits)} ÷ 8 = ${num(s.bytes)} bytes`,
        `KB = bytes ÷ 1024 = ${num(s.bytes)} ÷ 1024 = ${num(dp2(s.kb))} KB`,
      ];
      if (q.unit === 'MB') lines.push(`MB = KB ÷ 1024 = ${num(dp2(s.kb))} ÷ 1024 = ${num(dp2(s.mb))} MB`);
      return lines;
    }
    case 'colours': return [`Each bit is 0 or 1, so ${q.depth} bit${q.depth === 1 ? ' gives' : 's give'} 2^${q.depth} different patterns, one colour each.`, `2^${q.depth} = ${num(coloursOf(q.depth))} colours`];
    case 'bits': {
      const b = bitsFor(q.colours);
      return [`Find the smallest n with 2^n at least ${num(q.colours)}.`, ...(b > 1 ? [`2^${b - 1} = ${num(coloursOf(b - 1))}: too few`] : []), `2^${b} = ${num(coloursOf(b))}: enough`, `So ${b} bits per pixel`];
    }
    case 'pixels': return [`Across: ${q.inW} × ${q.ppi} = ${num(q.inW * q.ppi)} pixels`, `Down: ${q.inH} × ${q.ppi} = ${num(q.inH * q.ppi)} pixels`, `Altogether: ${num(q.inW * q.ppi)} × ${num(q.inH * q.ppi)} = ${num(q.inW * q.ppi * q.inH * q.ppi)} pixels`];
    case 'print': return [`Inches = pixels ÷ pixels per inch = ${num(q.w)} ÷ ${q.ppi} = ${num(q.w / q.ppi)} inches`];
    case 'format': return [q.case.because];
    case 'lossy': return [`${q.format}: ${formats[q.format].compression}.`];
  }
}

// ------------------------------------------------------------ rounds

const pick = <T>(list: readonly T[], r: () => number): T => list[Math.floor(r() * list.length)] as T;

// A size question whose numbers are those of real screens and images.
function sizeQ(r: () => number, unit: 'KB' | 'MB'): Question {
  if (unit === 'KB') {
    const [w, h] = pick([[64, 64], [100, 100], [128, 128], [200, 150], [256, 256], [320, 240], [640, 480], [800, 600]] as const, r);
    return { kind: 'size', w, h, depth: pick([1, 4, 8, 16, 24], r), unit };
  }
  const [w, h] = pick([[1024, 768], [1280, 720], [1280, 1024], [1600, 1200], [1920, 1080], [2048, 1536]] as const, r);
  return { kind: 'size', w, h, depth: pick([8, 16, 24, 32], r), unit };
}

export function question(kind: Question['kind'], r: () => number): Question {
  switch (kind) {
    case 'size': return sizeQ(r, r() < 0.5 ? 'KB' : 'MB');
    case 'colours': return { kind, depth: pick([1, 2, 3, 4, 5, 6, 8, 16, 24], r) };
    case 'bits': return { kind, colours: pick([2, 4, 5, 12, 16, 20, 50, 100, 200, 256, 300, 1000, 4096, 65536], r) };
    case 'pixels': return { kind, inW: pick([2, 3, 4, 5, 6], r), inH: pick([2, 3, 4, 5], r), ppi: pick([72, 96, 100, 150, 200, 300], r) };
    case 'print': { const ppi = pick([72, 96, 150, 200, 300], r); return { kind, ppi, w: ppi * pick([2, 3, 4, 5, 6, 8, 10], r) }; }
    case 'format': return { kind, case: pick(formatCases, r) };
    case 'lossy': return { kind, format: pick(['JPEG', 'PNG', 'GIF', 'BMP'] as const, r) };
  }
}

// A practice round: one of each kind, in a shuffled order, new numbers each seed.
export function practiceRound(seed: number): Question[] {
  const r = rng(seed);
  return shuffled(['size', 'size', 'colours', 'bits', 'pixels', 'print', 'format'] as const, seed).map((k) => question(k, r));
}

// The check's questions: a file size, a colour depth either way, a
// resolution either way and a format, different on every retake.
export function checkRound(seed: number): Question[] {
  const r = rng(seed);
  return [
    question('size', r),
    question(r() < 0.5 ? 'colours' : 'bits', r),
    question(r() < 0.5 ? 'pixels' : 'print', r),
    question('format', r),
  ];
}
