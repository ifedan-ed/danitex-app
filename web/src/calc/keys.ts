// The calculator's keys as both screens lay them out: the website's panel
// (Calculator.tsx) and the phone apps' bottom sheet (mobile/, which imports
// this file), so a key moved or renamed changes on both together.
//
// label is what the key shows; name is what a screen reader says, and what
// tests press it by.

import type { CalcKey } from './basic';
import type { SciKey } from './scientific';
import type { CalcMode } from './state';

// What the pages keep lives in state.ts; named here too for the apps.
export { calcState0, modesFor, type CalcMode, type CalcState } from './state';

// What a key looks like: a digit, an operation, a function, the equals key,
// or a key that edits (clear, backspace).
export type KeyKind = 'num' | 'op' | 'fn' | 'eq' | 'edit';

export interface PadKey<K extends string> {
  key: K;
  label: string;
  name: string;
  kind: KeyKind;
  // Two columns wide: the scientific pad's equals, which fills its row.
  wide?: boolean;
}

const k = <K extends string>(key: K, label: string, name: string, kind: KeyKind = 'num'): PadKey<K> => ({ key, label, name, kind });

// Four across, as JAMB's on-screen calculator.
export const basicPad: PadKey<CalcKey>[] = [
  k('clear', 'C', 'Clear', 'edit'), k('back', '⌫', 'Backspace', 'edit'), k('sqrt', '√', 'Square root', 'fn'), k('/', '÷', 'Divide', 'op'),
  k('7', '7', '7'), k('8', '8', '8'), k('9', '9', '9'), k('*', '×', 'Multiply', 'op'),
  k('4', '4', '4'), k('5', '5', '5'), k('6', '6', '6'), k('-', '−', 'Subtract', 'op'),
  k('1', '1', '1'), k('2', '2', '2'), k('3', '3', '3'), k('+', '+', 'Add', 'op'),
  k('neg', '±', 'Change sign', 'fn'), k('0', '0', '0'), k('.', '.', 'Point'), k('=', '=', 'Equals', 'eq'),
];
export const basicColumns = 4;

// The scientific functions: three rows of six above the number keys, laid
// out as a Casio's top half reads (trigonometry first, then powers).
export const sciFunctions: PadKey<SciKey>[] = [
  k('sin', 'sin', 'Sine', 'fn'), k('cos', 'cos', 'Cosine', 'fn'), k('tan', 'tan', 'Tangent', 'fn'),
  k('log', 'log', 'Log base 10', 'fn'), k('ln', 'ln', 'Natural log', 'fn'), k('pi', 'π', 'Pi', 'fn'),
  k('asin', 'sin⁻¹', 'Inverse sine', 'fn'), k('acos', 'cos⁻¹', 'Inverse cosine', 'fn'), k('atan', 'tan⁻¹', 'Inverse tangent', 'fn'),
  k('(', '(', 'Open bracket', 'fn'), k(')', ')', 'Close bracket', 'fn'), k('e', 'e', 'e', 'fn'),
  k('sq', 'x²', 'Square', 'fn'), k('^', 'xʸ', 'Power', 'fn'), k('sqrt', '√', 'Square root', 'fn'),
  k('inv', 'x⁻¹', 'Reciprocal', 'fn'), k('fact', 'x!', 'Factorial', 'fn'), k('exp', '×10ˣ', 'Times ten to the power', 'fn'),
];
export const sciFunctionColumns = 6;

// The number keys: five across, with Ans beside a wide equals.
export const sciNumbers: PadKey<SciKey>[] = [
  k('7', '7', '7'), k('8', '8', '8'), k('9', '9', '9'), k('back', '⌫', 'Backspace', 'edit'), k('clear', 'AC', 'Clear', 'edit'),
  k('4', '4', '4'), k('5', '5', '5'), k('6', '6', '6'), k('*', '×', 'Multiply', 'op'), k('/', '÷', 'Divide', 'op'),
  k('1', '1', '1'), k('2', '2', '2'), k('3', '3', '3'), k('+', '+', 'Add', 'op'), k('-', '−', 'Subtract', 'op'),
  k('0', '0', '0'), k('.', '.', 'Point'), k('ans', 'Ans', 'Previous answer', 'fn'), { ...k('=', '=', 'Equals', 'eq'), wide: true },
];
export const sciNumberColumns = 5;

// How the mode switch names each mode.
export const modeLabel: Record<CalcMode, string> = { basic: 'Basic', scientific: 'Scientific', graphing: 'Graph' };
