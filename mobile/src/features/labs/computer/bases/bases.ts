// Copied from web/src/complabs/bases/bases.ts; keep the two in step.
// Number bases, apart from React: the conversions with every line of their
// working, the questions a round asks, and how an answer is checked.
// Whole numbers only, as the WAEC and NECO Computer Studies syllabuses set them.

import { rng } from '../random';

export type Base = 2 | 8 | 10 | 16;
export const baseName: Record<Base, string> = { 2: 'binary', 8: 'octal', 10: 'decimal', 16: 'hexadecimal' };
const DIGITS = '0123456789ABCDEF';

export function toBase(n: number, base: Base): string {
  if (!Number.isInteger(n) || n < 0) throw new Error(`toBase: ${n} is not a whole number`);
  return n.toString(base).toUpperCase();
}

// What a learner typed, tidied: no spaces, capitals, no leading zeros.
export function tidy(text: string): string {
  const t = text.replace(/\s+/g, '').toUpperCase().replace(/^0+(?=.)/, '');
  return t;
}

// The value of a numeral in a base, or null when it has a digit the base
// does not have (an 8 in octal, a 2 in binary).
export function fromBase(text: string, base: Base): number | null {
  const t = tidy(text);
  if (t === '') return null;
  let n = 0;
  for (const ch of t) {
    const d = DIGITS.indexOf(ch);
    if (d < 0 || d >= base) return null;
    n = n * base + d;
  }
  return n;
}

// Decimal to another base by repeated division: each line is a division,
// its quotient and its remainder. The answer is the remainders read from
// the last line up.
export interface DivisionStep { dividend: number; quotient: number; remainder: number; digit: string }

export function divisionSteps(n: number, base: Base): DivisionStep[] {
  const steps: DivisionStep[] = [];
  let left = n;
  do {
    const quotient = Math.floor(left / base);
    const remainder = left % base;
    steps.push({ dividend: left, quotient, remainder, digit: DIGITS[remainder] as string });
    left = quotient;
  } while (left > 0);
  return steps;
}

// Another base to decimal by place values: each digit times its weight.
export interface PlaceTerm { digit: string; value: number; power: number; weight: number; product: number }

export function placeTerms(text: string, base: Base): PlaceTerm[] {
  const t = tidy(text);
  return [...t].map((digit, i) => {
    const value = DIGITS.indexOf(digit);
    const power = t.length - 1 - i;
    const weight = base ** power;
    return { digit, value, power, weight, product: value * weight };
  });
}

// Binary to octal (groups of three bits) or hexadecimal (groups of four),
// grouped from the right, the leftmost group filled out with zeros.
export interface BitGroup { bits: string; digit: string }

export function groupBits(binary: string, size: 3 | 4): BitGroup[] {
  const t = tidy(binary);
  const padded = t.padStart(Math.ceil(t.length / size) * size, '0');
  const groups: BitGroup[] = [];
  for (let i = 0; i < padded.length; i += size) {
    const bits = padded.slice(i, i + size);
    groups.push({ bits, digit: DIGITS[parseInt(bits, 2)] as string });
  }
  return groups;
}

// Octal or hexadecimal to binary: each digit written as three or four bits.
export function spreadDigits(text: string, base: 8 | 16): BitGroup[] {
  const size = base === 8 ? 3 : 4;
  return [...tidy(text)].map((digit) => ({ digit, bits: DIGITS.indexOf(digit).toString(2).padStart(size, '0') }));
}

// Binary addition, column by column from the right. Each column: the two
// bits, the carry in, the bit written down and the carry out.
export interface AddColumn { a: number; b: number; carryIn: number; sum: number; carryOut: number }

export function addBinary(a: string, b: string): { columns: AddColumn[]; result: string } {
  const x = tidy(a);
  const y = tidy(b);
  const width = Math.max(x.length, y.length);
  const columns: AddColumn[] = [];
  let carry = 0;
  for (let i = 0; i < width; i++) {
    const p = Number(x[x.length - 1 - i] ?? 0);
    const q = Number(y[y.length - 1 - i] ?? 0);
    const total = p + q + carry;
    columns.unshift({ a: p, b: q, carryIn: carry, sum: total % 2, carryOut: total >> 1 });
    carry = total >> 1;
  }
  const result = (carry ? '1' : '') + columns.map((c) => c.sum).join('');
  return { columns, result };
}

// A question: convert a numeral from one base to another, or add two
// binary numbers.
export type Question =
  | { kind: 'convert'; from: Base; to: Base; given: string; answer: string }
  | { kind: 'add'; a: string; b: string; answer: string };

export const conversions: readonly (readonly [Base, Base])[] = [
  [10, 2], [2, 10], [10, 8], [8, 10], [10, 16], [16, 10], [2, 16], [16, 2], [2, 8], [8, 2],
];

export function convertQuestion(n: number, from: Base, to: Base): Question {
  return { kind: 'convert', from, to, given: toBase(n, from), answer: toBase(n, to) };
}

export function addQuestion(a: number, b: number): Question {
  return { kind: 'add', a: toBase(a, 2), b: toBase(b, 2), answer: toBase(a + b, 2) };
}

export function sameQuestion(a: Question, b: Question): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

// A round of questions: every kind of conversion in turn and binary
// addition, in a shuffled order, with numbers from 9 to 255 (two hex
// digits, up to eight bits), never the same question twice.
export function round(count: number, seed: number): Question[] {
  const next = rng(seed);
  const between = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  const kinds: (readonly [Base, Base] | 'add')[] = [...conversions, 'add'];
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j] as (typeof kinds)[number], kinds[i] as (typeof kinds)[number]];
  }
  const out: Question[] = [];
  while (out.length < count) {
    const kind = kinds[out.length % kinds.length] as (typeof kinds)[number];
    const q = kind === 'add' ? addQuestion(between(5, 127), between(5, 127)) : convertQuestion(between(9, 255), kind[0], kind[1]);
    if (!out.some((o) => sameQuestion(o, q))) out.push(q);
  }
  return out;
}

export function ask(q: Question): string {
  if (q.kind === 'add') return `Add the binary numbers ${q.a} and ${q.b}. Give the answer in binary.`;
  return `Convert ${q.given} in ${baseName[q.from]} (base ${q.from}) to ${baseName[q.to]} (base ${q.to}).`;
}

export const answerBase = (q: Question): Base => (q.kind === 'add' ? 2 : q.to);

export type Marked = { right: true } | { right: false; why: string };

// An answer is right when it is the same numeral: spaces, small letters
// and leading zeros do not matter. A digit the base does not have is said.
export function mark(q: Question, typed: string): Marked {
  const t = tidy(typed);
  const base = answerBase(q);
  if (t === '') return { right: false, why: 'No answer was given.' };
  if (fromBase(t, base) === null) {
    const digits = base === 16 ? '0 to 9 and A to F' : `0 to ${base - 1}`;
    return { right: false, why: `That is not a ${baseName[base]} number: base ${base} uses only the digits ${digits}.` };
  }
  return t === q.answer ? { right: true } : { right: false, why: `The answer is ${q.answer}.` };
}

// The working, as the lines a learner would write. Decimal to a base is
// division; a base to decimal is place values; binary to and from octal
// and hexadecimal is grouping.
export type Working =
  | { method: 'division'; base: Base; steps: DivisionStep[]; answer: string }
  | { method: 'places'; base: Base; terms: PlaceTerm[]; answer: string }
  | { method: 'group'; size: 3 | 4; groups: BitGroup[]; answer: string }
  | { method: 'spread'; size: 3 | 4; groups: BitGroup[]; answer: string }
  | { method: 'add'; a: string; b: string; columns: AddColumn[]; answer: string };

export function working(q: Question): Working {
  if (q.kind === 'add') return { method: 'add', a: q.a, b: q.b, columns: addBinary(q.a, q.b).columns, answer: q.answer };
  if (q.from === 10) return { method: 'division', base: q.to, steps: divisionSteps(Number(q.given), q.to), answer: q.answer };
  if (q.to === 10) return { method: 'places', base: q.from, terms: placeTerms(q.given, q.from), answer: q.answer };
  if (q.from === 2 && (q.to === 8 || q.to === 16)) {
    const size = q.to === 8 ? 3 : 4;
    return { method: 'group', size, groups: groupBits(q.given, size), answer: q.answer };
  }
  if (q.to === 2 && (q.from === 8 || q.from === 16)) {
    return { method: 'spread', size: q.from === 8 ? 3 : 4, groups: spreadDigits(q.given, q.from), answer: q.answer };
  }
  throw new Error(`no working for base ${q.from} to base ${q.to}`);
}
