// The basic calculator, as JAMB's CBT has. Digits, a point, the four
// operations worked left to right as a pocket calculator does
// (2 + 3 × 4 = 20), equals, percent, square root, change of sign, clear and
// backspace. Pure: a state and a key in, the next state out, so it is tested
// without a browser. No imports beyond this folder: the phone apps run this same file
// (mobile/metro.config.js), so a fix here is a fix there.

export type Op = '+' | '-' | '*' | '/';

export type CalcKey =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.'
  | Op | '=' | '%' | 'sqrt' | 'neg' | 'back' | 'clear';

export interface Calc {
  display: string;
  // The number before the operation waiting for its second number.
  acc: number | null;
  op: Op | null;
  // The next digit starts a new number (after an operation or equals).
  fresh: boolean;
  error: boolean;
}

// Where it starts: in state.ts, which the pages load without this file.
import { calc0 } from './state';
export { calc0 };

const maxDigits = 12;

// A result as the display shows it: twelve significant figures at most, no
// float noise (0.1 + 0.2 shows 0.3), and an error for what is no number.
export function format(n: number): string | null {
  if (!Number.isFinite(n)) return null;
  if (n === 0) return '0';
  const s = String(Number(n.toPrecision(maxDigits)));
  return s.length > 16 ? n.toExponential(6).replace(/\.?0+e/, 'e') : s;
}

function isOp(k: CalcKey): k is Op {
  return k === '+' || k === '-' || k === '*' || k === '/';
}

function apply(a: number, op: Op, b: number): number {
  switch (op) {
    case '+': return a + b;
    case '-': return a - b;
    case '*': return a * b;
    case '/': return b === 0 ? NaN : a / b;
  }
}

const err: Calc = { display: 'Error', acc: null, op: null, fresh: true, error: true };

function shown(n: number, rest: Omit<Calc, 'display' | 'error'>): Calc {
  const d = format(n);
  return d === null ? err : { ...rest, display: d, error: false };
}

export function press(s: Calc, key: CalcKey): Calc {
  if (key === 'clear') return calc0;
  // After an error only a new number or clear does anything.
  if (s.error && !/^[0-9.]$/.test(key)) return s;
  const cur = s.error ? 0 : Number(s.display);

  if (/^[0-9]$/.test(key)) {
    if (s.fresh || s.error) return { ...s, display: key, fresh: false, error: false, ...(s.error ? { acc: null, op: null } : {}) };
    if (s.display.replace(/[-.]/g, '').length >= maxDigits) return s;
    return { ...s, display: s.display === '0' ? key : s.display + key };
  }
  if (key === '.') {
    if (s.fresh || s.error) return { ...s, display: '0.', fresh: false, error: false };
    return s.display.includes('.') ? s : { ...s, display: s.display + '.' };
  }
  if (key === 'back') {
    if (s.fresh) return s;
    const d = s.display.slice(0, -1);
    return { ...s, display: d === '' || d === '-' ? '0' : d };
  }
  if (key === 'neg') {
    if (s.display === '0') return s;
    return { ...s, display: s.display.startsWith('-') ? s.display.slice(1) : `-${s.display}` };
  }
  if (key === 'sqrt') {
    if (cur < 0) return err;
    return shown(Math.sqrt(cur), { acc: s.acc, op: s.op, fresh: true });
  }
  if (key === '%') {
    // 200 + 10 % is 200 + 20; 10 % alone is 0.1.
    const v = s.acc !== null && (s.op === '+' || s.op === '-') ? (s.acc * cur) / 100 : cur / 100;
    return shown(v, { acc: s.acc, op: s.op, fresh: true });
  }
  if (key === '=') {
    if (s.op === null || s.acc === null) return { ...s, fresh: true };
    return shown(apply(s.acc, s.op, cur), { acc: null, op: null, fresh: true });
  }
  // An operation: works out what waits first, left to right. Pressed twice
  // in a row, the second replaces the first.
  if (!isOp(key)) return s;
  if (s.fresh && s.op !== null) return { ...s, op: key };
  if (s.op !== null && s.acc !== null) {
    const v = apply(s.acc, s.op, cur);
    const d = format(v);
    if (d === null) return err;
    return { display: d, acc: Number(d), op: key, fresh: true, error: false };
  }
  return { ...s, acc: cur, op: key, fresh: true };
}

// The keyboard's keys for the calculator, when it has focus.
export function calcKeyOf(e: { key: string }): CalcKey | null {
  const k = e.key;
  if (/^[0-9]$/.test(k) || k === '.' || k === '%') return k as CalcKey;
  if (k === ',') return '.';
  if (k === '+' || k === '-' || k === '*' || k === '/') return k;
  if (k === 'x' || k === 'X') return '*';
  if (k === 'Enter' || k === '=') return '=';
  if (k === 'Backspace') return 'back';
  if (k === 'Delete' || k === 'c' || k === 'C') return 'clear';
  if (k === 'r' || k === 'R') return 'sqrt';
  return null;
}

// What waits, as the line above the display shows it: "12 ×".
export function pending(s: Calc): string {
  if (s.acc === null || s.op === null) return '';
  const sign = { '+': '+', '-': '−', '*': '×', '/': '÷' }[s.op];
  return `${format(s.acc) ?? ''} ${sign}`;
}
