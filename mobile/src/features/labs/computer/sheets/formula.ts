// Copied from web/src/prep/formula.ts; keep the two in step.
// A spreadsheet's formulas worked out in the browser, for a practical's
// sheet step: the values a learner's cells show as they type. It is a
// line-for-line twin of internal/qbank/formula.go, which is what marks
// the sheet; both are tested against the same table of formulas whose
// values LibreOffice Calc worked out (internal/qbank/testdata/formulas.json).
// Where Calc and Excel differ, both do as Excel does
// (internal/qbank/testdata/formulas.py lists those).
//
// It keeps the marker's limits, with the same numbers and the same way of
// counting (internal/qbank/testdata/formula_limits.json holds both to
// them): a sheet has a budget of work and shows #LIMIT! in every cell once
// it is spent; text joined with & stops at 32,767 characters; a formula at
// 8,192 characters and 64 levels of brackets.
//
// It also copies a formula to another cell, moving its relative references
// and keeping the ones with a $ (shiftFormula), which is what the fill
// handle does and what the computing practicals teach.

export type SheetValue =
  | { kind: 'empty' }
  | { kind: 'number'; num: number }
  | { kind: 'text'; text: string }
  | { kind: 'bool'; bool: boolean }
  | { kind: 'error'; code: string };

export const ErrDiv0 = '#DIV/0!';
export const ErrNA = '#N/A';
export const ErrRef = '#REF!';
export const ErrValue = '#VALUE!';
export const ErrName = '#NAME?';
export const ErrNum = '#NUM!';
export const ErrSyntax = '#ERROR!';
// Not Excel's: the sheet asked for more work than a sheet is given.
export const ErrLimit = '#LIMIT!';

// The limits, the same in internal/qbank/formula.go, which says what each
// is for. Lengths are a string's own length here: UTF-16 units, which is
// what the marker counts too.
export const SheetBudget = 2_000_000;
export const MaxSheetText = 32_767;
export const MaxFormula = 8_192;
const maxFormulaDepth = 64;

// readCost is what reading a value spends: 1, and 1 more for every 64
// characters of text.
const readCost = (v: SheetValue): number => (v.kind === 'text' ? 1 + (v.text.length >> 6) : 1);

const EMPTY: SheetValue = { kind: 'empty' };
const num = (v: number): SheetValue => (Number.isFinite(v) ? { kind: 'number', num: v } : err(ErrNum));
const text = (s: string): SheetValue => ({ kind: 'text', text: s });
const bool = (b: boolean): SheetValue => ({ kind: 'bool', bool: b });
const err = (code: string): SheetValue => ({ kind: 'error', code });

// round15 drops the binary noise below Excel's 15 significant digits.
export function round15(v: number): number {
  if (v === 0 || !Number.isFinite(v)) return v;
  return Number(v.toPrecision(15));
}

// formatGeneral writes a number as a General cell does, to 15 digits.
export function formatGeneral(v: number): string {
  const r = round15(v);
  if (r === 0) return '0';
  const a = Math.abs(r);
  if (a >= 1e21 || a < 1e-7) return String(r);
  // String() gives the shortest form, as Go's 'f' with -1 does.
  return String(r);
}

// shown is a value as its cell shows it.
export function shown(v: SheetValue): string {
  switch (v.kind) {
    case 'number': return formatGeneral(v.num);
    case 'text': return v.text;
    case 'error': return v.code;
    case 'bool': return v.bool ? 'TRUE' : 'FALSE';
  }
  return '';
}

// columnName is A for 0, … Z, AA.
export function columnName(c: number): string {
  let s = '';
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

export function cellName(col: number, row: number): string {
  return columnName(col) + String(row + 1);
}

// parseCellName reads "B7" (no $) into its column and row, from 0.
export function parseCellName(name: string): { col: number; row: number } | null {
  const m = /^([A-Z]{1,2})([1-9][0-9]*)$/.exec(name);
  if (!m) return null;
  let col = 0;
  for (const ch of m[1] ?? '') col = col * 26 + (ch.charCodeAt(0) - 64);
  return { col: col - 1, row: Number(m[2]) - 1 };
}

// ----------------------------------------------------------------- parsing

type Node =
  | { t: 'num'; v: number }
  | { t: 'str'; s: string }
  | { t: 'bool'; b: boolean }
  | { t: 'ref'; col: number; row: number }
  | { t: 'range'; c1: number; r1: number; c2: number; r2: number }
  | { t: 'unary'; op: string; x: Node }
  | { t: 'pct'; x: Node }
  | { t: 'bin'; op: string; l: Node; r: Node }
  | { t: 'call'; name: string; args: (Node | null)[] }
  | { t: 'bad'; code: string };

interface Token { kind: 'num' | 'str' | 'name' | 'op' | 'end'; text: string; at: number; end: number }
const END: Token = { kind: 'end', text: '', at: 0, end: 0 };

const isDigit = (c: string) => c >= '0' && c <= '9';
const isLetter = (c: string) => /\p{L}/u.test(c);

function tokenize(s: string): Token[] | null {
  const out: Token[] = [];
  const chars = Array.from(s);
  const r = { length: chars.length };
  const ch = (k: number) => chars[k] ?? '';
  const slice = (a: number, b: number) => chars.slice(a, b).join('');
  let i = 0;
  while (i < r.length) {
    const c = ch(i);
    if (/\s/.test(c)) {
      i++;
    } else if (isDigit(c) || (c === '.' && i + 1 < r.length && isDigit(ch(i + 1)))) {
      let j = i;
      while (j < r.length && (isDigit(ch(j)) || ch(j) === '.')) j++;
      if (j < r.length && (ch(j) === 'e' || ch(j) === 'E')) {
        let k = j + 1;
        if (k < r.length && (ch(k) === '+' || ch(k) === '-')) k++;
        if (k < r.length && isDigit(ch(k))) {
          while (k < r.length && isDigit(ch(k))) k++;
          j = k;
        }
      }
      out.push({ kind: 'num', text: slice(i, j), at: i, end: j });
      i = j;
    } else if (c === '"') {
      let b = '';
      let j = i + 1;
      let closed = false;
      while (j < r.length) {
        if (ch(j) === '"') {
          if (j + 1 < r.length && ch(j + 1) === '"') {
            b += '"';
            j += 2;
            continue;
          }
          closed = true;
          j++;
          break;
        }
        b += ch(j);
        j++;
      }
      if (!closed) return null;
      out.push({ kind: 'str', text: b, at: i, end: j });
      i = j;
    } else if (c === '$' || c === '_' || isLetter(c)) {
      let j = i;
      while (j < r.length && (ch(j) === '$' || ch(j) === '_' || ch(j) === '.' || isLetter(ch(j)) || isDigit(ch(j)))) j++;
      out.push({ kind: 'name', text: slice(i, j).toUpperCase(), at: i, end: j });
      i = j;
    } else {
      const two = i + 1 < r.length ? c + ch(i + 1) : '';
      if (two === '<>' || two === '<=' || two === '>=') {
        out.push({ kind: 'op', text: two, at: i, end: i + 2 });
        i += 2;
        continue;
      }
      const op = c === '×' ? '*' : c === '÷' ? '/' : c === '−' ? '-' : c;
      if (!'+-*/^&=<>%(),:'.includes(op)) return null;
      out.push({ kind: 'op', text: op, at: i, end: i + 1 });
      i++;
    }
  }
  out.push({ kind: 'end', text: '', at: r.length, end: r.length });
  return out;
}

class Parser {
  i = 0;
  ok = true;
  // How deep in brackets and signs: the parser calls itself once a level.
  depth = 0;
  constructor(private toks: Token[]) {}
  peek(): Token { return this.toks[this.i] ?? END; }
  next(): Token {
    const t = this.toks[this.i] ?? END;
    if (this.i < this.toks.length - 1) this.i++;
    return t;
  }
  isOp(...ops: string[]): boolean {
    const t = this.peek();
    return t.kind === 'op' && ops.includes(t.text);
  }
  comparison(): Node {
    let l = this.concat();
    while (this.isOp('=', '<>', '<', '>', '<=', '>=')) {
      const op = this.next().text;
      l = { t: 'bin', op, l, r: this.concat() };
    }
    return l;
  }
  concat(): Node {
    let l = this.additive();
    while (this.isOp('&')) {
      this.next();
      l = { t: 'bin', op: '&', l, r: this.additive() };
    }
    return l;
  }
  additive(): Node {
    let l = this.multiplicative();
    while (this.isOp('+', '-')) {
      const op = this.next().text;
      l = { t: 'bin', op, l, r: this.multiplicative() };
    }
    return l;
  }
  multiplicative(): Node {
    let l = this.power();
    while (this.isOp('*', '/')) {
      const op = this.next().text;
      l = { t: 'bin', op, l, r: this.power() };
    }
    return l;
  }
  // ^ goes left to right and a minus sign binds more tightly: −2^2 is 4.
  power(): Node {
    let l = this.unary();
    while (this.isOp('^')) {
      this.next();
      l = { t: 'bin', op: '^', l, r: this.unary() };
    }
    return l;
  }
  unary(): Node {
    if (this.isOp('-', '+')) {
      const op = this.next().text;
      if (++this.depth > maxFormulaDepth) return this.fail();
      const x = this.unary();
      this.depth--;
      return { t: 'unary', op, x };
    }
    let n = this.primary();
    while (this.isOp('%')) {
      this.next();
      n = { t: 'pct', x: n };
    }
    return n;
  }
  fail(): Node {
    this.ok = false;
    return { t: 'bad', code: ErrSyntax };
  }
  primary(): Node {
    if (++this.depth > maxFormulaDepth) return this.fail();
    const n = this.primaryInner();
    this.depth--;
    return n;
  }
  private primaryInner(): Node {
    const t = this.next();
    if (t.kind === 'num') {
      const v = Number(t.text);
      return Number.isNaN(v) || !/^(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t.text) ? this.fail() : { t: 'num', v };
    }
    if (t.kind === 'str') return { t: 'str', s: t.text };
    if (t.kind === 'name') {
      if (this.isOp('(')) {
        this.next();
        const args: (Node | null)[] = [];
        if (!this.isOp(')')) {
          for (;;) {
            if (this.isOp(',') || this.isOp(')')) args.push(null);
            else args.push(this.comparison());
            if (this.ok && this.isOp(',')) {
              this.next();
              continue;
            }
            break;
          }
        }
        if (!this.isOp(')')) return this.fail();
        this.next();
        return { t: 'call', name: t.text, args };
      }
      if (t.text === 'TRUE') return { t: 'bool', b: true };
      if (t.text === 'FALSE') return { t: 'bool', b: false };
      const at = parseRef(t.text);
      if (!at) return { t: 'bad', code: ErrName };
      if (this.isOp(':')) {
        this.next();
        const t2 = this.next();
        const to = t2.kind === 'name' ? parseRef(t2.text) : null;
        if (!to) return this.fail();
        return { t: 'range', c1: at.col, r1: at.row, c2: to.col, r2: to.row };
      }
      return { t: 'ref', col: at.col, row: at.row };
    }
    if (t.kind === 'op' && t.text === '(') {
      const n = this.comparison();
      if (!this.isOp(')')) return this.fail();
      this.next();
      return n;
    }
    return this.fail();
  }
}

function parseFormula(src: string): Node | null {
  const toks = tokenize(src);
  if (!toks) return null;
  const p = new Parser(toks);
  const n = p.comparison();
  if (!p.ok || p.peek().kind !== 'end') return null;
  return n;
}

// parseRef reads B2, $B$2, B$2 or $B2.
const REF = /^(\$?)([A-Z]{1,2})(\$?)([1-9][0-9]*)$/;
function parseRef(s: string): { col: number; row: number } | null {
  if (!REF.test(s)) return null;
  return parseCellName(s.replace(/\$/g, ''));
}

// formulaRefers: a formula that refers to a cell, not a value with an =
// in front of it (=316).
export function formulaRefers(src: string): boolean {
  const t = src.trim();
  if (!t.startsWith('=')) return false;
  const n = parseFormula(t.slice(1));
  return n !== null && refers(n);
}

function refers(n: Node | null): boolean {
  if (!n) return false;
  switch (n.t) {
    case 'ref': case 'range': return true;
    case 'unary': case 'pct': return refers(n.x);
    case 'bin': return refers(n.l) || refers(n.r);
    case 'call': return n.args.some(refers);
  }
  return false;
}

// isFormula: what a cell holds is a formula.
export function isFormula(raw: string | undefined): boolean {
  return (raw ?? '').trim().startsWith('=');
}

// ----------------------------------------------------------------- the grid

export class Sheet {
  private done = new Map<number, SheetValue>();
  private busy = new Set<number>();
  private cells = new Map<number, string>();
  // What is left of the budget; below zero the sheet is over it. A cell is
  // worked out once and kept, so a sheet costs the same whatever order its
  // cells are asked for: the marker, which asks for a few, never refuses a
  // sheet this page, which asks for all, showed.
  private left = SheetBudget;
  private spend(n: number): boolean {
    this.left -= n;
    return this.left >= 0;
  }
  // spent is how much of the budget the sheet has used.
  get spent(): number { return SheetBudget - this.left; }
  constructor(readonly cols: number, readonly rows: number, ...typed: Record<string, string>[]) {
    for (const m of typed) {
      for (const [name, v] of Object.entries(m)) {
        const at = parseCellName(name);
        if (at && at.col < cols && at.row < rows && v.trim() !== '') this.cells.set(this.key(at.col, at.row), v);
      }
    }
  }
  private key(c: number, r: number) { return r * 1000 + c; }
  private inside(c: number, r: number) { return c >= 0 && r >= 0 && c < this.cols && r < this.rows; }

  value(name: string): SheetValue {
    const at = parseCellName(name);
    if (!at || at.col >= this.cols || at.row >= this.rows) return err(ErrRef);
    let v: SheetValue;
    try {
      v = this.at(at.col, at.row);
    } catch (e) {
      // A chain of cells and operators deeper than the browser's stack
      // (the marker's is far deeper). The sheet counts as over its budget,
      // so the page shows #LIMIT! and does not break; the marker may still
      // work such a sheet out, which errs on the learner's side.
      if (!(e instanceof RangeError)) throw e;
      this.left = -1;
      this.busy.clear();
    }
    // Every cell, not only the one that went over: which cell that is
    // depends on the order they were asked for.
    return this.left < 0 ? err(ErrLimit) : v!;
  }

  at(c: number, r: number): SheetValue {
    if (!this.inside(c, r)) return err(ErrRef);
    const k = this.key(c, r);
    if (this.left < 0) return err(ErrLimit);
    const known = this.done.get(k);
    if (known) {
      this.spend(readCost(known));
      return known;
    }
    if (this.busy.has(k)) return err(ErrRef); // a circular reference
    const raw = this.cells.get(k) ?? '';
    let v: SheetValue;
    if (raw.trim().startsWith('=')) {
      this.busy.add(k);
      const src = raw.trim().slice(1);
      const n = src.length <= MaxFormula ? parseFormula(src) : null;
      if (!n) v = err(ErrSyntax);
      else {
        v = this.eval(n);
        if (v.kind === 'empty') v = num(0);
      }
      this.busy.delete(k);
    } else {
      v = sheetLiteral(raw);
    }
    // Not kept: it is whatever was to hand when the budget ran out.
    if (this.left < 0) return err(ErrLimit);
    this.done.set(k, v);
    this.spend(readCost(v));
    return v;
  }

  private eval(n: Node | null | undefined): SheetValue {
    if (!this.spend(1)) return err(ErrLimit);
    if (!n) return EMPTY;
    switch (n.t) {
      case 'num': return num(n.v);
      case 'str': return text(n.s);
      case 'bool': return bool(n.b);
      case 'bad': return err(n.code);
      case 'ref': return this.at(n.col, n.row);
      case 'range':
        if (n.c1 === n.c2 && n.r1 === n.r2) return this.at(n.c1, n.r1);
        return err(ErrValue);
      case 'unary': {
        const v = toNumber(this.eval(n.x));
        if (v.kind === 'error' || n.op === '+') return v;
        return num(-(v as { num: number }).num);
      }
      case 'pct': {
        const v = toNumber(this.eval(n.x));
        return v.kind === 'error' ? v : num((v as { num: number }).num / 100);
      }
      case 'bin': return this.binary(n);
      case 'call': return this.call(n);
    }
  }

  private binary(n: Extract<Node, { t: 'bin' }>): SheetValue {
    const l = this.eval(n.l);
    const r = this.eval(n.r);
    if (n.op === '&') {
      if (l.kind === 'error') return l;
      if (r.kind === 'error') return r;
      // Excel's own limit and its own answer: without it =A1&A1 down a
      // column doubles the text in every row.
      const joined = shown(l) + shown(r);
      if (joined.length > MaxSheetText) return err(ErrValue);
      if (!this.spend(joined.length >> 6)) return err(ErrLimit);
      return text(joined);
    }
    if (['=', '<>', '<', '>', '<=', '>='].includes(n.op)) {
      if (l.kind === 'error') return l;
      if (r.kind === 'error') return r;
      return bool(holds(n.op, compareValues(l, r)));
    }
    const a = toNumber(l);
    const b = toNumber(r);
    if (a.kind === 'error') return a;
    if (b.kind === 'error') return b;
    const x = (a as { num: number }).num;
    const y = (b as { num: number }).num;
    switch (n.op) {
      case '+': return num(x + y);
      case '-': return num(x - y);
      case '*': return num(x * y);
      case '/': return y === 0 ? err(ErrDiv0) : num(x / y);
      case '^':
        if (x === 0 && y <= 0) return err(y === 0 ? ErrNum : ErrDiv0);
        return num(Math.pow(x, y));
    }
    return err(ErrValue);
  }

  // An argument's values: a range's cells, or one value.
  private values(n: Node | null | undefined): { vals: SheetValue[]; fromRange: boolean; cols: number } {
    if (n && n.t === 'range') {
      const c1 = Math.min(n.c1, n.c2), c2 = Math.max(n.c1, n.c2);
      const r1 = Math.min(n.r1, n.r2), r2 = Math.max(n.r1, n.r2);
      if (!this.inside(c2, r2)) return { vals: [err(ErrRef)], fromRange: false, cols: 1 };
      const vals: SheetValue[] = [];
      for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) vals.push(this.at(c, r));
      return { vals, fromRange: true, cols: c2 - c1 + 1 };
    }
    if (n && n.t === 'ref') return { vals: [this.at(n.col, n.row)], fromRange: true, cols: 1 };
    return { vals: [this.eval(n)], fromRange: false, cols: 1 };
  }

  private numbers(args: (Node | null)[]): number[] | SheetValue {
    const out: number[] = [];
    for (const a of args) {
      const av = this.values(a);
      for (const v of av.vals) {
        if (v.kind === 'error') return v;
        if (av.fromRange) {
          if (v.kind === 'number') out.push(v.num);
          continue;
        }
        const nv = toNumber(v);
        if (nv.kind === 'error') return nv;
        out.push((nv as { num: number }).num);
      }
    }
    return out;
  }

  private call(x: Extract<Node, { t: 'call' }>): SheetValue {
    const args = x.args;
    const count = (lo: number, hi: number) => args.length >= lo && args.length <= hi;
    switch (x.name) {
      case 'SUM': case 'AVERAGE': case 'MAX': case 'MIN': {
        if (args.length === 0) return err(ErrValue);
        const nums = this.numbers(args);
        if (!Array.isArray(nums)) return nums;
        return aggregate(x.name, nums);
      }
      case 'COUNT': {
        let n = 0;
        for (const a of args) {
          const av = this.values(a);
          for (const v of av.vals) {
            if (v.kind === 'number' || (!av.fromRange && v.kind !== 'empty' && toNumber(v).kind === 'number')) n++;
          }
        }
        return num(n);
      }
      case 'COUNTIF': case 'SUMIF': case 'AVERAGEIF': return this.conditional(x);
      case 'IF': {
        if (!count(1, 3)) return err(ErrValue);
        const [ok, bad] = toBool(this.eval(args[0]));
        if (bad) return bad;
        if (ok) return args.length < 2 ? bool(true) : this.branch(args[1]);
        return args.length < 3 ? bool(false) : this.branch(args[2]);
      }
      case 'AND': case 'OR': {
        if (args.length === 0) return err(ErrValue);
        let seen = false, all = true, any = false;
        for (const a of args) {
          const av = this.values(a);
          for (const v of av.vals) {
            if (v.kind === 'error') return v;
            if (av.fromRange && v.kind !== 'number' && v.kind !== 'bool') continue;
            const [b, bad] = toBool(v);
            if (bad) return bad;
            seen = true;
            all = all && b;
            any = any || b;
          }
        }
        if (!seen) return err(ErrValue);
        return bool(x.name === 'AND' ? all : any);
      }
      case 'NOT': {
        if (!count(1, 1)) return err(ErrValue);
        const [b, bad] = toBool(this.eval(args[0]));
        return bad ?? bool(!b);
      }
      case 'ROUND': {
        if (!count(2, 2)) return err(ErrValue);
        const v = toNumber(this.eval(args[0]));
        const d = toNumber(this.eval(args[1]));
        if (v.kind === 'error') return v;
        if (d.kind === 'error') return d;
        return num(roundExcel((v as { num: number }).num, Math.trunc((d as { num: number }).num)));
      }
      case 'INT': {
        if (!count(1, 1)) return err(ErrValue);
        const v = toNumber(this.eval(args[0]));
        return v.kind === 'error' ? v : num(Math.floor(round15((v as { num: number }).num)));
      }
      case 'MOD': {
        if (!count(2, 2)) return err(ErrValue);
        const a = toNumber(this.eval(args[0]));
        const b = toNumber(this.eval(args[1]));
        if (a.kind === 'error') return a;
        if (b.kind === 'error') return b;
        const p = (a as { num: number }).num, q = (b as { num: number }).num;
        if (q === 0) return err(ErrDiv0);
        return num(round15(p - q * Math.floor(p / q)));
      }
      case 'RANK': return this.rank(x);
      case 'VLOOKUP': return this.vlookup(x);
    }
    return err(ErrName);
  }

  private branch(n: Node | null | undefined): SheetValue {
    return n == null ? num(0) : this.eval(n);
  }

  private conditional(x: Extract<Node, { t: 'call' }>): SheetValue {
    const args = x.args;
    const hi = x.name === 'COUNTIF' ? 2 : 3;
    if (args.length < 2 || args.length > hi) return err(ErrValue);
    const asRange = (n: Node | null | undefined) => (n && n.t === 'range' ? n : n && n.t === 'ref' ? { t: 'range' as const, c1: n.col, r1: n.row, c2: n.col, r2: n.row } : null);
    const rng = asRange(args[0]);
    if (!rng) return err(ErrValue);
    const cv = this.eval(args[1]);
    if (cv.kind === 'error') return cv;
    const crit = parseCriterion(cv);
    const tested = this.values(rng);
    const only = tested.vals[0];
    if (tested.vals.length === 1 && only && only.kind === 'error' && !tested.fromRange) return only;
    let counted = tested;
    if (args.length === 3) {
      const start = asRange(args[2]);
      if (!start) return err(ErrValue);
      const c0 = Math.min(start.c1, start.c2), r0 = Math.min(start.r1, start.r2);
      const h = tested.vals.length / tested.cols;
      counted = this.values({ t: 'range', c1: c0, r1: r0, c2: c0 + tested.cols - 1, r2: r0 + h - 1 });
    }
    let n = 0, total = 0;
    for (let i = 0; i < tested.vals.length; i++) {
      const tv = tested.vals[i];
      if (!tv || !this.holds(crit, tv)) continue;
      if (x.name === 'COUNTIF') {
        n++;
        continue;
      }
      const v = counted.vals[i];
      if (!v) continue;
      if (v.kind === 'error') return v;
      if (v.kind === 'number') {
        n++;
        total += v.num;
      }
    }
    if (x.name === 'COUNTIF') return num(n);
    if (x.name === 'SUMIF') return num(total);
    return n === 0 ? err(ErrDiv0) : num(total / n);
  }

  private holds(c: Criterion, v: SheetValue): boolean {
    return criterionHolds(c, v, { left: this.left, spend: (n) => { this.left -= n; } });
  }

  private rank(x: Extract<Node, { t: 'call' }>): SheetValue {
    const args = x.args;
    if (args.length < 2 || args.length > 3) return err(ErrValue);
    const v = toNumber(this.eval(args[0]));
    if (v.kind === 'error') return v;
    let asc = false;
    if (args.length === 3 && args[2] !== null) {
      const o = toNumber(this.eval(args[2]));
      if (o.kind === 'error') return o;
      asc = (o as { num: number }).num !== 0;
    }
    const av = this.values(args[1]);
    if (!av.fromRange) return err(ErrValue);
    let pos = 1, found = false;
    for (const c of av.vals) {
      if (c.kind === 'error') return c;
      if (c.kind !== 'number') continue;
      const d = compareValues(c, v);
      if (d === 0) found = true;
      else if ((d > 0 && !asc) || (d < 0 && asc)) pos++;
    }
    return found ? num(pos) : err(ErrNA);
  }

  private vlookup(x: Extract<Node, { t: 'call' }>): SheetValue {
    const args = x.args;
    if (args.length < 3 || args.length > 4) return err(ErrValue);
    let want = this.eval(args[0]);
    if (want.kind === 'error') return want;
    const a = args[1];
    const rng = a && a.t === 'range' ? a : a && a.t === 'ref' ? { c1: a.col, r1: a.row, c2: a.col, r2: a.row } : null;
    if (!rng) return err(ErrValue);
    const ci = toNumber(this.eval(args[2]));
    if (ci.kind === 'error') return ci;
    let approx = true;
    if (args.length === 4 && args[3] !== null) {
      const [b, bad] = toBool(this.eval(args[3]));
      if (bad) return bad;
      approx = b;
    }
    const c1 = Math.min(rng.c1, rng.c2), c2 = Math.max(rng.c1, rng.c2);
    const r1 = Math.min(rng.r1, rng.r2), r2 = Math.max(rng.r1, rng.r2);
    if (!this.inside(c2, r2)) return err(ErrRef);
    const col = Math.trunc((ci as { num: number }).num);
    if (col < 1) return err(ErrValue);
    if (col > c2 - c1 + 1) return err(ErrRef);
    if (want.kind === 'empty') want = num(0);
    let found = -1;
    for (let r = r1; r <= r2; r++) {
      const k = this.at(c1, r);
      if (k.kind === 'empty' || k.kind === 'error') continue;
      if (!approx) {
        if (k.kind === want.kind && compareValues(k, want) === 0) {
          found = r;
          break;
        }
        continue;
      }
      if (k.kind !== want.kind) continue;
      if (compareValues(k, want) > 0) break;
      found = r;
    }
    if (found < 0) return err(ErrNA);
    const v = this.at(c1 + col - 1, found);
    return v.kind === 'empty' ? num(0) : v;
  }
}

// sheetLiteral is a typed value that is not a formula.
export function sheetLiteral(raw: string): SheetValue {
  const t = raw.trim();
  if (t === '') return EMPTY;
  if (t.startsWith("'")) return text(t.slice(1));
  if (t.toUpperCase() === 'TRUE') return bool(true);
  if (t.toUpperCase() === 'FALSE') return bool(false);
  const n = literalNumber(t);
  return n === null ? text(t) : num(n);
}

function literalNumber(s: string): number | null {
  const t = s.replace(/−/g, '-');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t)) return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

function toNumber(v: SheetValue): SheetValue {
  switch (v.kind) {
    case 'number': case 'error': return v;
    case 'empty': return num(0);
    case 'bool': return num(v.bool ? 1 : 0);
  }
  const n = literalNumber(v.text.trim());
  return n === null ? err(ErrValue) : num(n);
}

// toBool is a condition; the second item is the error, when there is one.
function toBool(v: SheetValue): [boolean, SheetValue | null] {
  switch (v.kind) {
    case 'bool': return [v.bool, null];
    case 'number': return [v.num !== 0, null];
    case 'empty': return [false, null];
    case 'text':
      if (v.text.toUpperCase() === 'TRUE') return [true, null];
      if (v.text.toUpperCase() === 'FALSE') return [false, null];
      return [false, err(ErrValue)];
  }
  return [false, v];
}

function holds(op: string, c: number): boolean {
  switch (op) {
    case '=': return c === 0;
    case '<>': return c !== 0;
    case '<': return c < 0;
    case '>': return c > 0;
    case '<=': return c <= 0;
  }
  return c >= 0;
}

const rankOf = (v: SheetValue) => (v.kind === 'number' ? 0 : v.kind === 'text' ? 1 : 2);
const emptyAs = (k: SheetValue['kind']): SheetValue => (k === 'text' ? text('') : k === 'bool' ? bool(false) : num(0));

// compareValues orders two values as Excel does.
export function compareValues(a0: SheetValue, b0: SheetValue): number {
  if (a0.kind === 'empty' && b0.kind === 'empty') return 0;
  const a = a0.kind === 'empty' ? emptyAs(b0.kind) : a0;
  const b = b0.kind === 'empty' ? emptyAs(a.kind) : b0;
  const ra = rankOf(a), rb = rankOf(b);
  if (ra !== rb) return ra - rb;
  if (a.kind === 'number' && b.kind === 'number') {
    const x = round15(a.num), y = round15(b.num);
    return x < y ? -1 : x > y ? 1 : 0;
  }
  if (a.kind === 'text' && b.kind === 'text') {
    const x = a.text.toLowerCase(), y = b.text.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  }
  const x = (a as { bool: boolean }).bool, y = (b as { bool: boolean }).bool;
  return x === y ? 0 : y ? -1 : 1;
}

function aggregate(name: string, nums: number[]): SheetValue {
  if (name === 'SUM') return num(nums.reduce((s, v) => s + v, 0));
  if (name === 'AVERAGE') return nums.length === 0 ? err(ErrDiv0) : num(nums.reduce((s, v) => s + v, 0) / nums.length);
  if (nums.length === 0) return num(0);
  let m = nums[0] ?? 0;
  for (const v of nums.slice(1)) if ((name === 'MAX' && v > m) || (name === 'MIN' && v < m)) m = v;
  return num(m);
}

// roundExcel rounds half away from zero, after dropping binary noise.
export function roundExcel(v: number, places: number): number {
  if (places > 15 || places < -15) return v;
  const p = Math.pow(10, Math.abs(places));
  const y = places >= 0 ? round15(v * p) : round15(v / p);
  let r = Math.floor(Math.abs(y) + 0.5);
  if (y < 0) r = -r;
  return places >= 0 ? r / p : r * p;
}

// pattern is the text as a wildcard pattern, in small letters: made once
// for the whole range, not once a cell.
interface Criterion { op: string; num?: number; text: string; bool?: boolean; pattern: string[] }

function parseCriterion(v: SheetValue): Criterion {
  if (v.kind === 'number') return { op: '=', num: v.num, text: '', pattern: [] };
  if (v.kind === 'bool') return { op: '=', bool: v.bool, text: '', pattern: [] };
  if (v.kind !== 'text') return { op: '=', text: '', pattern: [] };
  let t = v.text;
  let op = '=';
  for (const o of ['<>', '<=', '>=', '=', '<', '>']) {
    if (t.startsWith(o)) {
      op = o;
      t = t.slice(o.length);
      break;
    }
  }
  const c: Criterion = { op, text: t, pattern: Array.from(t.toLowerCase()) };
  const n = t.trim() === '' ? null : literalNumber(t.trim());
  if (n !== null) c.num = n;
  else if (t.toUpperCase() === 'TRUE' || t.toUpperCase() === 'FALSE') c.bool = t.toUpperCase() === 'TRUE';
  return c;
}

// budget is the sheet's: what is left, and how to spend a wildcard
// match's steps from it.
function criterionHolds(c: Criterion, v: SheetValue, budget: { left: number; spend: (n: number) => void }): boolean {
  if (v.kind === 'error') return false;
  if (c.num !== undefined) {
    if (v.kind !== 'number') return c.op === '<>';
    return holds(c.op, compareValues(v, num(c.num)));
  }
  if (c.bool !== undefined) {
    if (v.kind !== 'bool') return c.op === '<>';
    return holds(c.op, compareValues(v, bool(c.bool)));
  }
  if (c.text === '') {
    const empty = v.kind === 'empty' || (v.kind === 'text' && v.text === '');
    if (c.op === '=') return empty;
    if (c.op === '<>') return !empty;
    return false;
  }
  if (c.op === '=' || c.op === '<>') {
    let matched = false;
    if (v.kind === 'text') {
      const m = wildMatch(c.pattern, Array.from(v.text.toLowerCase()), budget.left);
      matched = m.matched;
      budget.spend(m.steps);
    }
    return matched === (c.op === '=');
  }
  if (v.kind !== 'text') return false;
  return holds(c.op, compareValues(v, text(c.text)));
}

// wildMatch: * any run, ? any one character, ~ makes the next one plain.
// It also says how many steps it took, and gives up (no match) after
// limit of them.
//
// It walks the text once. Only the last * met can still take up more, so
// when the pattern stops fitting the walk goes back to just after that *
// and one character on; an earlier * never needs revisiting, because its
// shortest fit leaves the most text for the rest. Trying every split at
// every *, as this once did, takes time that doubles with each *.
export function wildMatch(p: string[], t: string[], limit: number): { matched: boolean; steps: number } {
  let i = 0, j = 0, star = -1, mark = 0, steps = 0;
  while (j < t.length) {
    if (++steps > limit) return { matched: false, steps };
    if (i < p.length) {
      if (p[i] === '*') {
        star = i;
        mark = j;
        i++;
        continue;
      }
      if (p[i] === '?') {
        i++;
        j++;
        continue;
      }
      const k = p[i] === '~' && i + 1 < p.length ? i + 1 : i;
      if (t[j] === p[k]) {
        i = k + 1;
        j++;
        continue;
      }
    }
    if (star < 0) return { matched: false, steps };
    mark++;
    i = star + 1;
    j = mark;
  }
  while (i < p.length && p[i] === '*') i++;
  return { matched: i === p.length, steps };
}

// ----------------------------------------------------------------- copying

// shiftFormula is a formula copied rows down and cols across: its relative
// references move with it, a $ keeps the column or row that follows it,
// and text in quotes is left alone. A reference moved off the grid's top
// or left edge becomes #REF!, as in Excel.
export function shiftFormula(src: string, rows: number, cols: number): string {
  if (!src.trim().startsWith('=')) return src;
  const toks = tokenize(src.trim().slice(1));
  if (!toks) return src;
  const body = Array.from(src.trim().slice(1));
  let out = '';
  let last = 0;
  for (const t of toks) {
    if (t.kind !== 'name') continue;
    const m = REF.exec(t.text);
    if (!m) continue;
    // A name followed by ( is a function, whatever it looks like.
    const after = toks[toks.indexOf(t) + 1];
    if (after && after.kind === 'op' && after.text === '(') continue;
    const at = parseCellName(`${m[2] ?? ''}${m[4] ?? ''}`);
    if (!at) continue;
    const col = m[1] ? at.col : at.col + cols;
    const row = m[3] ? at.row : at.row + rows;
    const moved = col < 0 || row < 0 ? ErrRef : `${m[1] ?? ''}${columnName(col)}${m[3] ?? ''}${row + 1}`;
    out += body.slice(last, t.at).join('') + moved;
    last = t.end;
  }
  return '=' + out + body.slice(last).join('');
}

// ----------------------------------------------------------------- marking twin

export interface Target { cell: string; formula?: boolean }

// rightValue: does a cell's value match the one expected (for the review,
// where the expected values are known)? The server's rule, as Go has it.
export function rightValue(v: SheetValue, want: unknown, tolerance = 0): boolean {
  if (typeof want === 'number') {
    return v.kind === 'number' && Math.abs(v.num - want) <= tolerance + 1e-9 * Math.max(1, Math.abs(want));
  }
  if (typeof want === 'string') return v.kind === 'text' && v.text.trim().toLowerCase() === want.trim().toLowerCase();
  if (typeof want === 'boolean') return v.kind === 'bool' && v.bool === want;
  return false;
}
