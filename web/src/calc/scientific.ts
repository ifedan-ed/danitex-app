// The scientific calculator: what WAEC, NECO, IGCSE, A level and the SAT let
// a candidate bring, worked as a Casio fx does in its line mode. Keys build
// an expression, shown as it is typed; = works the whole of it out with the
// usual order of operations (brackets, powers, then × ÷, then + −), and the
// answer is kept as Ans for the next sum.
//
// Pure, like basic.ts: a state and a key in, the next state out, and no
// imports, so the website and the phone apps (mobile/, through Metro's
// watchFolders) run this one file and its tests cover both.
//
// Casio's choices, where calculators differ, because they are what students
// sit exams with:
//   - implied multiplication binds tighter than × and ÷: 1 ÷ 2π is 1/(2π);
//   - −2² is −4 (the power before the sign);
//   - brackets left open are closed at =;
//   - after =, an operation carries on from Ans and a number starts afresh.

import { inverseTrigIn, trigIn, type Angle } from './angle';
import { format } from './basic';
import { sci0 } from './state';

export type { Angle };

export type SciKey =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.'
  | '+' | '-' | '*' | '/' | '(' | ')' | '^'
  | 'sq' | 'inv' | 'fact' | 'sqrt'
  | 'sin' | 'cos' | 'tan' | 'asin' | 'acos' | 'atan' | 'log' | 'ln'
  | 'pi' | 'e' | 'ans' | 'exp'
  | '=' | 'back' | 'clear' | 'angle';

// What may stand in an expression: every key but the ones that act on the
// calculator itself.
export type Token = Exclude<SciKey, '=' | 'back' | 'clear' | 'angle'>;

export interface Sci {
  tokens: Token[];
  // The last answer as shown, or the error; null while an expression is
  // being typed after a fresh start.
  result: string | null;
  error: boolean;
  // Ans: the last answer at full precision, not as rounded on the screen.
  ans: number;
  angle: Angle;
  // The result on screen belongs to the expression above it; the next key
  // starts a new one.
  done: boolean;
}

// Where it starts: in state.ts, which the pages load without this file.
export { sci0 };

// Long enough for any exam sum, short enough that the line stays readable.
const maxTokens = 120;

// How each token reads on the expression line. Functions carry their
// opening bracket, as a Casio's do, so ⌫ takes "sin(" away in one press.
const shownAs: Record<Token, string> = {
  '0': '0', '1': '1', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9', '.': '.',
  '+': '+', '-': '−', '*': '×', '/': '÷', '(': '(', ')': ')', '^': '^',
  sq: '²', inv: '⁻¹', fact: '!', sqrt: '√(',
  sin: 'sin(', cos: 'cos(', tan: 'tan(', asin: 'sin⁻¹(', acos: 'cos⁻¹(', atan: 'tan⁻¹(', log: 'log(', ln: 'ln(',
  pi: 'π', e: 'e', ans: 'Ans', exp: 'E',
};

export function expression(s: Sci): string {
  return s.tokens.map((t) => shownAs[t]).join('');
}

const fns = new Set<Token>(['sqrt', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'log', 'ln']);
// Keys that act on what is already there: after =, they act on Ans.
const carries = new Set<Token>(['+', '-', '*', '/', '^', 'sq', 'inv', 'fact']);

export function pressSci(s: Sci, key: SciKey): Sci {
  switch (key) {
    // Ans and the angle unit outlive clearing, as on the real thing.
    case 'clear': return { ...sci0, ans: s.ans, angle: s.angle };
    case 'angle': return { ...s, angle: s.angle === 'deg' ? 'rad' : 'deg' };
    case 'back':
      // After an answer or an error, ⌫ goes back to editing the sum.
      if (s.done || s.error) return { ...s, result: null, error: false, done: false };
      return { ...s, tokens: s.tokens.slice(0, -1) };
    case '=': {
      if (s.tokens.length === 0) return s;
      const r = evaluate(s.tokens, s.ans, s.angle);
      if (!r.ok) return { ...s, result: r.error, error: true, done: false };
      const shown = format(r.value);
      if (shown === null) return { ...s, result: 'Math error', error: true, done: false };
      return { ...s, result: shown, error: false, ans: r.value, done: true };
    }
  }
  if (s.done) {
    const tokens: Token[] = carries.has(key) ? ['ans', key] : [key];
    return { ...s, tokens, result: null, error: false, done: false };
  }
  if (s.tokens.length >= maxTokens) return s;
  // An error stays on the screen until the sum is changed.
  return { ...s, tokens: [...s.tokens, key], result: null, error: false };
}

// ── Working it out ─────────────────────────────────────────────────────

export type Outcome = { ok: true; value: number } | { ok: false; error: 'Syntax error' | 'Math error' };

class SyntaxErr extends Error {}

const isDigit = (t: Token | undefined) => t !== undefined && /^[0-9.]$/.test(t);
// A token that begins a value, for implied multiplication: 2π, 3(4), 2sin(30).
const startsValue = (t: Token | undefined) =>
  t !== undefined && (isDigit(t) || t === '(' || t === 'pi' || t === 'e' || t === 'ans' || t === 'exp' || fns.has(t));

// Trigonometry in the unit chosen (angle.ts, exact at right angles in
// degrees). sin π in radians is 1.2e-16 in floating point; a calculator
// says 0.
function trig(fn: 'sin' | 'cos' | 'tan', x: number, angle: Angle): number {
  const v = trigIn(fn, x, angle);
  return Math.abs(v) < 1e-15 ? 0 : v;
}

// A sum or difference that cancels to floating-point crumbs is 0: 1 − 0.9 −
// 0.1 would otherwise show −2.8e-17. Only crumbs relative to the numbers
// added, so 1.6E−19 + 0 keeps its value.
function cancel(a: number, sum: number, b: number): number {
  return Math.abs(sum) < 1e-13 * Math.max(Math.abs(a), Math.abs(b)) ? 0 : sum;
}

function inverseTrig(fn: 'asin' | 'acos' | 'atan', x: number, angle: Angle): number {
  return inverseTrigIn(fn === 'asin' ? 'sin' : fn === 'acos' ? 'cos' : 'tan', x, angle);
}

function factorial(n: number): number {
  // 170! is the largest a double holds; a fraction has no factorial here.
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  let f = 1;
  for (let i = 2; i <= n; i++) f *= i;
  return f;
}

// A power, with the real cube (fifth, ...) root of a negative number:
// (−8)^(1/3) is −2 on a calculator, though Math.pow says NaN.
function power(b: number, x: number): number {
  if (b < 0 && !Number.isInteger(x)) {
    const n = 1 / x;
    const odd = Math.round(n);
    if (Math.abs(n - odd) < 1e-9 && Math.abs(odd) % 2 === 1) return -Math.pow(-b, x);
  }
  return Math.pow(b, x);
}

function applyFn(fn: Token, x: number, angle: Angle): number {
  switch (fn) {
    case 'sqrt': return x < 0 ? NaN : Math.sqrt(x);
    case 'sin': case 'cos': case 'tan': return trig(fn, x, angle);
    case 'asin': case 'acos': case 'atan': return inverseTrig(fn, x, angle);
    case 'log': return x <= 0 ? NaN : Math.log10(x);
    case 'ln': return x <= 0 ? NaN : Math.log(x);
  }
  throw new SyntaxErr();
}

// What a compiled sum is: a function of x (the graphing mode's variable)
// and Ans, built once and then run as often as needed, so a graph drawn
// from thousands of points never parses its expression more than once.
export type Compiled = (x: number, ans: number) => number;

// The tokens an expression may hold beyond the keypad's: the graphing
// mode's variable x and |…| as abs(.
export type ExprToken = Token | 'x' | 'abs';

// A recursive-descent parser over the tokens, lowest precedence first:
//   sum      = product (('+' | '-') product)*
//   product  = implied (('*' | '/') implied)*
//   implied  = signed (value-start signed)*      2π, 3(4+1), 2sin(30), 3x
//   signed   = ('-' | '+') signed | power
//   power    = postfix ('^' signed)?              right to left: 2^3^2 = 2^9
//   postfix  = primary ('sq' | 'inv' | 'fact')*
//   primary  = number | constant | Ans | x | '(' sum ')' | fn sum ')'
// A ')' missing at the end is taken as typed. It returns a closure per
// node rather than a number: the graph runs it once per point.
export function compile(tokens: readonly ExprToken[], angle: Angle): Compiled | null {
  let i = 0;
  const peek = () => tokens[i];
  const digit = (t: ExprToken | undefined) => t !== undefined && /^[0-9.]$/.test(t);
  const starts = (t: ExprToken | undefined) => t === 'x' || t === 'abs' || startsValue(t as Token | undefined);
  const konst = (v: number): Compiled => () => v;

  const sum = (): Compiled => {
    let v = product();
    for (let t = peek(); t === '+' || t === '-'; t = peek()) {
      i++;
      const a = v;
      const b = product();
      v = t === '+' ? (x, n) => { const l = a(x, n), r = b(x, n); return cancel(l, l + r, r); }
        : (x, n) => { const l = a(x, n), r = b(x, n); return cancel(l, l - r, r); };
    }
    return v;
  };
  const product = (): Compiled => {
    let v = implied();
    for (let t = peek(); t === '*' || t === '/'; t = peek()) {
      i++;
      const a = v;
      const b = implied();
      v = t === '*' ? (x, n) => a(x, n) * b(x, n) : (x, n) => { const r = b(x, n); return r === 0 ? NaN : a(x, n) / r; };
    }
    return v;
  };
  const implied = (): Compiled => {
    let v = signed();
    while (starts(peek())) {
      const a = v;
      const b = signed();
      v = (x, n) => a(x, n) * b(x, n);
    }
    return v;
  };
  const signed = (): Compiled => {
    const t = peek();
    if (t === '-' || t === '+') {
      i++;
      const v = signed();
      return t === '-' ? (x, n) => -v(x, n) : v;
    }
    return pow();
  };
  const pow = (): Compiled => {
    const b = postfix();
    if (peek() !== '^') return b;
    i++;
    const e = signed();
    return (x, n) => power(b(x, n), e(x, n));
  };
  const postfix = (): Compiled => {
    let v = primary();
    for (let t = peek(); t === 'sq' || t === 'inv' || t === 'fact'; t = peek()) {
      i++;
      const a = v;
      v = t === 'sq' ? (x, n) => { const y = a(x, n); return y * y; }
        : t === 'inv' ? (x, n) => { const y = a(x, n); return y === 0 ? NaN : 1 / y; }
          : (x, n) => factorial(a(x, n));
    }
    return v;
  };
  const closing = () => {
    if (peek() === ')') i++;
    else if (peek() !== undefined) throw new SyntaxErr();
  };
  const primary = (): Compiled => {
    const t = peek();
    if (t === undefined) throw new SyntaxErr();
    if (digit(t) || t === 'exp') return konst(number());
    i++;
    if (t === 'pi') return konst(Math.PI);
    if (t === 'e') return konst(Math.E);
    if (t === 'ans') return (_x, n) => n;
    if (t === 'x') return (x) => x;
    if (t === '(') {
      const v = sum();
      closing();
      return v;
    }
    if (t === 'abs') {
      const v = sum();
      closing();
      return (x, n) => Math.abs(v(x, n));
    }
    if (fns.has(t as Token)) {
      const v = sum();
      closing();
      return (x, n) => applyFn(t as Token, v(x, n), angle);
    }
    throw new SyntaxErr();
  };
  // Digits and one point, then E and a whole power of ten: 6.02E23, 1.6E−19.
  // E with no number before it is 1 × 10^n, as on a Casio.
  const number = (): number => {
    let text = '';
    while (digit(peek())) text += tokens[i++];
    if (text !== '' && (text === '.' || text.split('.').length > 2)) throw new SyntaxErr();
    let v = text === '' ? 1 : Number(text);
    if (peek() === 'exp') {
      i++;
      let sign = 1;
      if (peek() === '-' || peek() === '+') sign = tokens[i++] === '-' ? -1 : 1;
      let digits = '';
      while (peek() !== undefined && /^[0-9]$/.test(peek()!)) digits += tokens[i++];
      if (digits === '') throw new SyntaxErr();
      // Multiplying by 10^n in one step keeps 1.6E−19 as 1.6e-19 exactly.
      v = Number(`${v}e${sign * Number(digits)}`);
    }
    return v;
  };

  try {
    const v = sum();
    if (i < tokens.length) throw new SyntaxErr();
    return v;
  } catch (e) {
    if (e instanceof SyntaxErr) return null;
    throw e;
  }
}

// Works a sum out: compiled, then run once.
export function evaluate(tokens: readonly Token[], ans: number, angle: Angle): Outcome {
  const f = compile(tokens, angle);
  if (!f) return { ok: false, error: 'Syntax error' };
  const v = f(0, ans);
  // Floating point's other crumbs (sin 30° is 0.49999999999999994) the
  // display's twelve figures tidy away (basic.ts, format).
  return Number.isFinite(v) ? { ok: true, value: v } : { ok: false, error: 'Math error' };
}

// The keyboard's keys, while the calculator has focus. Letters for the
// functions, so a laptop user never needs the mouse: s c t (sin cos tan),
// l (log), n (ln), r (root), p (π), e, a (Ans).
export function sciKeyOf(e: { key: string }): SciKey | null {
  const k = e.key;
  if (/^[0-9]$/.test(k) || k === '.' || k === '(' || k === ')' || k === '^') return k as SciKey;
  if (k === ',') return '.';
  if (k === '+' || k === '-' || k === '*' || k === '/') return k;
  if (k === 'x' || k === 'X') return '*';
  if (k === '!') return 'fact';
  if (k === 'Enter' || k === '=') return '=';
  if (k === 'Backspace') return 'back';
  if (k === 'Delete') return 'clear';
  const letters: Record<string, SciKey> = { s: 'sin', c: 'cos', t: 'tan', l: 'log', n: 'ln', r: 'sqrt', p: 'pi', e: 'e', a: 'ans' };
  return letters[k] ?? null;
}
