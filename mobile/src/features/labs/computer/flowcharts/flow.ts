// Copied from web/src/complabs/flowcharts/flow.ts; keep the two in step.
// A flowchart as the papers draw it, and a machine that runs it. No React.
//
// The chart is a graph: symbols (each a kind of box with a statement
// written in it) and flow lines between them. The statements are a small
// language with the textbooks' own words (INPUT A, B · SUM = A + B ·
// PRINT SUM · A > B?), read here so that what cannot be read is refused
// with the reason, and a statement in the wrong kind of box (an input in a
// rectangle) is refused as the examiner would mark it wrong.
//
// `compile` checks the whole chart (one Start, every path reaching Stop, a
// decision with exactly a Yes and a No, nothing left unjoined) and gives a
// program; `begin`, `step` and `feed` run it one symbol at a time, keeping
// a trace table of every variable after each step; `runWith` runs it to
// the end on given input, which is how a learner's chart is marked: by
// what it does, so any correct chart passes.

// ---------------------------------------------------------------- the chart

export type Kind = 'terminal' | 'process' | 'io' | 'decision' | 'connector';
export type Branch = 'Yes' | 'No';

export interface Sym {
  id: string;
  kind: Kind;
  // The centre of the symbol on the canvas, in canvas units.
  x: number;
  y: number;
  text: string;
}

export interface Flow {
  id: string;
  from: string;
  to: string;
  // Only a line out of a decision has one.
  branch?: Branch;
}

export interface Chart {
  symbols: readonly Sym[];
  lines: readonly Flow[];
  // The next number for a new symbol's or line's id, so ids are never reused.
  seq: number;
}

export const kindName: Record<Kind, string> = {
  terminal: 'Terminator',
  process: 'Process',
  io: 'Input/output',
  decision: 'Decision',
  connector: 'Connector',
};

// The canvas is a fixed width in its own units and scales to the screen,
// so a chart drawn on a phone is the same chart on a desktop. Two columns
// fit side by side: the main line of the chart, and a decision's other
// branch to its right; a loop's line runs back up the left margin.
// "a process symbol", "an input/output symbol".
export const aKind = (k: Kind) => `${k === 'io' ? 'an' : 'a'} ${kindName[k].toLowerCase()} symbol`;

export const canvasWidth = 380;
export const columns = { main: 130, side: 300 } as const;

export const emptyChart: Chart = { symbols: [], lines: [], seq: 1 };

// How big a symbol is drawn: wide enough for a textbook statement, taller
// for each extra line a process box holds.
export function sizeOf(s: Pick<Sym, 'kind' | 'text'>): { w: number; h: number } {
  const lines = Math.max(1, s.text.split('\n').length);
  switch (s.kind) {
    case 'terminal': return { w: 112, h: 40 };
    case 'process': return { w: 128, h: 40 + 16 * (lines - 1) };
    case 'io': return { w: 140, h: 40 + 16 * (lines - 1) };
    case 'decision': return { w: 140, h: 74 };
    case 'connector': return { w: 34, h: 34 };
  }
}

// A symbol stays wholly on the canvas, whatever is dragged.
export function clampTo(s: Pick<Sym, 'kind' | 'text'>, x: number, y: number): { x: number; y: number } {
  const { w, h } = sizeOf(s);
  const snap = (v: number) => Math.round(v / 5) * 5;
  return {
    x: Math.min(canvasWidth - w / 2 - 4, Math.max(w / 2 + 4, snap(x))),
    y: Math.max(h / 2 + 4, snap(y)),
  };
}

// Where a symbol placed without a point (by the keyboard, or a tap on the
// palette with no tap on the canvas) goes: under everything in the main
// column, so nothing is covered.
export function nextFree(chart: Chart): { x: number; y: number } {
  const bottom = chart.symbols.reduce((b, s) => Math.max(b, s.y + sizeOf(s).h / 2), 0);
  return { x: columns.main, y: chart.symbols.length === 0 ? 40 : bottom + 55 };
}

// The canvas grows downward with the chart, with room under it to add
// more; a chart only shown, not edited, needs no room to add to.
export function canvasHeight(chart: Chart, editable = true): number {
  const bottom = chart.symbols.reduce((b, s) => Math.max(b, s.y + sizeOf(s).h / 2), 0);
  return editable ? Math.max(460, bottom + 120) : bottom + 24;
}

export function symbolOf(chart: Chart, id: string): Sym | undefined {
  return chart.symbols.find((s) => s.id === id);
}

export function addSymbol(chart: Chart, kind: Kind, x: number, y: number, text = ''): { chart: Chart; id: string } {
  const id = `n${chart.seq}`;
  const at = clampTo({ kind, text }, x, y);
  return { chart: { ...chart, symbols: [...chart.symbols, { id, kind, ...at, text }], seq: chart.seq + 1 }, id };
}

export function moveSymbol(chart: Chart, id: string, x: number, y: number): Chart {
  return { ...chart, symbols: chart.symbols.map((s) => (s.id === id ? { ...s, ...clampTo(s, x, y) } : s)) };
}

export function setText(chart: Chart, id: string, text: string): Chart {
  return { ...chart, symbols: chart.symbols.map((s) => (s.id === id ? { ...s, text } : s)) };
}

export function removeSymbol(chart: Chart, id: string): Chart {
  return { ...chart, symbols: chart.symbols.filter((s) => s.id !== id), lines: chart.lines.filter((l) => l.from !== id && l.to !== id) };
}

export function removeLine(chart: Chart, id: string): Chart {
  return { ...chart, lines: chart.lines.filter((l) => l.id !== id) };
}

export const linesFrom = (chart: Chart, id: string) => chart.lines.filter((l) => l.from === id);
export const linesInto = (chart: Chart, id: string) => chart.lines.filter((l) => l.to === id);

// What a terminal's text makes it: the papers write Start/Stop, some
// books Begin/End.
function terminalRole(text: string): 'start' | 'stop' | null {
  const t = text.trim().toUpperCase();
  if (t === 'START' || t === 'BEGIN') return 'start';
  if (t === 'STOP' || t === 'END') return 'stop';
  return null;
}

// A flow line from one symbol to another, or the reason it cannot be
// drawn. The rules refused here are the ones a learner meets while
// drawing; the rest (a line still missing) are for `compile`.
export function join(chart: Chart, from: string, to: string, branch?: Branch): Chart | string {
  const a = symbolOf(chart, from);
  const b = symbolOf(chart, to);
  if (!a || !b) return 'Choose the two symbols the line joins.';
  if (from === to) return 'A line cannot leave a symbol and come straight back into it.';
  if (a.kind === 'terminal' && terminalRole(a.text) === 'stop') return 'Stop is the end of the flowchart: no line leaves it.';
  if (b.kind === 'terminal' && terminalRole(b.text) === 'start') return 'Start is where the flowchart begins: no line goes into it.';
  const out = linesFrom(chart, from);
  if (a.kind === 'decision') {
    if (!branch) return 'A line out of a decision is either its Yes or its No.';
    if (out.some((l) => l.branch === branch)) return `This decision already has its ${branch} line. Remove it first to send ${branch} somewhere else.`;
  } else if (out.length > 0) {
    return `Only one line leaves ${aKind(a.kind)}: the flow goes on to one next step. Only a decision has two ways out. Remove its line first to send it somewhere else.`;
  }
  const line: Flow = a.kind === 'decision' ? { id: `l${chart.seq}`, from, to, branch } : { id: `l${chart.seq}`, from, to };
  return { ...chart, lines: [...chart.lines, line], seq: chart.seq + 1 };
}

// ------------------------------------------------------------ the language

export type Value = number | string;

export type Expr =
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 'var'; name: string }
  | { k: 'neg'; e: Expr }
  | { k: 'not'; e: Expr }
  | { k: 'bin'; op: string; l: Expr; r: Expr };

export type Stmt =
  | { k: 'start' }
  | { k: 'stop' }
  | { k: 'input'; names: string[] }
  | { k: 'output'; items: Expr[] }
  | { k: 'assign'; pairs: { name: string; e: Expr }[] }
  | { k: 'cond'; e: Expr }
  | { k: 'label'; name: string };

type Tok = { t: 'num'; v: number } | { t: 'str'; v: string } | { t: 'name'; v: string } | { t: 'op'; v: string } | { t: 'nl' };

const inputWords = new Set(['INPUT', 'READ', 'ENTER', 'ACCEPT']);
const outputWords = new Set(['PRINT', 'OUTPUT', 'DISPLAY', 'WRITE']);
// Words of the language that cannot be a variable's name.
const reserved = new Set([...inputWords, ...outputWords, 'LET', 'IF', 'IS', 'AND', 'OR', 'NOT', 'MOD', 'DIV', 'START', 'STOP', 'BEGIN', 'END', 'THEN', 'ELSE']);
const relops = new Set(['=', '<>', '<', '>', '<=', '>=']);

class Unreadable extends Error {}
const refuse = (says: string): never => { throw new Unreadable(says); };

// The statement as tokens. Curly quotes from a phone's keyboard and the
// signs the books print (×, ÷, ≤, ≥, ≠, ←) are taken as their plain forms.
function tokens(text: string): Tok[] {
  const s = text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i] as string;
    if (c === '\n') { out.push({ t: 'nl' }); i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+(\.\d*)?|\.\d+)/.exec(s.slice(i));
      if (!m) refuse(`"${c}" on its own is not a number.`);
      out.push({ t: 'num', v: Number(m![0]) });
      i += m![0].length;
      continue;
    }
    if (/[A-Za-z]/.test(c)) {
      const m = /^[A-Za-z][A-Za-z0-9_]*/.exec(s.slice(i))!;
      out.push({ t: 'name', v: m[0].toUpperCase() });
      i += m[0].length;
      continue;
    }
    if (c === '"' || c === "'") {
      const end = s.indexOf(c, i + 1);
      if (end < 0) refuse('A piece of text in quotes has no closing quote.');
      out.push({ t: 'str', v: s.slice(i + 1, end) });
      i = end + 1;
      continue;
    }
    const two = s.slice(i, i + 2);
    if (two === '<>' || two === '<=' || two === '>=' || two === '!=' || two === '<-' || two === '==') {
      out.push({ t: 'op', v: two === '!=' ? '<>' : two === '<-' ? '←' : two === '==' ? '=' : two });
      i += 2;
      continue;
    }
    const sign: Record<string, string> = { '×': '*', '÷': '/', '≤': '<=', '≥': '>=', '≠': '<>', '−': '-' };
    const one = sign[c] ?? c;
    if (one.length > 1 || '+-*/^()=<>,;?←:'.includes(one)) { out.push({ t: 'op', v: one }); i++; continue; }
    refuse(`The sign "${c}" is not used in a flowchart statement here.`);
  }
  return out;
}

// A recursive-descent reader over the tokens. Precedence, lowest first:
// OR, AND, NOT, a comparison, + and −, ×, ÷ and MOD, ^, a minus sign.
class Reader {
  private i = 0;
  constructor(private readonly toks: Tok[]) {}
  peek(): Tok | undefined { return this.toks[this.i]; }
  at(t: Tok['t'], v?: string): boolean {
    const k = this.toks[this.i];
    return k !== undefined && k.t === t && (v === undefined || ('v' in k && k.v === v));
  }
  take(): Tok | undefined { return this.toks[this.i++]; }
  done(): boolean { return this.i >= this.toks.length; }
  skipLines(): void { while (this.at('nl')) this.i++; }

  name(what: string): string {
    const t = this.take();
    if (!t || t.t !== 'name') return refuse(`Expected ${what} here.`);
    if (reserved.has(t.v)) refuse(`${t.v} is a word of the language, so it cannot be a variable's name.`);
    return t.v;
  }

  cond(): Expr {
    let e = this.and();
    while (this.at('name', 'OR')) { this.take(); e = { k: 'bin', op: 'OR', l: e, r: this.and() }; }
    return e;
  }
  private and(): Expr {
    let e = this.not();
    while (this.at('name', 'AND')) { this.take(); e = { k: 'bin', op: 'AND', l: e, r: this.not() }; }
    return e;
  }
  private not(): Expr {
    if (this.at('name', 'NOT')) { this.take(); return { k: 'not', e: this.not() }; }
    return this.compare();
  }
  private compare(): Expr {
    const l = this.sum();
    const t = this.peek();
    if (t && t.t === 'op' && relops.has(t.v)) {
      this.take();
      return { k: 'bin', op: t.v, l, r: this.sum() };
    }
    return l;
  }
  sum(): Expr {
    let e = this.product();
    for (;;) {
      const t = this.peek();
      if (t && t.t === 'op' && (t.v === '+' || t.v === '-')) { this.take(); e = { k: 'bin', op: t.v, l: e, r: this.product() }; } else return e;
    }
  }
  private product(): Expr {
    let e = this.power();
    for (;;) {
      const t = this.peek();
      if (t && ((t.t === 'op' && (t.v === '*' || t.v === '/')) || (t.t === 'name' && (t.v === 'MOD' || t.v === 'DIV')))) {
        this.take();
        e = { k: 'bin', op: t.v, l: e, r: this.power() };
      } else return e;
    }
  }
  private power(): Expr {
    const base = this.unary();
    if (this.at('op', '^')) { this.take(); return { k: 'bin', op: '^', l: base, r: this.power() }; }
    return base;
  }
  private unary(): Expr {
    if (this.at('op', '-')) { this.take(); return { k: 'neg', e: this.unary() }; }
    if (this.at('op', '+')) { this.take(); return this.unary(); }
    return this.primary();
  }
  private primary(): Expr {
    const t = this.take();
    if (!t || t.t === 'nl') return refuse('Something is missing at the end: a number or a variable is wanted.');
    if (t.t === 'num') return { k: 'num', v: t.v };
    if (t.t === 'str') return { k: 'str', v: t.v };
    if (t.t === 'name') {
      if (reserved.has(t.v)) refuse(`${t.v} cannot stand here: a number or a variable is wanted.`);
      return { k: 'var', name: t.v };
    }
    if (t.v === '(') {
      const e = this.cond();
      if (!this.at('op', ')')) refuse('A bracket is opened and not closed.');
      this.take();
      return e;
    }
    return refuse(`"${t.v}" cannot stand here: a number or a variable is wanted.`);
  }
}

// Whether an expression is a question (has a comparison, AND, OR or NOT
// at its top) rather than a value.
const isQuestion = (e: Expr): boolean => e.k === 'not' || (e.k === 'bin' && (relops.has(e.op) || e.op === 'AND' || e.op === 'OR'));
// Whether a question appears anywhere inside a value (PRINT A > B).
const hasQuestion = (e: Expr): boolean =>
  isQuestion(e) || (e.k === 'neg' && hasQuestion(e.e)) || (e.k === 'bin' && (hasQuestion(e.l) || hasQuestion(e.r)));

function value(r: Reader): Expr {
  const e = r.cond();
  if (hasQuestion(e)) refuse('A comparison gives Yes or No, not a value: it belongs in a decision.');
  return e;
}

function endOfStatement(r: Reader): void {
  r.skipLines();
  if (!r.done()) {
    const t = r.peek()!;
    refuse(`The lab cannot read what comes after the statement${'v' in t ? `, from "${String(t.v)}"` : ''}.`);
  }
}

// What a statement is, whichever box it is in: the first test of whether
// it is in the right one. A decision's text is read as a question even
// with no question mark (A = B in a diamond is a comparison; in a
// rectangle it is an assignment).
type Sort = 'terminal' | 'input' | 'output' | 'assign' | 'cond' | 'label';

function sortOf(toks: Tok[], inDiamond: boolean): Sort | null {
  const first = toks[0];
  if (!first) return null;
  if (first.t === 'name') {
    if (toks.length === 1 && terminalRole(first.v)) return 'terminal';
    if (inputWords.has(first.v)) return 'input';
    if (outputWords.has(first.v)) return 'output';
    if (first.v === 'IS') return 'cond';
  }
  if (toks.some((t) => t.t === 'op' && t.v === '?')) return 'cond';
  if (inDiamond) return 'cond';
  const second = toks[1];
  const assignAt = first.t === 'name' && first.v === 'LET' ? toks[2] : second;
  if ((first.t === 'name') && assignAt && assignAt.t === 'op' && (assignAt.v === '=' || assignAt.v === '←')) return 'assign';
  if (toks.some((t) => t.t === 'op' && (t.v === '<' || t.v === '>' || t.v === '<>' || t.v === '<=' || t.v === '>='))) return 'cond';
  if (toks.length === 1 && (first.t === 'name' || first.t === 'num') && String(first.v).length <= 2) return 'label';
  return null;
}

const boxFor: Record<Sort, { kind: Kind; says: string }> = {
  terminal: { kind: 'terminal', says: 'a terminator (the rounded box)' },
  input: { kind: 'io', says: 'an input/output symbol (the parallelogram)' },
  output: { kind: 'io', says: 'an input/output symbol (the parallelogram)' },
  assign: { kind: 'process', says: 'a process symbol (the rectangle)' },
  cond: { kind: 'decision', says: 'a decision symbol (the diamond)' },
  label: { kind: 'connector', says: 'a connector (the small circle)' },
};
const what: Record<Sort, string> = {
  terminal: 'is where a flowchart starts or stops',
  input: 'is input: it takes data in',
  output: 'is output: it gives a result out',
  assign: 'is a calculation or an assignment',
  cond: 'is a question with a Yes or No answer',
  label: 'is a connector’s label',
};

// The example of what each kind of box holds, for a refusal.
const example: Record<Kind, string> = {
  terminal: 'START or STOP',
  process: 'SUM = A + B (several, one to a line)',
  io: 'INPUT A, B or PRINT SUM',
  decision: 'A > B?',
  connector: 'a letter or a number, such as A or 1',
};

export type Reading = { ok: true; stmt: Stmt } | { ok: false; says: string };

// Read the statement in a symbol: what it does, or why it cannot be read
// or does not belong in that kind of box.
export function readSymbol(s: Pick<Sym, 'kind' | 'text'>): Reading {
  try {
    if (s.text.trim() === '') return { ok: false, says: `Nothing is written in it. ${cap(aKind(s.kind))} holds, for example, ${example[s.kind]}.` };
    const toks = tokens(s.text);
    const sort = sortOf(toks.filter((t) => t.t !== 'nl'), s.kind === 'decision');
    if (sort === null) {
      return { ok: false, says: `The lab cannot read "${s.text.trim()}". ${cap(aKind(s.kind))} holds, for example, ${example[s.kind]}.` };
    }
    const box = boxFor[sort];
    if (box.kind !== s.kind) {
      const text = s.text.trim().replace(/\s*\n\s*/g, '; ');
      return { ok: false, says: `${text} ${what[sort]}, so it goes in ${box.says}, not in ${boxFor[sortOfKind(s.kind)].says}.` };
    }
    return { ok: true, stmt: parse(sort, toks) };
  } catch (e) {
    if (e instanceof Unreadable) return { ok: false, says: e.message };
    throw e;
  }
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function sortOfKind(k: Kind): Sort {
  return k === 'terminal' ? 'terminal' : k === 'io' ? 'input' : k === 'process' ? 'assign' : k === 'decision' ? 'cond' : 'label';
}

function parse(sort: Sort, toks: Tok[]): Stmt {
  const r = new Reader(toks);
  r.skipLines();
  switch (sort) {
    case 'terminal':
      return terminalRole(String((r.take() as { v: string }).v)) === 'start' ? { k: 'start' } : { k: 'stop' };
    case 'label': {
      const t = r.take() as { v: string | number };
      return { k: 'label', name: String(t.v).toUpperCase() };
    }
    case 'input': {
      r.take();
      const names = [r.name('the name of a variable to read into, as in INPUT A, B')];
      while (r.at('op', ',') || r.at('op', ';')) { r.take(); names.push(r.name('the name of a variable after the comma')); }
      if (new Set(names).size < names.length) refuse('The same variable is read twice in one input.');
      endOfStatement(r);
      return { k: 'input', names };
    }
    case 'output': {
      r.take();
      if (r.done() || r.at('nl')) refuse('Say what is printed, as in PRINT SUM or PRINT "Pass".');
      const items = [value(r)];
      while (r.at('op', ',') || r.at('op', ';')) { r.take(); items.push(value(r)); }
      endOfStatement(r);
      return { k: 'output', items };
    }
    case 'assign': {
      // One or more assignments: one to a line, or separated by commas
      // (SUM = 0, COUNT = 0), as the books set up a loop's variables.
      const pairs: { name: string; e: Expr }[] = [];
      for (;;) {
        r.skipLines();
        if (r.done()) break;
        if (r.at('name', 'LET')) r.take();
        const name = r.name('the name of the variable that is given a value, as in SUM = A + B');
        if (!(r.at('op', '=') || r.at('op', '←'))) refuse(`After ${name} an equals sign (or ←) is wanted, then what ${name} becomes.`);
        r.take();
        pairs.push({ name, e: value(r) });
        if (r.at('op', ',') || r.at('op', ';')) { r.take(); continue; }
        if (r.at('nl')) continue;
        if (!r.done()) refuse('One assignment goes on each line (or put a comma between them).');
      }
      return { k: 'assign', pairs };
    }
    case 'cond': {
      if (r.at('name', 'IS')) r.take();
      const e = r.cond();
      if (r.at('op', '?')) r.take();
      endOfStatement(r);
      if (!isQuestion(e)) refuse('A decision asks a question with a Yes or No answer, such as A > B? or COUNT <= 10?');
      return { k: 'cond', e };
    }
  }
}

// ---------------------------------------------------------------- checking

export interface Problem {
  // The symbol it is about, when it is about one.
  id?: string;
  says: string;
}

// How a symbol is named in a problem: by what is written in it.
export function nameOf(s: Sym): string {
  const t = s.text.trim().replace(/\s*\n\s*/g, '; ');
  return t ? `"${t}"` : `the empty ${kindName[s.kind].toLowerCase()} symbol`;
}

export interface Program {
  chart: Chart;
  stmts: ReadonlyMap<string, Stmt>;
  start: string;
}

// Where the flow goes after a symbol (and after a decision's answer). A
// connector with no line out is continued at the connector with the same
// label that has one.
function nextOf(chart: Chart, stmts: ReadonlyMap<string, Stmt>, id: string, branch?: Branch): string | null {
  const out = linesFrom(chart, id).find((l) => (branch ? l.branch === branch : true));
  if (out) return out.to;
  const st = stmts.get(id);
  if (st?.k === 'label') {
    const exit = chart.symbols.find((s) => s.id !== id && s.kind === 'connector' && linesFrom(chart, s.id).length > 0 && (stmts.get(s.id) as { name?: string } | undefined)?.name === st.name);
    return exit ? exit.id : null;
  }
  return null;
}

function successors(chart: Chart, stmts: ReadonlyMap<string, Stmt>, id: string): string[] {
  const st = stmts.get(id);
  if (st?.k === 'cond') return (['Yes', 'No'] as const).map((b) => nextOf(chart, stmts, id, b)).filter((x): x is string => x !== null);
  const n = nextOf(chart, stmts, id);
  return n ? [n] : [];
}

export type Compiled = { ok: true; program: Program } | { ok: false; problems: Problem[] };

// Check the whole chart. A chart that passes can be run; one that does
// not is refused with every problem, each in the learner's words.
export function compile(chart: Chart): Compiled {
  const problems: Problem[] = [];
  if (chart.symbols.length === 0) return { ok: false, problems: [{ says: 'The flowchart is empty: begin with a Start.' }] };
  const stmts = new Map<string, Stmt>();
  for (const s of chart.symbols) {
    const r = readSymbol(s);
    if (r.ok) stmts.set(s.id, r.stmt); else problems.push({ id: s.id, says: `${nameOf(s)}: ${r.says}` });
  }
  const starts = chart.symbols.filter((s) => stmts.get(s.id)?.k === 'start');
  const stops = chart.symbols.filter((s) => stmts.get(s.id)?.k === 'stop');
  if (starts.length === 0) problems.push({ says: 'There is no Start: a flowchart begins at a terminator with START in it.' });
  if (starts.length > 1) problems.push({ says: 'There is more than one Start: a flowchart begins in one place only.' });
  if (stops.length === 0) problems.push({ says: 'There is no Stop: a flowchart ends at a terminator with STOP in it.' });

  for (const s of chart.symbols) {
    const st = stmts.get(s.id);
    if (!st) continue;
    const out = linesFrom(chart, s.id);
    const into = linesInto(chart, s.id);
    if (st.k === 'start' && into.length > 0) problems.push({ id: s.id, says: 'A line goes into Start: Start is where the flowchart begins.' });
    if (st.k === 'stop' && out.length > 0) problems.push({ id: s.id, says: 'A line leaves Stop: Stop is the end of the flowchart.' });
    if (st.k === 'cond') {
      for (const b of ['Yes', 'No'] as const) {
        if (!out.some((l) => l.branch === b)) problems.push({ id: s.id, says: `The decision ${nameOf(s)} has no ${b} line: a decision has exactly two ways out, Yes and No.` });
      }
    } else if (st.k !== 'stop' && st.k !== 'label' && out.length === 0) {
      problems.push({ id: s.id, says: `Nothing follows ${nameOf(s)}: draw a line from it to the next step.` });
    }
  }

  // Connectors: each label is continued from exactly one connector.
  const labels = new Map<string, Sym[]>();
  for (const s of chart.symbols) {
    const st = stmts.get(s.id);
    if (st?.k === 'label') labels.set(st.name, [...(labels.get(st.name) ?? []), s]);
  }
  for (const [name, list] of labels) {
    const exits = list.filter((s) => linesFrom(chart, s.id).length > 0);
    if (exits.length > 1) problems.push({ id: exits[1]!.id, says: `More than one connector ${name} has a line out of it: the flow carries on from one place only.` });
    if (exits.length === 0) problems.push({ id: list[0]!.id, says: `Connector ${name} is never carried on: put a second connector ${name} where the flow continues, with a line out of it.` });
    if (list.length === 1 && exits.length === 1) problems.push({ id: list[0]!.id, says: `Connector ${name} stands alone: a connector joins the flow to another connector with the same label.` });
  }

  if (problems.length === 0) {
    const start = starts[0]!.id;
    // Every symbol is reached from Start ...
    const reached = new Set<string>([start]);
    const queue = [start];
    while (queue.length) for (const n of successors(chart, stmts, queue.shift()!)) if (!reached.has(n)) { reached.add(n); queue.push(n); }
    for (const s of chart.symbols) {
      const st = stmts.get(s.id);
      // An exit connector is reached through its label, not a line.
      if (!reached.has(s.id) && st?.k !== 'label') problems.push({ id: s.id, says: `${nameOf(s)} can never be reached from Start: no line leads to it.` });
    }
    // ... and from every one reached, a path goes on to Stop.
    const ends = new Set(stops.map((s) => s.id));
    let grew = true;
    while (grew) {
      grew = false;
      for (const id of reached) if (!ends.has(id) && successors(chart, stmts, id).some((n) => ends.has(n))) { ends.add(id); grew = true; }
    }
    // Named at the first symbol of the endless loop itself (one that leads
    // back round to itself), not at Start, which merely leads into it.
    const stuck = chart.symbols.filter((s) => reached.has(s.id) && !ends.has(s.id) && stmts.get(s.id)?.k !== 'label');
    const inLoop = (id: string) => {
      const seen = new Set<string>();
      const todo = successors(chart, stmts, id);
      while (todo.length) {
        const n = todo.pop()!;
        if (n === id) return true;
        if (!seen.has(n)) { seen.add(n); todo.push(...successors(chart, stmts, n)); }
      }
      return false;
    };
    const named = stuck.find((s) => inLoop(s.id)) ?? stuck[0];
    if (named) problems.push({ id: named.id, says: `From ${nameOf(named)} the flowchart can never reach Stop: it goes round a loop with no way out.` });
    if (problems.length === 0) return { ok: true, program: { chart, stmts, start } };
  }
  return { ok: false, problems };
}

// A chart's loops: whether any line leads back to a symbol already passed.
export function hasLoop(program: Program): boolean {
  const { chart, stmts } = program;
  const state = new Map<string, 1 | 2>();
  const visit = (id: string): boolean => {
    state.set(id, 1);
    for (const n of successors(chart, stmts, id)) {
      const s = state.get(n);
      if (s === 1) return true;
      if (s === undefined && visit(n)) return true;
    }
    state.set(id, 2);
    return false;
  };
  return visit(program.start);
}

export const countOf = (program: Program, k: Stmt['k']) => [...program.stmts.values()].filter((s) => s.k === k).length;

// ----------------------------------------------------------------- running

// Numbers are shown as the papers write them: whole numbers whole, others
// to at most four decimal places.
export function show(v: Value): string {
  if (typeof v === 'string') return v;
  if (Number.isInteger(v)) return String(v);
  return String(Number(v.toFixed(4)));
}

class Halt extends Error {}

function evaluate(e: Expr, vars: Readonly<Record<string, Value>>): Value | boolean {
  switch (e.k) {
    case 'num': return e.v;
    case 'str': return e.v;
    case 'var': {
      const v = vars[e.name];
      if (v === undefined) throw new Halt(`${e.name} is used before it has a value. Give it one first: read it with INPUT, or set it, as in ${e.name} = 0.`);
      return v;
    }
    case 'neg': return -num(evaluate(e.e, vars), '-');
    case 'not': return !bool(evaluate(e.e, vars));
    case 'bin': {
      if (e.op === 'AND') return bool(evaluate(e.l, vars)) && bool(evaluate(e.r, vars));
      if (e.op === 'OR') return bool(evaluate(e.l, vars)) || bool(evaluate(e.r, vars));
      const l = evaluate(e.l, vars);
      const r = evaluate(e.r, vars);
      if (relops.has(e.op)) {
        if (typeof l !== typeof r || typeof l === 'boolean') throw new Halt(`${show(l as Value)} and ${show(r as Value)} cannot be compared: one is a number and the other is words.`);
        switch (e.op) {
          case '=': return typeof l === 'string' ? l.toUpperCase() === (r as string).toUpperCase() : Math.abs(l - (r as number)) < 1e-9;
          case '<>': return typeof l === 'string' ? l.toUpperCase() !== (r as string).toUpperCase() : Math.abs(l - (r as number)) >= 1e-9;
          case '<': return l < (r as typeof l);
          case '>': return l > (r as typeof l);
          case '<=': return l <= (r as typeof l);
          default: return l >= (r as typeof l);
        }
      }
      if (e.op === '+' && (typeof l === 'string' || typeof r === 'string')) {
        if (typeof l === 'string' && typeof r === 'string') return l + r;
        throw new Halt(`A number and words cannot be added: ${show(l as Value)} + ${show(r as Value)}.`);
      }
      const a = num(l, e.op);
      const b = num(r, e.op);
      switch (e.op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/':
          if (b === 0) throw new Halt('Division by zero: a number cannot be divided by 0.');
          return a / b;
        case 'MOD': case 'DIV':
          if (b === 0) throw new Halt(`Division by zero: ${e.op} by 0 has no answer.`);
          return e.op === 'MOD' ? a - b * Math.floor(a / b) : Math.floor(a / b);
        default: return a ** b;
      }
    }
  }
}

function num(v: Value | boolean, op: string): number {
  if (typeof v !== 'number') throw new Halt(`"${String(v)}" is words, not a number, so ${op} cannot be done with it.`);
  return v;
}
function bool(v: Value | boolean): boolean {
  if (typeof v !== 'boolean') throw new Halt('AND, OR and NOT join comparisons, such as A > 0 AND B > 0.');
  return v;
}

// One step of a run, as a row of a trace table.
export interface TraceRow {
  id: string;
  // The statement, as written in the symbol.
  text: string;
  kind: 'input' | 'assign' | 'output' | 'decision';
  // Every variable after the step.
  vars: Readonly<Record<string, Value>>;
  // The variables the step gave a value to, in order.
  changed: readonly string[];
  // What an output step printed.
  printed?: string;
  answer?: Branch;
}

// A printed item, and whether it was written in quotes in the PRINT (a
// label, such as "Sum is") or worked out (a variable's value).
export interface Item { v: Value; literal: boolean }

export type RunState = 'running' | 'input' | 'done' | 'error' | 'limit';

export interface Machine {
  // The symbol to be done next (lit on the chart), or null when it has ended.
  at: string | null;
  vars: Readonly<Record<string, Value>>;
  // Variables in the order they were first given a value: the trace table's columns.
  order: readonly string[];
  lines: readonly string[];
  items: readonly Item[][];
  trace: readonly TraceRow[];
  steps: number;
  state: RunState;
  // While waiting at an input: the variables still to be read, and what has been read.
  waiting: readonly string[];
  read: Readonly<Record<string, Value>>;
  says?: string;
}

// A run stops after this many steps: a loop that never ends would
// otherwise never give the screen back.
export const stepLimit = 2000;

export function begin(program: Program): Machine {
  return { at: program.start, vars: {}, order: [], lines: [], items: [], trace: [], steps: 0, state: 'running', waiting: [], read: {} };
}

// Do the symbol the machine is at. At an input it waits for `feed`.
export function step(program: Program, m: Machine): Machine {
  if (m.state !== 'running' || m.at === null) return m;
  if (m.steps >= stepLimit) {
    return { ...m, state: 'limit', says: `Stopped after ${stepLimit.toLocaleString('en-GB')} steps: the loop never ends. The decision that should end it never gets the answer that leads out, so check that its variable changes each time round, towards the value that stops the loop.` };
  }
  const id = m.at;
  const st = program.stmts.get(id)!;
  const text = symbolOf(program.chart, id)!.text.trim();
  const steps = m.steps + 1;
  const go = (to: string | null, extra: Partial<Machine>): Machine => {
    if (to === null) return { ...m, ...extra, steps, at: null, state: 'error', says: 'The flow has nowhere to go.' };
    const end = program.stmts.get(to)?.k === 'stop';
    return { ...m, ...extra, steps, at: end ? null : to, state: end ? 'done' : 'running' };
  };
  const nextAfter = (branch?: Branch) => nextOf(program.chart, program.stmts, id, branch);
  try {
    switch (st.k) {
      case 'start': case 'label': return go(nextAfter(), {});
      case 'stop': return { ...m, at: null, state: 'done' };
      case 'input': return { ...m, steps, state: 'input', waiting: st.names, read: {} };
      case 'assign': {
        const vars = { ...m.vars };
        const changed: string[] = [];
        for (const p of st.pairs) {
          const v = evaluate(p.e, vars);
          vars[p.name] = v as Value;
          changed.push(p.name);
        }
        const order = [...m.order, ...changed.filter((n, i) => !m.order.includes(n) && changed.indexOf(n) === i)];
        return go(nextAfter(), { vars, order, trace: [...m.trace, { id, text, kind: 'assign', vars, changed }] });
      }
      case 'output': {
        const items = st.items.map((e) => ({ v: evaluate(e, m.vars) as Value, literal: e.k === 'str' }));
        const printed = items.map((i) => (typeof i.v === 'string' ? i.v.trim() : show(i.v))).filter((x) => x !== '').join(' ');
        return go(nextAfter(), { lines: [...m.lines, printed], items: [...m.items, items], trace: [...m.trace, { id, text, kind: 'output', vars: m.vars, changed: [], printed }] });
      }
      case 'cond': {
        const answer: Branch = bool(evaluate(st.e, m.vars)) ? 'Yes' : 'No';
        return go(nextAfter(answer), { trace: [...m.trace, { id, text, kind: 'decision', vars: m.vars, changed: [], answer }] });
      }
    }
  } catch (e) {
    if (e instanceof Halt) return { ...m, steps, state: 'error', says: `At ${nameOf(symbolOf(program.chart, id)!)}: ${e.message}` };
    throw e;
  }
}

// A value typed in for an input: a number when it reads as one, else words.
export function typed(raw: string): Value | null {
  const t = raw.trim().replace(/^["“'](.*)["”']$/, '$1');
  if (t === '') return null;
  return /^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(t) ? Number(t) : t;
}

// Give the input the machine is waiting for its next value.
export function feed(program: Program, m: Machine, v: Value): Machine {
  if (m.state !== 'input' || m.at === null) return m;
  const [name, ...rest] = m.waiting;
  const read = { ...m.read, [name!]: v };
  if (rest.length > 0) return { ...m, waiting: rest, read };
  const id = m.at;
  const vars = { ...m.vars, ...read };
  const changed = Object.keys(read);
  const order = [...m.order, ...changed.filter((n) => !m.order.includes(n))];
  const to = nextOf(program.chart, program.stmts, id);
  const end = to !== null && program.stmts.get(to)?.k === 'stop';
  return {
    ...m, vars, order, waiting: [], read: {}, at: end ? null : to, state: to === null ? 'error' : end ? 'done' : 'running',
    trace: [...m.trace, { id, text: symbolOf(program.chart, id)!.text.trim(), kind: 'input', vars, changed }],
  };
}

// Run to the end on the given input, one value for each variable read.
export function runWith(program: Program, input: readonly Value[]): Machine & { short?: boolean } {
  let m = begin(program);
  let next = 0;
  for (;;) {
    if (m.state === 'running') m = step(program, m);
    else if (m.state === 'input') {
      if (next >= input.length) return { ...m, short: true, says: 'It asked for more input than was given.' };
      m = feed(program, m, input[next++]!);
    } else return m;
  }
}

// ----------------------------------------------------------------- marking

export interface FlowTest {
  // What is typed when the chart reads, in order.
  input: readonly Value[];
  // What it must print: the values worked out, in order (labels in quotes
  // are not counted, unless the answer is itself a word, as a grade is).
  prints: readonly Value[];
}

// The values a run printed that count as its answer: everything worked
// out, and of the words in quotes only those that are answers (the task's
// `words`, such as the grades), so "Sum is" beside the sum does not matter
// but a wrong grade does.
export function answersOf(m: Machine, words: readonly string[] = []): Value[] {
  const upper = new Set(words.map((w) => w.toUpperCase()));
  return m.items.flat().filter((i) => !i.literal || (typeof i.v === 'string' && upper.has(i.v.trim().toUpperCase()))).map((i) => (typeof i.v === 'string' ? i.v.trim() : i.v));
}

export function same(a: Value, b: Value): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-6;
  return String(a).trim().toUpperCase() === String(b).trim().toUpperCase();
}

export type TestResult = { pass: true } | { pass: false; says: string };

export function runTest(program: Program, test: FlowTest, words: readonly string[] = []): TestResult {
  const m = runWith(program, test.input);
  if (m.short) return { pass: false, says: 'it asked for more input than the problem gives' };
  if (m.state === 'limit') return { pass: false, says: 'it never stopped: a loop never ended' };
  if (m.state === 'error') return { pass: false, says: m.says ?? 'it stopped with an error' };
  const got = answersOf(m, words);
  if (got.length === test.prints.length && got.every((v, i) => same(v, test.prints[i]!))) return { pass: true };
  return { pass: false, says: got.length === 0 ? 'it printed no result' : `it printed ${got.map(show).join(', ')}` };
}

// ----------------------------------------------------------------- tracing

// The trace table a learner fills: one row for each step that gives a
// variable a value or prints, with the statement shown and a cell for
// each variable it changes (or for what it prints). Decisions are not
// rows: what they decided shows in which statement comes next.
export interface TraceCell { col: string; want: Value | string }
export interface TraceLine { text: string; cells: readonly TraceCell[] }
export interface TraceTable { columns: readonly string[]; rows: readonly TraceLine[] }

export const outputColumn = 'Output';

export function traceTable(program: Program, input: readonly Value[]): TraceTable {
  const m = runWith(program, input);
  const rows: TraceLine[] = m.trace
    .filter((r) => r.kind !== 'decision')
    .map((r) => ({
      text: r.text.replace(/\s*\n\s*/g, '; '),
      cells: r.kind === 'output' ? [{ col: outputColumn, want: r.printed ?? '' }] : r.changed.map((c) => ({ col: c, want: r.vars[c]! })),
    }));
  return { columns: [...m.order, outputColumn], rows };
}

// Whether what was written in a cell is the value wanted: numbers as
// numbers (3.50 is 3.5), words without regard to capitals, quotes or
// extra spaces.
export function cellRight(written: string, want: Value | string): boolean {
  const w = written.trim().replace(/^["“'](.*)["”']$/, '$1').replace(/\s+/g, ' ');
  if (typeof want === 'number') return w !== '' && /^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(w) && Math.abs(Number(w) - want) < 1e-4;
  const norm = (s: string) => s.split(' ').map((p) => (/^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(p) ? String(Number(p)) : p.toUpperCase())).join(' ');
  return w !== '' && norm(w) === norm(String(want).trim().replace(/\s+/g, ' '));
}

export interface TraceMark { right: boolean; rows: { right: boolean; cells: boolean[] }[] }

// Mark a filled table row by row. `answers[r][c]` is what was written in
// row r's c-th cell to fill.
export function markTrace(table: TraceTable, answers: readonly (readonly string[])[]): TraceMark {
  const rows = table.rows.map((row, r) => {
    const cells = row.cells.map((cell, c) => cellRight(answers[r]?.[c] ?? '', cell.want));
    return { right: cells.every(Boolean), cells };
  });
  return { right: rows.every((r) => r.right), rows };
}

export const blankAnswers = (table: TraceTable): string[][] => table.rows.map((r) => r.cells.map(() => ''));
