// The graphing calculator's expression language: what a line of the graph
// list may say, read into a tree and compiled into a plain function of x
// and y. It is the scientific evaluator's grammar (scientific.ts: implied
// multiplication binds tighter than ÷, functions take brackets or not)
// widened to what a graphing calculator needs and a keypad never types:
// any letter as a variable (sliders: y = mx + b), subscripts (x₁ is
// typed x1 or x_1, for a table's columns), functions defined in another
// line (f(x) = x², then f(x − 1)), several arguments (min, max, mod),
// and braces, Desmos's restrictions and pieces: {0 < x < 5} is 1 where
// it holds and undefined elsewhere, so y = x² {0 < x < 5} draws only that
// part, and {x < 0: −x, x} is |x|.
//
// Pure and with no imports beyond this folder, like the rest of the
// calculator, so the phone apps run it too. Never eval: a tree is compiled
// once into closures, and a frame of the graph runs only those.

import { inverseTrigIn, trigIn, type Angle } from './angle';

// ── Tokens ─────────────────────────────────────────────────────────────

export type Relation = '=' | '<' | '<=' | '>' | '>=';
export type Rel = Relation | '~';

type Op = '+' | '-' | '*' | '/' | '^' | '(' | ')' | ',' | '|' | '{' | '}' | ':' | '!' | 'sq' | 'cube' | 'inv';

// s and e are where the token sits in the text (the table's "for this
// function" rewrites x in place by them).
export type Tok =
  | { k: 'num'; v: number; s: number; e: number }
  | { k: 'id'; name: string; s: number; e: number }
  | { k: 'fn'; name: string; base?: string; s: number; e: number }
  | { k: 'op'; v: Op; s: number; e: number }
  | { k: 'rel'; v: Rel; s: number; e: number };

// Functions a line may use, each with its number of arguments.
const builtins: Record<string, number> = {
  arcsin: 1, arccos: 1, arctan: 1, asin: 1, acos: 1, atan: 1, sinh: 1, cosh: 1, tanh: 1,
  sin: 1, cos: 1, tan: 1, sec: 1, csc: 1, cot: 1, sqrt: 1, cbrt: 1, ln: 1, log: 1, exp: 1,
  abs: 1, floor: 1, ceil: 1, round: 1, sign: 1, min: 2, max: 2, mod: 2,
};
// Words, longest first so "arcsin" is not read as a, r, c, sin.
const words = [...Object.keys(builtins), 'theta', 'pi'].sort((a, b) => b.length - a.length);

const singles: Record<string, Op | Rel> = {
  '+': '+', '-': '-', '−': '-', '–': '-', '*': '*', '×': '*', '·': '*', '/': '/', '÷': '/', '^': '^',
  '(': '(', ')': ')', '[': '(', ']': ')', ',': ',', '|': '|', '{': '{', '}': '}', ':': ':', '!': '!',
  '²': 'sq', '³': 'cube', '=': '=', '<': '<', '>': '>', '≤': '<=', '≥': '>=', '~': '~', '∼': '~',
};
const relOf = new Set<string>(['=', '<', '>', '<=', '>=', '~']);

// Text into tokens. Letters are folded to lower case (students type Y = 2X
// as often as y = 2x). A letter not starting a function's name is one
// variable, so mx is m times x; digits or _ straight after it are its
// subscript, so x1 and x_1 are both x₁. π, θ and √ are their names.
export function tokenize(text: string): Tok[] | null {
  const out: Tok[] = [];
  const src = text.toLowerCase();
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    const s = i;
    if (c === ' ' || c === '\t') { i++; continue; }
    // A LaTeX command: one the language knows by name (\pi, \sin) is that
    // name; any other (\alpha, \infty) cannot be read, rather than being
    // taken as a product of its letters.
    if (c === '\\') {
      const m = /^[a-z]+/.exec(src.slice(i + 1));
      if (!m || !words.includes(m[0])) return null;
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      while (i < src.length && /[0-9.]/.test(src[i]!)) i++;
      const t = src.slice(s, i);
      if (t === '.' || t.split('.').length > 2) return null;
      out.push({ k: 'num', v: Number(t), s, e: i });
      continue;
    }
    if (c === '<' || c === '>') {
      if (src[i + 1] === '=') { out.push({ k: 'rel', v: `${c}=` as Rel, s, e: i + 2 }); i += 2; continue; }
    }
    if (c === '⁻' && src[i + 1] === '¹') { out.push({ k: 'op', v: 'inv', s, e: i + 2 }); i += 2; continue; }
    if (c === 'π') { out.push({ k: 'id', name: 'pi', s, e: i + 1 }); i++; continue; }
    if (c === 'θ') { out.push({ k: 'id', name: 'theta', s, e: i + 1 }); i++; continue; }
    if (c === '√') { out.push({ k: 'fn', name: 'sqrt', s, e: i + 1 }); i++; continue; }
    if (c === '∛') { out.push({ k: 'fn', name: 'cbrt', s, e: i + 1 }); i++; continue; }
    const one = singles[c];
    if (one) {
      out.push(relOf.has(one) ? { k: 'rel', v: one as Rel, s, e: i + 1 } : { k: 'op', v: one as Op, s, e: i + 1 });
      i++;
      continue;
    }
    if (/[a-z]/.test(c)) {
      const word = words.find((w) => src.startsWith(w, i));
      if (word) {
        i += word.length;
        // log with a base, log_2 x: the base a number or one letter.
        const base = word === 'log' ? /^_(\d+(?:\.\d+)?|[a-z](?![a-z0-9]))/.exec(src.slice(i)) : null;
        if (base) {
          i += base[0].length;
          out.push({ k: 'fn', name: word, base: base[1]!, s, e: i });
        } else if (word in builtins) out.push({ k: 'fn', name: word, s, e: i });
        else out.push({ k: 'id', name: word, s, e: i });
        continue;
      }
      i++;
      let name = c;
      // A subscript: x_1, x_a1, or digits written straight on (x1). A
      // number subscript is digits alone, so m_1x_1 is m₁ times x₁.
      if (src[i] === '_' && /[a-z0-9]/.test(src[i + 1] ?? '')) {
        i++;
        const at = i;
        const digits = /[0-9]/.test(src[i]!);
        while (i < src.length && (digits ? /[0-9]/ : /[a-z0-9]/).test(src[i]!)) i++;
        name += `_${src.slice(at, i)}`;
      } else if (/[0-9]/.test(src[i] ?? '')) {
        const at = i;
        while (i < src.length && /[0-9]/.test(src[i]!)) i++;
        name += `_${src.slice(at, i)}`;
      }
      out.push({ k: 'id', name, s, e: i });
      continue;
    }
    return null;
  }
  return out;
}

// ── The tree ───────────────────────────────────────────────────────────

export type Node =
  | { t: 'num'; v: number }
  | { t: 'var'; name: string }
  | { t: 'neg'; a: Node }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { t: 'fact'; a: Node }
  | { t: 'abs'; a: Node }
  // A built-in function; pow is sin²x's 2, applied to the result; base
  // is log's, log_2 x (common log when there is none).
  | { t: 'fn'; name: string; args: Node[]; pow?: Node; base?: Node }
  // name(args): a function defined in another line, or, when name is a
  // variable, name times the bracket (a(x − h)² is a × (x − h)²). Which
  // one is settled when compiling, as Desmos does.
  | { t: 'call'; name: string; args: Node[] }
  // (a, b): a point, only as a whole line.
  | { t: 'tuple'; items: Node[] }
  | { t: 'piece'; branches: Branch[] };

// One part of a {…}: where cond holds, value (1 when there is none);
// a last part with no condition is the otherwise.
export interface Branch { cond: Cond | null; value: Node | null }
// A chain of comparisons: 0 < x < 5 is terms [0, x, 5] and rels [<, <].
export interface Cond { terms: Node[]; rels: Relation[] }

// A whole line: one expression, or expressions joined by relations
// (y = 2x, x² + y² < 25, y₁ ~ mx₁ + b).
export interface Statement { parts: Node[]; rels: Rel[] }

class ParseError extends Error {}

// A recursive-descent parser, lowest precedence first, the scientific
// evaluator's (scientific.ts, compile) with variables and braces:
//   chain    = sum (rel sum)*
//   sum      = product (('+' | '-') product)*
//   product  = implied (('*' | '/') implied)*
//   implied  = signed (value-start signed)*      2x, 3(x + 1), mx, x{x > 0}
//   signed   = ('-' | '+') signed | power
//   power    = postfix ('^' signed)?              right to left: 2^3^2 = 2^9
//   postfix  = primary ('²' | '³' | '⁻¹' | '!')*
//   primary  = number | name | name(args) | fn(args) | fn arg | (sum) | (sum, sum)
//            | |sum| | {branches}
// A function without its bracket takes what follows up to the next + − ×
// ÷ or another function, as on a graphing calculator: sin x + 1 is
// sin(x) + 1, sin 2x is sin(2x), sin x cos x is sin(x)·cos(x).
// A ")" missing at the very end is taken as typed.
export function parse(text: string): Statement | null {
  const toks = tokenize(text);
  if (!toks) return null;
  let i = 0;
  // Inside |…| a bar closes rather than opens.
  let bars = 0;
  const peek = () => toks[i];
  const isOp = (v: Op, t = peek()) => t?.k === 'op' && t.v === v;
  const fail = (): never => { throw new ParseError(); };
  const close = () => {
    if (isOp(')')) i++;
    else if (peek() !== undefined) fail();
  };
  const startsValue = (t: Tok | undefined) => t !== undefined && (t.k === 'num' || t.k === 'id' || t.k === 'fn'
    || (t.k === 'op' && (t.v === '(' || t.v === '{' || (t.v === '|' && bars === 0))));

  const sum = (): Node => {
    let v = product();
    for (let t = peek(); t?.k === 'op' && (t.v === '+' || t.v === '-'); t = peek()) {
      i++;
      v = { t: 'bin', op: t.v as '+' | '-', a: v, b: product() };
    }
    return v;
  };
  const product = (): Node => {
    let v = implied();
    for (let t = peek(); t?.k === 'op' && (t.v === '*' || t.v === '/'); t = peek()) {
      i++;
      v = { t: 'bin', op: t.v as '*' | '/', a: v, b: implied() };
    }
    return v;
  };
  const implied = (stopAtFn = false): Node => {
    let v = signed();
    while (startsValue(peek()) && !(stopAtFn && peek()!.k === 'fn')) v = { t: 'bin', op: '*', a: v, b: signed() };
    return v;
  };
  const signed = (): Node => {
    const t = peek();
    if (t?.k === 'op' && (t.v === '-' || t.v === '+')) {
      i++;
      const v = signed();
      return t.v === '-' ? { t: 'neg', a: v } : v;
    }
    return power();
  };
  const power = (): Node => {
    const b = postfix();
    if (!isOp('^')) return b;
    i++;
    return { t: 'bin', op: '^', a: b, b: signed() };
  };
  const postfix = (): Node => {
    let v = primary();
    for (let t = peek(); t?.k === 'op' && (t.v === 'sq' || t.v === 'cube' || t.v === 'inv' || t.v === '!'); t = peek()) {
      i++;
      if (t.v === '!') v = { t: 'fact', a: v };
      else if (t.v === 'inv') v = { t: 'bin', op: '/', a: { t: 'num', v: 1 }, b: v };
      else v = { t: 'bin', op: '^', a: v, b: { t: 'num', v: t.v === 'sq' ? 2 : 3 } };
    }
    return v;
  };
  const args = (): Node[] => {
    // After the "(": arguments to the matching ")".
    const list = [sum()];
    while (isOp(',')) { i++; list.push(sum()); }
    close();
    return list;
  };
  const primary = (): Node => {
    const t = peek();
    if (!t) return fail();
    i++;
    if (t.k === 'num') return { t: 'num', v: t.v };
    if (t.k === 'id') {
      // π and e stay names until compiled, so the line shows them as typed.
      if (t.name === 'pi' || t.name === 'e') return { t: 'var', name: t.name };
      // A name straight before a bracket may be a function: settled later.
      if (isOp('(')) { i++; return { t: 'call', name: t.name, args: args() }; }
      return { t: 'var', name: t.name };
    }
    if (t.k === 'fn') {
      const f = fn(t.name);
      if (t.base === undefined || f.t !== 'fn') return f;
      const base: Node = /^\d/.test(t.base) ? { t: 'num', v: Number(t.base) } : { t: 'var', name: t.base };
      return { ...f, base };
    }
    if (t.k === 'op') {
      if (t.v === '(') {
        const first = sum();
        if (isOp(',')) {
          const items = [first];
          while (isOp(',')) { i++; items.push(sum()); }
          close();
          return { t: 'tuple', items };
        }
        close();
        return first;
      }
      if (t.v === '|') {
        bars++;
        const a = sum();
        bars--;
        if (!isOp('|')) fail();
        i++;
        return { t: 'abs', a };
      }
      if (t.v === '{') return piece();
    }
    return fail();
  };
  // sin x, sin(x), sin²x, sin^2(x), sin⁻¹x and sin^-1(x) (the inverse).
  const fn = (name: string): Node => {
    let pow: Node | undefined;
    if (isOp('sq') || isOp('cube')) { pow = { t: 'num', v: isOp('sq') ? 2 : 3 }; i++; }
    else if (isOp('inv') || (isOp('^') && isOp('-', toks[i + 1]) && toks[i + 2]?.k === 'num' && (toks[i + 2] as { v: number }).v === 1)) {
      const inverse: Record<string, string> = { sin: 'asin', cos: 'acos', tan: 'atan' };
      if (!inverse[name]) fail();
      i += isOp('inv') ? 1 : 3;
      name = inverse[name]!;
    } else if (isOp('^')) {
      i++;
      pow = postfix();
    }
    const n = builtins[name]!;
    let list: Node[];
    if (isOp('(')) { i++; list = args(); }
    else list = [implied(true)];
    if (list.length !== n) fail();
    return pow ? { t: 'fn', name, args: list, pow } : { t: 'fn', name, args: list };
  };
  // {cond: value, cond: value, otherwise}
  const piece = (): Node => {
    const branches: Branch[] = [];
    for (;;) {
      const first = sum();
      let branch: Branch;
      if (peek()?.k === 'rel') {
        const cond: Cond = { terms: [first], rels: [] };
        for (let t = peek(); t?.k === 'rel'; t = peek()) {
          if (t.v === '~') fail();
          i++;
          cond.rels.push(t.v as Relation);
          cond.terms.push(sum());
        }
        let value: Node | null = null;
        if (isOp(':')) { i++; value = sum(); }
        branch = { cond, value };
      } else branch = { cond: null, value: first };
      branches.push(branch);
      if (isOp(',')) { i++; continue; }
      if (isOp('}')) { i++; break; }
      // A brace left open at the very end is taken as closed.
      if (peek() === undefined) break;
      fail();
    }
    return { t: 'piece', branches };
  };

  try {
    if (toks.length === 0) return { parts: [], rels: [] };
    const parts = [sum()];
    const rels: Rel[] = [];
    for (let t = peek(); t?.k === 'rel'; t = peek()) {
      i++;
      rels.push(t.v);
      parts.push(sum());
    }
    if (i < toks.length) return null;
    return { parts, rels };
  } catch (e) {
    if (e instanceof ParseError) return null;
    throw e;
  }
}

// ── What a tree uses ───────────────────────────────────────────────────

const constants: Record<string, number> = { pi: Math.PI, e: Math.E };

// Every name a tree reads (but π and e): variables, and the names before
// brackets (each may be a function or a variable; the caller knows which).
export function names(n: Node, out = new Set<string>()): Set<string> {
  switch (n.t) {
    case 'num': break;
    case 'var': if (!(n.name in constants)) out.add(n.name); break;
    case 'neg': case 'fact': case 'abs': names(n.a, out); break;
    case 'bin': names(n.a, out); names(n.b, out); break;
    case 'fn': n.args.forEach((a) => names(a, out)); if (n.pow) names(n.pow, out); if (n.base) names(n.base, out); break;
    case 'call': out.add(n.name); n.args.forEach((a) => names(a, out)); break;
    case 'tuple': n.items.forEach((a) => names(a, out)); break;
    case 'piece':
      for (const b of n.branches) {
        b.cond?.terms.forEach((a) => names(a, out));
        if (b.value) names(b.value, out);
      }
  }
  return out;
}

// ── Compiling ──────────────────────────────────────────────────────────

export type Fn2 = (x: number, y: number) => number;

// A function defined in a line: f(x) = x², its parameters and body.
export interface UserFn { params: string[]; body: Node }

// What the other lines define: a name's value (a slider, a = 3, a fitted
// parameter), or a function. Either may throw a CompileError (a cycle, a
// line that cannot be read). And the angle unit the whole graph works in
// (its Deg/Rad switch), which every sine and inverse sine follows.
export interface Env {
  constant(name: string): number | undefined;
  fn(name: string): UserFn | undefined;
  angle: Angle;
}

export class CompileError extends Error {
  constructor(message: string, readonly missing: string[] = []) { super(message); }
}

// Names a line may leave undefined and be offered a slider for: one letter,
// perhaps with a subscript, never x or y.
export const sliderName = (name: string) => /^[a-z](_[a-z0-9]+)?$/.test(name) && name !== 'x' && name !== 'y';

// The value at a chain of comparisons, with a little room for floating
// point at the ends ({x ≤ 0.3} holds at 0.1 + 0.2).
function holds(rels: Relation[], vals: number[]): boolean {
  for (let k = 0; k < rels.length; k++) {
    const a = vals[k]!;
    const b = vals[k + 1]!;
    if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
    const tol = 1e-12 * Math.max(1, Math.abs(a), Math.abs(b));
    switch (rels[k]) {
      case '<': if (!(a < b)) return false; break;
      case '>': if (!(a > b)) return false; break;
      case '<=': if (!(a <= b + tol)) return false; break;
      case '>=': if (!(a >= b - tol)) return false; break;
      case '=': if (!(Math.abs(a - b) <= tol)) return false; break;
    }
  }
  return true;
}

// A power, with the real odd root of a negative number: (−8)^(1/3) is −2
// on a graphing calculator (and the cube root curve has its left half),
// though Math.pow says NaN.
function power(b: number, x: number): number {
  if (b < 0 && !Number.isInteger(x)) {
    const n = 1 / x;
    const odd = Math.round(n);
    if (Math.abs(n - odd) < 1e-9 && Math.abs(odd) % 2 === 1) return -Math.pow(-b, x);
  }
  return Math.pow(b, x);
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  let f = 1;
  for (let i = 2; i <= n; i++) f *= i;
  return f;
}

// The built-ins, in radians, as a graph is drawn unless it is switched to
// degrees (oneDeg below). A value outside a function's domain is NaN,
// which the graph leaves undrawn.
const one: Record<string, (a: number) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  sec: (a) => 1 / Math.cos(a), csc: (a) => 1 / Math.sin(a), cot: (a) => 1 / Math.tan(a),
  asin: Math.asin, acos: Math.acos, atan: Math.atan, arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  sqrt: (a) => (a < 0 ? NaN : Math.sqrt(a)), cbrt: Math.cbrt,
  ln: (a) => (a <= 0 ? NaN : Math.log(a)), log: (a) => (a <= 0 ? NaN : Math.log10(a)), exp: Math.exp,
  abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign,
};
// The same in degrees: the trigonometry through angle.ts (sin 30 is 0.5,
// exact at right angles, tan 90 no value) and the inverses giving degrees;
// everything else as in radians. Chosen once when a line is compiled, so a
// point drawn costs no test of the unit.
const sinD = (a: number) => trigIn('sin', a, 'deg');
const cosD = (a: number) => trigIn('cos', a, 'deg');
const tanD = (a: number) => trigIn('tan', a, 'deg');
const asinD = (a: number) => inverseTrigIn('sin', a, 'deg');
const acosD = (a: number) => inverseTrigIn('cos', a, 'deg');
const atanD = (a: number) => inverseTrigIn('tan', a, 'deg');
const oneDeg: Record<string, (a: number) => number> = {
  ...one,
  sin: sinD, cos: cosD, tan: tanD,
  // 1/0 at a right angle is no value, as x/0 is everywhere else here.
  sec: (a) => { const c = cosD(a); return c === 0 ? NaN : 1 / c; },
  csc: (a) => { const v = sinD(a); return v === 0 ? NaN : 1 / v; },
  cot: (a) => { const t = tanD(a); return t === 0 ? NaN : 1 / t; },
  asin: asinD, acos: acosD, atan: atanD, arcsin: asinD, arccos: acosD, arctan: atanD,
};
const two: Record<string, (a: number, b: number) => number> = {
  min: Math.min, max: Math.max,
  // The mathematician's mod: mod(−1, 3) is 2, as Desmos says.
  mod: (a, b) => (b === 0 ? NaN : ((a % b) + b) % b),
};

// A tree into a function of (x, y). locals are the names bound here: x
// and y themselves, a function's parameters at one call, a regression's
// column and parameters. Every other name comes from env; one with no
// value anywhere is collected in missing (the line then offers sliders
// for them) and reads as NaN. Compiling never runs the line.
export function compile(n: Node, env: Env, locals: ReadonlyMap<string, Fn2>, missing: Set<string>, calling: string[] = []): Fn2 {
  const c = (m: Node) => compile(m, env, locals, missing, calling);
  const nameValue = (name: string): Fn2 => {
    const local = locals.get(name);
    if (local) return local;
    if (name in constants) { const v = constants[name]!; return () => v; }
    if (env.fn(name)) throw new CompileError(`${name} needs a bracket: ${name}(x)`);
    const v = env.constant(name);
    if (v !== undefined) return () => v;
    if (name === 'theta') throw new CompileError('θ is not used here');
    missing.add(name);
    return () => NaN;
  };
  switch (n.t) {
    case 'num': { const v = n.v; return () => v; }
    case 'var': return nameValue(n.name);
    case 'neg': { const a = c(n.a); return (x, y) => -a(x, y); }
    case 'fact': { const a = c(n.a); return (x, y) => factorial(a(x, y)); }
    case 'abs': { const a = c(n.a); return (x, y) => Math.abs(a(x, y)); }
    case 'bin': {
      const a = c(n.a);
      const b = c(n.b);
      switch (n.op) {
        case '+': return (x, y) => a(x, y) + b(x, y);
        case '-': return (x, y) => a(x, y) - b(x, y);
        case '*': return (x, y) => a(x, y) * b(x, y);
        // x/0 has no value (rather than ±Infinity), so 1/x breaks at 0.
        case '/': return (x, y) => { const d = b(x, y); return d === 0 ? NaN : a(x, y) / d; };
        case '^': {
          // x² is the commonest power on any graph: a multiplication.
          if (n.b.t === 'num' && n.b.v === 2) return (x, y) => { const v = a(x, y); return v * v; };
          return (x, y) => power(a(x, y), b(x, y));
        }
      }
      break;
    }
    case 'fn': {
      const pw = n.pow ? c(n.pow) : null;
      let f: Fn2;
      if (n.args.length === 2) {
        const g = two[n.name]!;
        const a = c(n.args[0]!);
        const b = c(n.args[1]!);
        f = (x, y) => g(a(x, y), b(x, y));
      } else if (n.base?.t === 'num' && (n.base.v === 10 || n.base.v === 2)) {
        // The commonest bases exactly, as log and log2 give them (ln a / ln 10
        // can be off in the last place: log_10 1000 would not be 3).
        const g = n.base.v === 10 ? one.log! : (v: number) => (v <= 0 ? NaN : Math.log2(v));
        const a = c(n.args[0]!);
        f = (x, y) => g(a(x, y));
      } else if (n.base) {
        // log_b a as ln a / ln b; a base of 1 or below 0 has no logarithm.
        const a = c(n.args[0]!);
        const b = c(n.base);
        f = (x, y) => {
          const bv = b(x, y);
          const av = a(x, y);
          return bv <= 0 || bv === 1 || av <= 0 ? NaN : Math.log(av) / Math.log(bv);
        };
      } else {
        const g = (env.angle === 'deg' ? oneDeg : one)[n.name]!;
        const a = c(n.args[0]!);
        f = (x, y) => g(a(x, y));
      }
      if (!pw) return f;
      return (x, y) => power(f(x, y), pw(x, y));
    }
    case 'call': {
      const def = env.fn(n.name);
      if (!def) {
        // Not a function: a variable times the bracket, a(x − h) is a × (x − h).
        if (n.args.length !== 1) throw new CompileError(`${n.name} is not a function`);
        const a = nameValue(n.name);
        const b = c(n.args[0]!);
        return (x, y) => a(x, y) * b(x, y);
      }
      if (calling.includes(n.name)) throw new CompileError(`${n.name} uses itself`);
      if (def.params.length !== n.args.length) throw new CompileError(`${n.name} takes ${def.params.length}`);
      // The body is compiled afresh for each call, its parameters read
      // from this call's own slots: no allocation per point, and no call
      // can clobber another's (a function cannot reach itself).
      const frame = new Float64Array(def.params.length);
      const argFns = n.args.map(c);
      const bound = new Map<string, Fn2>();
      def.params.forEach((p, k) => bound.set(p, () => frame[k]!));
      const body = compile(def.body, env, bound, missing, [...calling, n.name]);
      if (argFns.length === 1) {
        const a0 = argFns[0]!;
        return (x, y) => { frame[0] = a0(x, y); return body(0, 0); };
      }
      return (x, y) => {
        for (let k = 0; k < argFns.length; k++) frame[k] = argFns[k]!(x, y);
        return body(0, 0);
      };
    }
    case 'tuple': throw new CompileError('A point stands alone: (a, b)');
    case 'piece': {
      const parts = n.branches.map((b) => ({
        terms: b.cond ? b.cond.terms.map(c) : null,
        rels: b.cond?.rels ?? [],
        value: b.value ? c(b.value) : null,
      }));
      const vals: number[] = [];
      return (x, y) => {
        for (const p of parts) {
          if (p.terms) {
            for (let k = 0; k < p.terms.length; k++) vals[k] = p.terms[k]!(x, y);
            vals.length = p.terms.length;
            if (!holds(p.rels, vals)) continue;
          }
          return p.value ? p.value(x, y) : 1;
        }
        return NaN;
      };
    }
  }
  throw new CompileError('Cannot read this');
}

// A number as a readout shows it: up to ten significant figures, no float
// noise (0.1 + 0.2 is 0.3), and the crumbs of a cancelled sum (sin π) as 0.
export function formatValue(v: number): string {
  if (Number.isNaN(v)) return 'undefined';
  if (!Number.isFinite(v)) return v > 0 ? '∞' : '−∞';
  if (Math.abs(v) < 1e-13) return '0';
  const s = Number(v.toPrecision(10));
  const a = Math.abs(s);
  const t = a >= 1e10 || a < 1e-6 ? s.toExponential(4).replace(/\.?0+e/, 'e').replace('e+', 'e') : String(s);
  return t.replace('-', '−');
}

// ── Showing a line as maths ────────────────────────────────────────────

// A line as LaTeX, for KaTeX to set as it would be written: a/b as a
// fraction, powers raised, √ over its argument, subscripts, |x|, ≤, π
// and θ. null when the line cannot be read (it is then shown as typed).
export function toLatex(text: string): string | null {
  const st = parse(text);
  if (!st || st.parts.length === 0) return null;
  const rel: Record<Rel, string> = { '=': '=', '<': '<', '<=': '\\le ', '>': '>', '>=': '\\ge ', '~': '\\sim ' };
  const out: string[] = [];
  st.parts.forEach((p, k) => {
    if (k > 0) out.push(rel[st.rels[k - 1]!]);
    out.push(latex(p));
  });
  return out.join('');
}

const fnLatex: Record<string, string> = {
  sin: '\\sin', cos: '\\cos', tan: '\\tan', sec: '\\sec', csc: '\\csc', cot: '\\cot',
  asin: '\\sin^{-1}', acos: '\\cos^{-1}', atan: '\\tan^{-1}', arcsin: '\\arcsin', arccos: '\\arccos', arctan: '\\arctan',
  sinh: '\\sinh', cosh: '\\cosh', tanh: '\\tanh', ln: '\\ln', log: '\\log', exp: '\\exp', min: '\\min', max: '\\max',
};

const nameLatex = (name: string) => {
  if (name === 'pi') return '\\pi ';
  if (name === 'theta') return '\\theta ';
  const [base, sub] = name.split('_');
  return sub ? `${base}_{${sub}}` : base!;
};

const paren = (s: string) => `\\left(${s}\\right)`;
// A tree that a juxtaposition or power would split: wrapped in brackets.
const isSum = (n: Node) => n.t === 'bin' && (n.op === '+' || n.op === '-');
// Whether a tree's LaTeX begins with a digit (2·3 needs its dot; 2x does not).
const startsWithDigit = (n: Node): boolean => n.t === 'num' || (n.t === 'bin' && n.op !== '/' && startsWithDigit(n.a)) || (n.t === 'fact' && startsWithDigit(n.a));

function latex(n: Node): string {
  switch (n.t) {
    case 'num': return String(n.v);
    case 'var': return nameLatex(n.name);
    case 'neg': return `-${isSum(n.a) ? paren(latex(n.a)) : latex(n.a)}`;
    case 'fact': return `${n.a.t === 'num' || n.a.t === 'var' ? latex(n.a) : paren(latex(n.a))}!`;
    case 'abs': return `\\left|${latex(n.a)}\\right|`;
    case 'tuple': return paren(n.items.map(latex).join(','));
    case 'call': return `${nameLatex(n.name)}${paren(n.args.map(latex).join(','))}`;
    case 'fn': {
      const args = n.args.map(latex);
      if (n.name === 'sqrt') return `\\sqrt{${args[0]}}`;
      if (n.name === 'cbrt') return `\\sqrt[3]{${args[0]}}`;
      const name = fnLatex[n.name] ?? `\\operatorname{${n.name}}`;
      const base = n.base ? `_{${latex(n.base)}}` : '';
      return `${name}${base}${n.pow ? `^{${latex(n.pow)}}` : ''}${paren(args.join(','))}`;
    }
    case 'piece': {
      const rel: Record<Relation, string> = { '=': '=', '<': '<', '<=': '\\le ', '>': '>', '>=': '\\ge ' };
      const parts = n.branches.map((b) => {
        const cond = b.cond ? b.cond.terms.map((t, k) => (k > 0 ? rel[b.cond!.rels[k - 1]!] : '') + latex(t)).join('') : '';
        if (cond && b.value) return `${cond}:${latex(b.value)}`;
        return cond || latex(b.value!);
      });
      return `\\left\\{${parts.join(',')}\\right\\}`;
    }
    case 'bin': {
      const { a, b } = n;
      switch (n.op) {
        case '+': return `${latex(a)}+${latex(b)}`;
        case '-': return `${latex(a)}-${isSum(b) ? paren(latex(b)) : latex(b)}`;
        case '/': return `\\frac{${latex(a)}}{${latex(b)}}`;
        case '^': {
          const atomic = (a.t === 'num' && a.v >= 0) || a.t === 'var' || a.t === 'call' || a.t === 'abs' || (a.t === 'fn' && !a.pow);
          return `${atomic ? latex(a) : paren(latex(a))}^{${latex(b)}}`;
        }
        case '*': {
          const l = isSum(a) ? paren(latex(a)) : latex(a);
          const r = isSum(b) || b.t === 'neg' ? paren(latex(b)) : latex(b);
          return startsWithDigit(b) && !isSum(b) ? `${l}\\cdot ${r}` : `${l}${r}`;
        }
      }
    }
  }
  return '';
}

// Shortcuts while typing a line, as a graphing calculator's editor has:
// a word just finished becomes its symbol (sqrt → √, pi → π, theta → θ)
// and <= and >= become ≤ and ≥. caret is where the typing is; the new
// text and caret come back, or null when nothing changes.
export function shortcut(text: string, caret: number): { text: string; caret: number } | null {
  const before = text.slice(0, caret);
  const swaps: [string, string][] = [['sqrt', '√'], ['theta', 'θ'], ['pi', 'π'], ['<=', '≤'], ['>=', '≥']];
  // No name the calculator knows has these inside it, so each is taken
  // wherever it ends: 2pi, xpi and pi alike, as Desmos does.
  for (const [from, to] of swaps) {
    if (!before.endsWith(from)) continue;
    const start = caret - from.length;
    return { text: text.slice(0, start) + to + text.slice(caret), caret: start + to.length };
  }
  return null;
}
