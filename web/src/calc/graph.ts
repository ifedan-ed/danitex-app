// The graphing calculator's mathematics: reading the list of lines (each
// in expr.ts's language) into what to draw, the view (pan and zoom), the
// shapes a frame draws, and the points worth marking. Pure and with no
// imports beyond this folder, like basic.ts and scientific.ts, so the
// website's canvas and the phone apps' drawing share it and its tests.
//
// A line may be:
//   y = f(x), or just f(x)              a curve (and y < f(x): shaded)
//   x = g(y)                            a curve on its side (x = y², x = 3)
//   F(x, y) = G(x, y)                   implicit: x² + y² = 25, xy = 4
//   F(x, y) < G(x, y)                   implicit and shaded
//   a = 2                               a value, with a slider
//   f(x) = x²                           a function, drawn, and usable in
//                                       other lines: y = f(x − 1), f(3)
//   (a, b)                              a point
//   2 + 3, f(3)                         a value, shown beside the line
//   y₁ ~ mx₁ + b                        a regression on a table's columns
//   … {0 < x < 5}                       any of these, restricted
// and a table line holds columns of numbers (GraphLine.table).
//
// Each line is compiled once into closures (expr.ts) when the list
// changes, so a frame while panning runs only arithmetic.

import type { Angle } from './angle';
import { compile, CompileError, formatValue, names, parse, sliderName, tokenize, type Env, type Fn2, type Node, type Relation, type UserFn } from './expr';

import { graph0 } from './state';

export type { Relation } from './expr';
export type { Angle } from './angle';
export { formatValue };

// ── The list ───────────────────────────────────────────────────────────

// A slider's range and step: its own, once the person has set them.
export interface SliderSpec { min: number; max: number; step: number }

// A table: the name of its x column, its y column's name (y₁) or an
// expression in the x column (x₁², f(x₁)), whose values are then worked
// out; and its cells as typed.
export interface Table { x: string; y: string; rows: [string, string][] }

// latex is the line as last typed in the website's maths field (MathLive),
// kept so the field shows that structure again when it is made afresh;
// text, read from it (latex.ts), is what the graph reads. A latex that no
// longer gives text (a slider has rewritten the line) is ignored.
export interface GraphLine { id: number; text: string; latex?: string; colour: number; hidden: boolean; slider?: SliderSpec; table?: Table }

// angle: the unit every sine, cosine and tangent in the list works in, the
// graph's own Deg/Rad switch (radians to start, as on Desmos, whose SAT
// calculator starts there too; the scientific keys keep their own, in
// degrees, as a Casio does).
export interface GraphState { lines: GraphLine[]; view: View; nextId: number; angle: Angle }

// Six colours, told apart by people with the commoner colour blindnesses;
// the screens hold the actual values (a theme picks them).
export const colourCount = 6;

// Where it starts: in state.ts, which the pages load without this file.
export { graph0 };

const freeColour = (lines: GraphLine[], id: number) => {
  const used = new Set(lines.map((l) => l.colour));
  return Array.from({ length: colourCount }, (_, i) => i).find((i) => !used.has(i)) ?? id % colourCount;
};

// A new line at the end, or just after the line `after`.
export function addLine(g: GraphState, change: Partial<Omit<GraphLine, 'id'>> = {}, after?: number): GraphState {
  const line: GraphLine = { id: g.nextId, text: '', colour: freeColour(g.lines, g.nextId), hidden: false, ...change };
  const at = after === undefined ? -1 : g.lines.findIndex((l) => l.id === after);
  const lines = at < 0 ? [...g.lines, line] : [...g.lines.slice(0, at + 1), line, ...g.lines.slice(at + 1)];
  return { ...g, lines, nextId: g.nextId + 1 };
}

export function setLine(g: GraphState, id: number, change: Partial<Omit<GraphLine, 'id'>>): GraphState {
  return { ...g, lines: g.lines.map((l) => (l.id === id ? { ...l, ...change } : l)) };
}

// Removing the last line leaves one empty line to type in.
export function removeLine(g: GraphState, id: number): GraphState {
  const lines = g.lines.filter((l) => l.id !== id);
  return lines.length > 0 ? { ...g, lines } : { ...g, lines: [{ id: g.nextId, text: '', colour: 0, hidden: false }], nextId: g.nextId + 1 };
}

// ── Reading one line ───────────────────────────────────────────────────

type TableRead = { k: 'table'; x: string; yName: string | null; yExpr: Node | null; rows: [string, string][] };
type Read =
  | { k: 'empty' }
  | { k: 'error'; message: string }
  | { k: 'expr'; node: Node }
  | { k: 'rel'; lhs: Node; rel: Relation; rhs: Node }
  | { k: 'const'; name: string; node: Node }
  | { k: 'fn'; name: string; def: UserFn }
  | { k: 'point'; a: Node; b: Node }
  | { k: 'fit'; lhs: string; rhs: Node }
  | TableRead;

const reserved = new Set(['x', 'y', 'theta']);

function read(line: GraphLine): Read {
  if (line.table) {
    const t = line.table;
    const x = parse(t.x);
    const xn = x?.parts[0];
    if (!x || x.rels.length || xn?.t !== 'var' || reserved.has(xn.name)) return { k: 'error', message: 'Name the column: x₁' };
    const y = parse(t.y);
    if (!y || y.rels.length || y.parts.length !== 1) return { k: 'error', message: 'Name the column: y₁' };
    const yn = y.parts[0]!;
    const named = yn.t === 'var' && !reserved.has(yn.name);
    return { k: 'table', x: xn.name, yName: named ? yn.name : null, yExpr: named ? null : yn, rows: t.rows };
  }
  if (line.text.trim() === '') return { k: 'empty' };
  const st = parse(line.text);
  if (!st) return { k: 'error', message: 'Cannot read this' };
  if (st.parts.length === 0) return { k: 'empty' };
  if (st.rels.length === 0) {
    const n = st.parts[0]!;
    if (n.t === 'tuple') return n.items.length === 2 ? { k: 'point', a: n.items[0]!, b: n.items[1]! } : { k: 'error', message: 'A point is (a, b)' };
    return { k: 'expr', node: n };
  }
  if (st.rels.length > 1) return { k: 'error', message: 'One = or < at a time' };
  const [lhs, rhs] = [st.parts[0]!, st.parts[1]!];
  const rel = st.rels[0]!;
  if (rel === '~') return lhs.t === 'var' ? { k: 'fit', lhs: lhs.name, rhs } : { k: 'error', message: 'Write y₁ ~ mx₁ + b' };
  if (rel === '=' && lhs.t === 'var' && !reserved.has(lhs.name)) return { k: 'const', name: lhs.name, node: rhs };
  if (rel === '=' && lhs.t === 'call' && !reserved.has(lhs.name) && lhs.args.every((a) => a.t === 'var')) {
    const params = lhs.args.map((a) => (a as { name: string }).name);
    if (new Set(params).size === params.length) return { k: 'fn', name: lhs.name, def: { params, body: rhs } };
  }
  return { k: 'rel', lhs, rel: rel as Relation, rhs };
}

// The name and value of a line that is a plain number, a = 2 (or −2.5):
// a slider's line. null for any other.
export function sliderLine(text: string): { name: string; value: number } | null {
  const m = /^\s*[a-zA-Z](?:_?[a-zA-Z0-9]+)?\s*=\s*([-−]?\s*(?:\d+\.?\d*|\.\d+))\s*$/.exec(text);
  if (!m) return null;
  const lhs = parse(text)?.parts[0];
  if (lhs?.t !== 'var' || reserved.has(lhs.name)) return null;
  return { name: lhs.name, value: Number(m[1]!.replace('−', '-').replace(/\s/g, '')) };
}

// ── What each line draws ───────────────────────────────────────────────

export type Plot =
  | { kind: 'empty' }
  // missing: names the line uses that nothing defines (offered as sliders).
  | { kind: 'error'; message: string; missing?: string[] }
  // y rel f(x)
  | { kind: 'curve'; f: (x: number) => number; rel: Relation }
  // x rel g(y): x = y², x = 3, x > 1
  | { kind: 'xcurve'; g: (y: number) => number; rel: Relation }
  // h(x, y) rel 0: x² + y² − 25 = 0
  | { kind: 'implicit'; h: Fn2; rel: Relation }
  | { kind: 'point'; x: number; y: number }
  // A table's points; worked: a worked-out column's value in every row
  // (NaN where there is none), for the table to show.
  | { kind: 'points'; xs: number[]; ys: number[]; worked?: number[] }
  // A value shown beside its line; slider when the line is name = a number.
  | { kind: 'value'; value: number; name?: string; slider?: boolean }
  | { kind: 'fit'; f: (x: number) => number; params: { name: string; value: number }[]; r2: number }
  // A function of more than x alone (f(a, b) = …): defined, not drawn.
  | { kind: 'define' };

const flip: Record<Relation, Relation> = { '=': '=', '<': '>', '>': '<', '<=': '>=', '>=': '<=' };

const xOnly = new Map<string, Fn2>([['x', (x) => x]]);
const yOnly = new Map<string, Fn2>([['y', (_x, y) => y]]);
const xy = new Map<string, Fn2>([['x', (x) => x], ['y', (_x, y) => y]]);
const none = new Map<string, Fn2>();

const errorOf = (e: CompileError): Plot => ({ kind: 'error', message: e.message, missing: e.missing.length ? e.missing : undefined });

// Every line of the list, read together: a line may use what another
// defines (a slider, a function, a table's column, a fitted parameter),
// in any order, as on Desmos. A name defined twice, or in terms of
// itself, is an error on the lines that use it.
export function plotAll(lines: readonly GraphLine[], angle: Angle): Plot[] {
  const reads = lines.map(read);
  const owner = new Map<string, number>();
  const twice = new Set<string>();
  const define = (name: string, i: number) => {
    if (owner.has(name) && owner.get(name) !== i) twice.add(name);
    else owner.set(name, i);
  };
  reads.forEach((r, i) => {
    if (r.k === 'const' || r.k === 'fn') define(r.name, i);
    if (r.k === 'table') {
      define(r.x, i);
      if (r.yName) define(r.yName, i);
    }
  });
  const isList = (name: string) => {
    const i = owner.get(name);
    return i !== undefined && reads[i]!.k === 'table';
  };
  // A regression's parameters: the letters on its right that nothing else
  // defines. Each becomes a value the other lines can use, as on Desmos.
  const fitParams = new Map<number, string[]>();
  reads.forEach((r, i) => {
    if (r.k === 'fit') fitParams.set(i, [...names(r.rhs)].filter((n) => sliderName(n) && !owner.has(n)));
  });
  fitParams.forEach((ps, i) => ps.forEach((p) => define(p, i)));

  const values = new Map<string, number>();
  const busy = new Set<string>();
  const fits = new Map<number, Plot>();
  const lists = new Map<string, number[]>();

  const env: Env = {
    constant(name) {
      const known = values.get(name);
      if (known !== undefined) return known;
      const i = owner.get(name);
      if (i === undefined) return undefined;
      if (twice.has(name)) throw new CompileError(`${name} is defined twice`);
      const r = reads[i]!;
      if (r.k === 'fit') {
        const p = fit(i);
        const v = p.kind === 'fit' ? p.params.find((q) => q.name === name)?.value : undefined;
        if (v === undefined) throw new CompileError(`${name} has no value`);
        return v;
      }
      if (r.k === 'table') throw new CompileError(`${name} is a table column`);
      if (r.k !== 'const') return undefined;
      if (busy.has(name)) throw new CompileError(`${name} is defined by itself`);
      busy.add(name);
      try {
        const v = constantOf(r.node, name);
        values.set(name, v);
        return v;
      } finally {
        busy.delete(name);
      }
    },
    fn(name) {
      const i = owner.get(name);
      const r = i === undefined ? undefined : reads[i];
      if (r?.k !== 'fn') return undefined;
      if (twice.has(name)) throw new CompileError(`${name} is defined twice`);
      return r.def;
    },
    angle,
  };

  // An expression without x or y, worked out once.
  const constantOf = (node: Node, name?: string): number => {
    const ns = names(node);
    if (ns.has('x') || ns.has('y')) throw new CompileError(name ? `${name} cannot use x or y` : 'Cannot use x or y here');
    return compiled(node, none)(NaN, NaN);
  };
  // A tree compiled; names nothing defines are an error that offers them
  // as sliders (a one-letter name) or says which (anything else).
  const compiled = (node: Node, locals: ReadonlyMap<string, Fn2>): Fn2 => {
    const missing = new Set<string>();
    const f = compile(node, env, locals, missing);
    if (missing.size) {
      const ms = [...missing];
      throw new CompileError(ms.every(sliderName) ? 'Not defined' : `${ms.find((m) => !sliderName(m))} is not defined`, ms.filter(sliderName));
    }
    return f;
  };

  // A table's column of numbers as typed (a cell may be a sum, or use a
  // slider); an empty or unreadable cell is no number.
  const list = (name: string): number[] => {
    const memo = lists.get(name);
    if (memo) return memo;
    if (twice.has(name)) throw new CompileError(`${name} is defined twice`);
    const r = reads[owner.get(name)!] as TableRead;
    const cell = (text: string) => {
      const st = text.trim() === '' ? null : parse(text);
      if (!st || st.rels.length || st.parts.length !== 1) return NaN;
      try { return constantOf(st.parts[0]!); } catch { return NaN; }
    };
    const out = r.rows.map((row) => cell(name === r.x ? row[0] : row[1]));
    lists.set(name, out);
    return out;
  };
  // A table's y values: its own column, or worked out from its x column.
  const tableYs = (r: TableRead): number[] => {
    if (r.yName) return list(r.yName);
    const f = compiled(r.yExpr!, new Map([[r.x, (x: number) => x]]));
    return list(r.x).map((x) => (Number.isFinite(x) ? f(x, 0) : NaN));
  };
  const columnOf = (name: string): number[] => {
    const t = reads[owner.get(name)!] as TableRead;
    return name === t.x ? list(name) : tableYs(t);
  };

  // A regression, run once however many lines use its parameters.
  const fit = (i: number): Plot => {
    const memo = fits.get(i);
    if (memo) return memo;
    let out: Plot;
    try {
      out = runFit(i);
    } catch (e) {
      if (!(e instanceof CompileError)) throw e;
      out = errorOf(e);
    }
    fits.set(i, out);
    return out;
  };
  const runFit = (i: number): Plot => {
    const r = reads[i] as Extract<Read, { k: 'fit' }>;
    if (!isList(r.lhs)) throw new CompileError('Left of ~ is a table column: y₁');
    const cols = [...names(r.rhs)].filter(isList);
    if (cols.length !== 1) throw new CompileError('Use one table column on the right: x₁');
    const ps = fitParams.get(i) ?? [];
    if (ps.length === 0) throw new CompileError('Nothing to fit: mx₁ + b');
    const xsAll = columnOf(cols[0]!);
    const ysAll = columnOf(r.lhs);
    const xs: number[] = [];
    const ys: number[] = [];
    xsAll.forEach((x, k) => {
      const y = ysAll[k];
      if (Number.isFinite(x) && y !== undefined && Number.isFinite(y)) { xs.push(x); ys.push(y); }
    });
    if (xs.length < ps.length) throw new CompileError(`Needs ${ps.length} rows at least`);
    // The model reads its parameters from one set of slots, written before
    // each try and left holding the answer, so the drawn curve is the fit.
    const frame = new Float64Array(ps.length);
    const locals = new Map<string, Fn2>([[cols[0]!, (x) => x]]);
    ps.forEach((p, k) => locals.set(p, () => frame[k]!));
    const g = compiled(r.rhs, locals);
    const best = leastSquares((x, p) => { frame.set(p); return g(x, 0); }, xs, ys, ps.length);
    if (!best) throw new CompileError('No fit found');
    frame.set(best.p);
    const mean = ys.reduce((a, b) => a + b, 0) / ys.length;
    const sst = ys.reduce((a, y) => a + (y - mean) ** 2, 0);
    const r2 = sst > 0 ? 1 - best.sse / sst : best.sse < 1e-20 ? 1 : 0;
    return { kind: 'fit', f: (x) => g(x, 0), params: ps.map((name, k) => ({ name, value: best.p[k]! })), r2 };
  };

  const one = (r: Read, i: number): Plot => {
    switch (r.k) {
      case 'empty': return { kind: 'empty' };
      case 'error': return { kind: 'error', message: r.message };
      case 'expr': {
        const ns = names(r.node);
        if (ns.has('y')) return { kind: 'error', message: 'Write y = … or an equation' };
        if (!ns.has('x')) return { kind: 'value', value: constantOf(r.node) };
        const f = compiled(r.node, xOnly);
        return { kind: 'curve', f: (x) => f(x, 0), rel: '=' };
      }
      case 'const': {
        if (twice.has(r.name)) throw new CompileError(`${r.name} is defined twice`);
        const value = env.constant(r.name)!;
        return { kind: 'value', value, name: r.name, slider: sliderLine(lines[i]!.text) !== null };
      }
      case 'fn': {
        if (twice.has(r.name)) throw new CompileError(`${r.name} is defined twice`);
        const ps = r.def.params;
        // The body is checked even when it is not drawn.
        const bound = new Map<string, Fn2>(ps.map((p, k) => [p, k === 0 ? (x: number) => x : k === 1 ? (_x: number, y: number) => y : () => NaN]));
        const f = compiled(r.def.body, bound);
        if (ps.length === 1 && ps[0] === 'x') return { kind: 'curve', f: (x) => f(x, 0), rel: '=' };
        return { kind: 'define' };
      }
      case 'point': {
        const x = constantOf(r.a);
        const y = constantOf(r.b);
        return Number.isFinite(x) && Number.isFinite(y) ? { kind: 'point', x, y } : { kind: 'error', message: 'A point is (a, b), two numbers' };
      }
      case 'fit': return fit(i);
      case 'table': {
        const xs = list(r.x);
        const ys = tableYs(r);
        const px: number[] = [];
        const py: number[] = [];
        xs.forEach((x, k) => {
          const y = ys[k];
          if (Number.isFinite(x) && y !== undefined && Number.isFinite(y)) { px.push(x); py.push(y); }
        });
        return r.yName ? { kind: 'points', xs: px, ys: py } : { kind: 'points', xs: px, ys: py, worked: ys };
      }
      case 'rel': {
        const { lhs, rhs, rel } = r;
        const nl = names(lhs);
        const nr = names(rhs);
        const is = (n: Node, v: string) => n.t === 'var' && n.name === v;
        // y alone on one side and nowhere else: a curve, the fast way.
        if (is(lhs, 'y') && !nr.has('y')) { const f = compiled(rhs, xOnly); return { kind: 'curve', f: (x) => f(x, 0), rel }; }
        if (is(rhs, 'y') && !nl.has('y')) { const f = compiled(lhs, xOnly); return { kind: 'curve', f: (x) => f(x, 0), rel: flip[rel] }; }
        // x alone: a curve on its side.
        if (is(lhs, 'x') && !nr.has('x')) { const g = compiled(rhs, yOnly); return { kind: 'xcurve', g: (y) => g(0, y), rel }; }
        if (is(rhs, 'x') && !nl.has('x')) { const g = compiled(lhs, yOnly); return { kind: 'xcurve', g: (y) => g(0, y), rel: flip[rel] }; }
        if (!nl.has('x') && !nl.has('y') && !nr.has('x') && !nr.has('y')) return { kind: 'error', message: 'Nothing to draw: use x or y' };
        const a = compiled(lhs, xy);
        const b = compiled(rhs, xy);
        return { kind: 'implicit', h: (x, y) => a(x, y) - b(x, y), rel };
      }
    }
  };

  return reads.map((r, i) => {
    try {
      return one(r, i);
    } catch (e) {
      if (!(e instanceof CompileError)) throw e;
      return errorOf(e);
    }
  });
}

// One line on its own (the tests' way in), in radians unless told.
export function parsePlot(text: string, angle: Angle = 'rad'): Plot {
  return plotAll([{ id: 0, text, colour: 0, hidden: false }], angle)[0]!;
}

// ── Sliders, tables and fits: changes to the list ──────────────────────

export const slider0: SliderSpec = { min: -10, max: 10, step: 0.1 };

// A slider's range: its own, or −10 to 10, widened to the next power of
// ten when the value typed is beyond it (a = 25 slides on −10 to 100).
export function sliderOf(line: GraphLine, value: number): SliderSpec {
  const s = line.slider ?? slider0;
  if (!Number.isFinite(value) || (value >= s.min && value <= s.max)) return s;
  const span = Math.pow(10, Math.ceil(Math.log10(Math.abs(value))));
  return { ...s, min: value < s.min ? -span : s.min, max: value > s.max ? span : s.max };
}

// A number as a slider writes it: to its step's decimals, no float noise.
export function stepText(v: number, step: number): string {
  const decimals = step > 0 ? Math.max(0, Math.min(10, Math.ceil(-Math.log10(step) - 1e-9))) : 4;
  const t = Number(v.toFixed(decimals));
  return String(Object.is(t, -0) ? 0 : t);
}

// The slider moved: the line's text follows (a = 2.3), snapped to its step.
export function moveSlider(g: GraphState, id: number, value: number): GraphState {
  const line = g.lines.find((l) => l.id === id);
  const s = line && sliderLine(line.text);
  if (!line || !s) return g;
  const spec = sliderOf(line, s.value);
  const snapped = spec.step > 0 ? spec.min + Math.round((value - spec.min) / spec.step) * spec.step : value;
  const v = Math.min(spec.max, Math.max(spec.min, snapped));
  const lhs = line.text.slice(0, line.text.indexOf('=')).trim();
  return setLine(g, id, { text: `${lhs} = ${stepText(v, spec.step)}` });
}

// "add slider": a line `name = 1` for each name, just after the line that
// wanted them, as Desmos adds them.
export function addSliders(g: GraphState, after: number, list: string[]): GraphState {
  let out = g;
  let at = after;
  for (const name of list) {
    out = addLine(out, { text: `${name} = 1` }, at);
    at = out.nextId - 1;
  }
  return out;
}

// The next free subscript for a new table's columns: x₁ and y₁, then x₂…
function nextSubscript(g: GraphState): number {
  const used = new Set<string>();
  for (const l of g.lines) {
    if (l.table) { used.add(l.table.x); used.add(l.table.y); }
    const st = parse(l.text);
    if (st) for (const p of st.parts) names(p, used);
  }
  let k = 1;
  while (used.has(`x_${k}`) || used.has(`y_${k}`)) k++;
  return k;
}

// A new, empty table at the end of the list.
export function addTable(g: GraphState): GraphState {
  const k = nextSubscript(g);
  return addLine(g, { table: { x: `x_${k}`, y: `y_${k}`, rows: [['', ''], ['', ''], ['', '']] } });
}

// A cell typed; typing in the last row opens another below it, as a
// spreadsheet does.
export function setCell(g: GraphState, id: number, row: number, col: 0 | 1, text: string): GraphState {
  const line = g.lines.find((l) => l.id === id);
  if (!line?.table) return g;
  const rows = line.table.rows.map((r, i): [string, string] => (i === row ? (col === 0 ? [text, r[1]] : [r[0], text]) : r));
  if (row === rows.length - 1 && text.trim() !== '') rows.push(['', '']);
  return setLine(g, id, { table: { ...line.table, rows } });
}

export function setTableHead(g: GraphState, id: number, col: 0 | 1, text: string): GraphState {
  const line = g.lines.find((l) => l.id === id);
  if (!line?.table) return g;
  return setLine(g, id, { table: { ...line.table, [col === 0 ? 'x' : 'y']: text } });
}

// The text of a curve's line as a function of a table's x column, or null
// if the line is not y = f(x): y = x² + 1 gives x_1² + 1 (x rewritten in
// place, so the rest reads as typed); f(x) = … gives f(x_1).
export function tableExpression(text: string, xName: string): string | null {
  const st = parse(text);
  const toks = tokenize(text);
  if (!st || !toks) return null;
  const rewrite = (from: number) => {
    let out = '';
    let at = from;
    for (const t of toks) {
      if (t.s < from) continue;
      if (t.k === 'id' && t.name === 'x') { out += `${text.slice(at, t.s)}${xName}`; at = t.e; }
    }
    return (out + text.slice(at)).trim();
  };
  if (st.rels.length === 0 && st.parts.length === 1) {
    const ns = names(st.parts[0]!);
    return ns.has('x') && !ns.has('y') && st.parts[0]!.t !== 'tuple' ? rewrite(0) : null;
  }
  if (st.rels.length !== 1 || st.rels[0] !== '=') return null;
  const lhs = st.parts[0]!;
  if (lhs.t === 'call' && lhs.args.length === 1 && lhs.args[0]!.t === 'var' && lhs.args[0]!.name === 'x') return `${lhs.name}(${xName})`;
  const eq = toks.find((t) => t.k === 'rel')!;
  if (lhs.t === 'var' && lhs.name === 'y' && !names(st.parts[1]!).has('y')) return rewrite(eq.e);
  return null;
}

// "Table for this function": the x column −2 to 2 and the y column worked
// out from the line, just after it, as Desmos makes one.
export function tableFor(g: GraphState, id: number): GraphState {
  const line = g.lines.find((l) => l.id === id);
  const k = nextSubscript(g);
  const y = line && tableExpression(line.text, `x_${k}`);
  if (!line || !y) return g;
  const rows = ['-2', '-1', '0', '1', '2', ''].map((x): [string, string] => [x, '']);
  return addLine(g, { table: { x: `x_${k}`, y, rows }, colour: line.colour }, id);
}

export type FitKind = 'linear' | 'quadratic' | 'exponential';

// A regression line on a table, written as one would type it: y₁ ~ mx₁ +
// b, y₁ ~ ax₁² + bx₁ + c, y₁ ~ ab^x₁. When a letter is already a slider
// elsewhere, the letters take the table's subscript (m_1, b_1), or the
// slider would be taken for the slope and nothing fitted.
export function addFit(g: GraphState, id: number, kind: FitKind): GraphState {
  const line = g.lines.find((l) => l.id === id);
  if (!line?.table) return g;
  const { x, y } = line.table;
  if (!/^[a-z](_\w+)?$/i.test(y)) return g;
  const used = new Set<string>();
  for (const l of g.lines) {
    const st = parse(l.text);
    if (st && st.rels[0] === '=' && st.parts[0]) names(st.parts[0], used);
    if (st && st.rels[0] === '~' && st.parts[1]) names(st.parts[1], used);
  }
  const sub = /_(\w+)$/.exec(x)?.[1] ?? '';
  const letters = { linear: ['m', 'b'], quadratic: ['a', 'b', 'c'], exponential: ['a', 'b'] }[kind];
  const clash = letters.some((l) => used.has(l));
  const [p, q, r] = letters.map((l) => (clash && sub ? `${l}_${sub}` : l));
  const text = kind === 'linear' ? `${y} ~ ${p}${x} + ${q}`
    : kind === 'quadratic' ? `${y} ~ ${p}${x}^2 + ${q}${x} + ${r}`
      : `${y} ~ ${p}${q}^${x}`;
  return addLine(g, { text }, id);
}

// ── Least squares ──────────────────────────────────────────────────────

// Solves the least-squares problem A p ≈ b (A is m×n, given as its n
// columns, m ≥ n) by Householder QR: stable where the normal equations
// are not (a quadratic on years, x ≈ 2000, squares to 4 million). null
// when the columns are dependent.
export function solveLeastSquares(cols: number[][], b: number[]): number[] | null {
  const n = cols.length;
  const m = b.length;
  if (n === 0 || m < n) return null;
  const a = cols.map((c) => c.slice());
  const r = b.slice();
  let scale = 1e-300;
  for (const c of a) for (const v of c) scale = Math.max(scale, Math.abs(v));
  const v = new Array<number>(m);
  for (let j = 0; j < n; j++) {
    const col = a[j]!;
    let norm = 0;
    for (let i = j; i < m; i++) norm += col[i]! * col[i]!;
    norm = Math.sqrt(norm);
    if (norm < 1e-13 * scale) return null;
    const alpha = col[j]! > 0 ? -norm : norm;
    for (let i = j; i < m; i++) v[i] = col[i]!;
    v[j] = v[j]! - alpha;
    let vv = 0;
    for (let i = j; i < m; i++) vv += v[i]! * v[i]!;
    if (vv === 0) continue;
    const reflect = (c: number[]) => {
      let d = 0;
      for (let i = j; i < m; i++) d += v[i]! * c[i]!;
      const f = (2 * d) / vv;
      for (let i = j; i < m; i++) c[i] = c[i]! - f * v[i]!;
    };
    for (let k = j; k < n; k++) reflect(a[k]!);
    reflect(r);
  }
  const p = new Array<number>(n).fill(0);
  for (let j = n - 1; j >= 0; j--) {
    let s = r[j]!;
    for (let k = j + 1; k < n; k++) s -= a[k]![j]! * p[k]!;
    p[j] = s / a[j]![j]!;
  }
  return p.every(Number.isFinite) ? p : null;
}

type Model = (x: number, p: Float64Array) => number;

const sseOf = (model: Model, xs: number[], ys: number[], p: Float64Array) => {
  let s = 0;
  for (let i = 0; i < xs.length; i++) {
    const d = ys[i]! - model(xs[i]!, p);
    s += d * d;
  }
  return Number.isFinite(s) ? s : Infinity;
};

// Levenberg–Marquardt from one starting point: Gauss–Newton steps,
// damped (scaled by each parameter's own sensitivity) whenever a step
// would make the fit worse.
function marquardt(model: Model, xs: number[], ys: number[], start: Float64Array): { p: Float64Array; sse: number } {
  const n = start.length;
  let p = start.slice();
  let sse = sseOf(model, xs, ys, p);
  let lambda = 1e-3;
  for (let iter = 0; iter < 200 && Number.isFinite(sse); iter++) {
    const base = xs.map((x) => model(x, p));
    const cols: number[][] = [];
    for (let j = 0; j < n; j++) {
      const h = 1e-7 * Math.max(1, Math.abs(p[j]!));
      const q = p.slice();
      q[j] = q[j]! + h;
      cols.push(xs.map((x, i) => (model(x, q) - base[i]!) / h));
    }
    const resid = ys.map((y, i) => y - base[i]!);
    const diag = cols.map((c) => Math.sqrt(c.reduce((a, v) => a + v * v, 0)) || 1);
    let improved = false;
    while (lambda < 1e14) {
      // The damped step: least squares on [J; √λ·D] δ ≈ [r; 0].
      const aug = cols.map((c, j) => [...c, ...Array.from({ length: n }, (_, k) => (k === j ? Math.sqrt(lambda) * diag[j]! : 0))]);
      const delta = solveLeastSquares(aug, [...resid, ...new Array<number>(n).fill(0)]);
      if (!delta) { lambda *= 10; continue; }
      const next = p.map((x, j) => x + delta[j]!);
      const s = sseOf(model, xs, ys, next);
      if (s < sse) {
        improved = (sse - s) / Math.max(sse, 1e-300) > 1e-13;
        p = next;
        sse = s;
        lambda = Math.max(1e-12, lambda / 3);
        break;
      }
      lambda *= 4;
    }
    if (!improved) break;
  }
  return { p, sse };
}

// The parameters p that bring model(x, p) closest to the ys, by least
// squares. A model linear in its parameters (y ~ mx + b, a quadratic) is
// solved exactly in one step; any other (y ~ ab^x) by Marquardt's method
// from several starting points, among them the line through the logs of
// the ys, where an exponential's answer lies close by.
export function leastSquares(model: Model, xs: number[], ys: number[], n: number): { p: Float64Array; sse: number } | null {
  if (xs.length < n || n === 0) return null;
  const zero = new Float64Array(n);
  const base = xs.map((x) => model(x, zero));
  const cols: number[][] = [];
  for (let j = 0; j < n; j++) {
    const e = new Float64Array(n);
    e[j] = 1;
    cols.push(xs.map((x, i) => model(x, e) - base[i]!));
  }
  // Linear in p if, at a couple of other p, the model is the sum of its columns.
  const linear = base.every(Number.isFinite) && [0.37, -1.9].every((t) => {
    const p = Float64Array.from({ length: n }, (_, j) => t * (j + 1.3));
    return xs.every((x, i) => {
      const want = base[i]! + cols.reduce((a, c, j) => a + p[j]! * c[i]!, 0);
      return Math.abs(model(x, p) - want) <= 1e-8 * (1 + Math.abs(want));
    });
  });
  if (linear) {
    const p = solveLeastSquares(cols, ys.map((y, i) => y - base[i]!));
    if (!p) return null;
    const pa = Float64Array.from(p);
    return { p: pa, sse: sseOf(model, xs, ys, pa) };
  }
  const starts: number[][] = [new Array<number>(n).fill(1), new Array<number>(n).fill(0.5)];
  const sign = ys.every((y) => y > 0) ? 1 : ys.every((y) => y < 0) ? -1 : 0;
  if (sign !== 0) {
    // ln|y| = c₀ + c₁x: an exponential's a and b (or a and k) are near
    // e^c₀ and e^c₁ (or c₁), in whichever order its letters come.
    const c = solveLeastSquares([xs.map(() => 1), xs.slice()], ys.map((y) => Math.log(Math.abs(y))));
    if (c) {
      const [a, b, k] = [sign * Math.exp(c[0]!), Math.exp(c[1]!), c[1]!];
      for (const pr of [[a, b], [b, a], [a, k], [k, a]]) starts.push([...pr, ...new Array<number>(n).fill(0)].slice(0, n));
    }
  }
  let best: { p: Float64Array; sse: number } | null = null;
  for (const s of starts) {
    const r = marquardt(model, xs, ys, Float64Array.from(s));
    if (Number.isFinite(r.sse) && (!best || r.sse < best.sse)) best = r;
  }
  return best;
}

// ── The view ───────────────────────────────────────────────────────────

// The middle of the screen in graph units, and pixels per unit: scale
// across, yScale up the screen when the two differ (the phone's fit to a
// curve, a steep line shown over a sensible x range, as Desmos's zoom to
// fit does); without yScale both axes share scale, so a circle stays round.
export interface View { cx: number; cy: number; scale: number; yScale?: number }

/** Pixels per unit up the screen. */
export const yScaleOf = (v: View): number => v.yScale ?? v.scale;

export const view0: View = graph0.view;
const minScale = 1e-6;
const maxScale = 1e7;

export interface Size { w: number; h: number }

export const toPx = (v: View, s: Size, x: number, y: number) => ({ px: s.w / 2 + (x - v.cx) * v.scale, py: s.h / 2 - (y - v.cy) * yScaleOf(v) });
export const toGraph = (v: View, s: Size, px: number, py: number) => ({ x: v.cx + (px - s.w / 2) / v.scale, y: v.cy - (py - s.h / 2) / yScaleOf(v) });

// A view that shows every one of the points with a margin round them, one
// scale for both axes (a circle stays round), the origin's axes in view
// when they are near: what a table's data wants when a fit is drawn.
export function fitView(xs: number[], ys: number[], s: Size): View {
  if (xs.length === 0 || s.w === 0 || s.h === 0) return view0;
  let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // Take in the axes when the data is no further than its own size away.
  if (x0 > 0 && x0 < x1 - x0) x0 = 0;
  if (x1 < 0 && -x1 < x1 - x0) x1 = 0;
  if (y0 > 0 && y0 < y1 - y0) y0 = 0;
  if (y1 < 0 && -y1 < y1 - y0) y1 = 0;
  const w = Math.max(x1 - x0, 1e-9);
  const h = Math.max(y1 - y0, 1e-9);
  const scale = Math.min(maxScale, Math.max(minScale, Math.min(s.w / (w * 1.3), s.h / (h * 1.3))));
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, scale };
}

// The phone's starting window: −10 to 10 across, the origin in the middle,
// one scale for both axes.
export function homeView(s: Size): View {
  return s.w > 0 ? { cx: 0, cy: 0, scale: Math.min(maxScale, Math.max(minScale, s.w / 20)) } : view0;
}

// Values beyond this are taken as an asymptote or an overflow, not data.
const fitLimit = 1e9;
const fitSamples = 200;

// The values worth fitting a window to: the finite ones within fitLimit,
// less the outliers past 1.5 times the middle 90%'s spread beyond it (an
// asymptote's tall spike: tan x, 1/x near 0). A straight line or a smooth
// curve keeps every sample; a flat one keeps them all as well.
export function robustRange(values: readonly number[]): [number, number] | null {
  const v = values.filter((y) => Number.isFinite(y) && Math.abs(y) <= fitLimit).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const q = (f: number) => v[Math.round(f * (v.length - 1))]!;
  const [q05, q95] = [q(0.05), q(0.95)];
  const reach = 1.5 * (q95 - q05);
  const kept = v.filter((y) => y >= q05 - reach && y <= q95 + reach);
  return [kept[0]!, kept[kept.length - 1]!];
}

// A view fitted to what is drawn, as Desmos's zoom to fit: across, the
// tables' and points' x range with half its width again either side (at
// least 2 wide), or −10 to 10 when there are none; up, every point and the
// curves' values over that x range (robustRange, so an asymptote or a huge
// value cannot blow the window up), with a tenth of the height to spare
// above and below. Each axis takes its own scale, so 3x + 25 shows as a
// line over a few units of x rather than a sliver; when the two scales are
// within a factor of 3 they are made one (the smaller), so a curve keeps
// its true shape where that costs little. Either axis line is taken in
// when the window is no further than its own size from it. Null when
// nothing drawn can be fitted this way (nothing yet, or only x = g(y) and
// implicit lines): the caller keeps homeView.
export function fitPlots(plots: readonly Plot[], s: Size): View | null {
  if (s.w <= 0 || s.h <= 0) return null;
  const ok = (n: number) => Number.isFinite(n) && Math.abs(n) <= fitLimit;
  const px: number[] = [];
  const py: number[] = [];
  const fns: ((x: number) => number)[] = [];
  for (const p of plots) {
    if (p.kind === 'points') {
      p.xs.forEach((x, k) => { const y = p.ys[k]!; if (ok(x) && ok(y)) { px.push(x); py.push(y); } });
    } else if (p.kind === 'point') {
      if (ok(p.x) && ok(p.y)) { px.push(p.x); py.push(p.y); }
    } else if (p.kind === 'curve' || p.kind === 'fit') fns.push(p.f);
  }
  let [x0, x1] = [-10, 10];
  if (px.length) {
    const [a, b] = [Math.min(...px), Math.max(...px)];
    const w = Math.max(b - a, 2);
    [x0, x1] = [a - w / 2, b + w / 2];
  }
  if (x0 > 0 && x0 < x1 - x0) x0 = 0;
  if (x1 < 0 && -x1 < x1 - x0) x1 = 0;
  const ys: number[] = [];
  for (const f of fns) for (let k = 0; k <= fitSamples; k++) ys.push(f(x0 + ((x1 - x0) * k) / fitSamples));
  const curve = robustRange(ys);
  if (!curve && py.length === 0) return null;
  let y0 = Math.min(...py, ...(curve ? [curve[0]] : []));
  let y1 = Math.max(...py, ...(curve ? [curve[1]] : []));
  if (y1 - y0 <= 1e-9 * Math.max(1, Math.abs(y0))) {
    // Flat (y = 5, one point): from the x axis to it, or −1 to 1 on it.
    [y0, y1] = [Math.min(y0, 0), Math.max(y1, 0)];
    if (y1 - y0 <= 1e-9) [y0, y1] = [y0 - 1, y1 + 1];
  }
  if (y0 > 0 && y0 < y1 - y0) y0 = 0;
  if (y1 < 0 && -y1 < y1 - y0) y1 = 0;
  const clamp = (n: number) => Math.min(maxScale, Math.max(minScale, n));
  const scale = clamp(s.w / ((x1 - x0) * 1.2));
  const yScale = clamp(s.h / ((y1 - y0) * 1.2));
  const view: View = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, scale: Math.min(scale, yScale) };
  if (Math.max(scale, yScale) / Math.min(scale, yScale) > 3) [view.scale, view.yScale] = [scale, yScale];
  return view;
}

// Dragged by (dx, dy) pixels: the graph follows the finger.
export function pan(v: View, dx: number, dy: number): View {
  return { ...v, cx: v.cx - dx / v.scale, cy: v.cy + dy / yScaleOf(v) };
}

// Zoomed by factor about a pixel, which stays under the pointer.
// Both axes by the same factor, so a fitted view keeps its shape; the
// factor is cut where either axis would pass the zoom's limits.
export function zoomAt(v: View, s: Size, factor: number, px: number, py: number): View {
  const sy = yScaleOf(v);
  const hi = maxScale / Math.max(v.scale, sy);
  const lo = minScale / Math.min(v.scale, sy);
  const f = Math.min(hi, Math.max(lo, factor));
  const at = toGraph(v, s, px, py);
  const scale = v.scale * f;
  const out: View = { scale, cx: at.x - (px - s.w / 2) / scale, cy: at.y + (py - s.h / 2) / (sy * f) };
  if (v.yScale !== undefined) out.yScale = sy * f;
  return out;
}

// A grid step of 1, 2 or 5 times a power of ten, about `px` pixels apart.
export function niceStep(scale: number, px = 80): number {
  const raw = px / scale;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

// A tick's label: no float noise (0.30000000000000004 is 0.3).
export function tickLabel(v: number, step: number): string {
  if (Math.abs(v) < step / 1e6) return '0';
  const digits = Math.max(0, -Math.floor(Math.log10(step)));
  const a = Math.abs(v);
  if (a >= 1e6 || (a < 1e-4 && a > 0)) return v.toExponential(1).replace('e+', 'e');
  return v.toFixed(Math.min(10, digits));
}

// ── Sampling a curve ───────────────────────────────────────────────────

// A curve as screen lines: each run of [px, py, px, py, ...] is drawn as
// one line; a break between runs is where the function has no value or
// jumps (an asymptote such as tan x at 90°, or 1/x at 0).
export function sample(f: (x: number) => number, v: View, s: Size, maxDepth = 6): Float64Array[] {
  const runs: Float64Array[] = [];
  let run: number[] = [];
  const end = () => {
    if (run.length >= 4) runs.push(Float64Array.from(run));
    run = [];
  };
  // Far off screen counts as off: lines are clipped there, never drawn to infinity.
  const limit = s.h * 4;
  const sy = yScaleOf(v);
  const py = (y: number) => s.h / 2 - (y - v.cy) * sy;
  const push = (px: number, y: number) => {
    const p = py(y);
    run.push(px, Math.max(-limit, Math.min(s.h + limit, p)));
  };
  const xAt = (px: number) => v.cx + (px - s.w / 2) / v.scale;
  // Between two columns: split while the curve strays from the straight
  // line between them by more than half a pixel (it bends), or leaps more
  // than half the screen (perhaps an asymptote), to depth maxDepth; a jump
  // that stays a jump is a break. A steep stretch that is nearly straight,
  // tan x on its way up, is drawn with no extra points: the bend, not the
  // height, is what a straight line between columns would get wrong.
  const between = (pa: number, ya: number, pb: number, yb: number, depth: number) => {
    const pm = (pa + pb) / 2;
    const ym = f(xAt(pm));
    const okA = Number.isFinite(ya);
    const okB = Number.isFinite(yb);
    const okM = Number.isFinite(ym);
    if (depth >= maxDepth) {
      if (okA && okB && okM && Math.abs(py(yb) - py(ya)) > s.h && !(Math.min(ya, yb) <= ym && ym <= Math.max(ya, yb))) {
        // Still a jump at the finest step, the middle outside it: an asymptote.
        end();
        return;
      }
      if (okM) push(pm, ym);
      else end();
      return;
    }
    if (okA !== okB || !okM || (okA && okB && (Math.abs(py(ym) - (py(ya) + py(yb)) / 2) > 0.5 || Math.abs(py(yb) - py(ya)) > s.h / 2))) {
      between(pa, ya, pm, ym, depth + 1);
      if (okM) push(pm, ym);
      else end();
      between(pm, ym, pb, yb, depth + 1);
    }
  };
  let pa = 0;
  let ya = f(xAt(0));
  if (Number.isFinite(ya)) push(0, ya);
  // One column every 2 pixels; refinement fills in where it matters.
  for (let pb = 2; pb <= s.w + 2; pb += 2) {
    const yb = f(xAt(pb));
    between(pa, ya, pb, yb, 0);
    if (Number.isFinite(yb)) push(pb, yb);
    else end();
    pa = pb;
    ya = yb;
  }
  end();
  return runs;
}

// x = g(y) as screen lines: the same sampling turned on its side (a view
// with the axes swapped, y running down the screen), then turned back.
export function sampleSideways(g: (y: number) => number, v: View, s: Size, maxDepth = 6): Float64Array[] {
  // Turned on its side, the axes swap their scales too.
  const runs = sample((t) => g(-t), { cx: -v.cy, cy: v.cx, scale: yScaleOf(v), yScale: v.scale }, { w: s.h, h: s.w }, maxDepth);
  for (const r of runs) {
    for (let k = 0; k < r.length; k += 2) {
      const p = r[k]!;
      r[k] = s.w - r[k + 1]!;
      r[k + 1] = p;
    }
  }
  return runs;
}

// ── Implicit curves: marching squares ──────────────────────────────────

// Where h(x, y) = 0 on screen, as lines. h is worked out on a coarse grid
// (cells `cell` pixels a side); a cell whose corners differ in sign is
// split in four, and again, down to `leaf` pixels, and only there is the
// curve drawn (marching squares, each crossing placed along its edge by
// linear interpolation). Splitting only where the curve is keeps a frame
// cheap: a circle across the graph costs a few thousand evaluations, not
// one per pixel. The cost: a closed curve smaller than a coarse cell can
// be missed, and so can one that only touches zero (x² + y² = 0).
export function contour(h: Fn2, v: View, s: Size, cell = 8, leaf = 2): Float64Array[] {
  const nx = Math.ceil(s.w / cell);
  const ny = Math.ceil(s.h / cell);
  // The grid is nudged off whole pixels by a hundredth of one, too little
  // to see: a curve through whole numbers (a circle of radius 3, at 40
  // pixels a unit) would otherwise pass exactly through grid corners,
  // where the cells either side disagree about it and the line breaks.
  const nudge = 0.0123;
  const sy = yScaleOf(v);
  const at = (px: number, py: number) => h(v.cx + (px + nudge - s.w / 2) / v.scale, v.cy - (py + nudge - s.h / 2) / sy);
  const grid = new Float64Array((nx + 1) * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) grid[j * (nx + 1) + i] = at(i * cell, j * cell);

  // Segments' ends, and for each end the leaf edge it lies on: two
  // segments meeting on one edge are joined into one line.
  const pts: number[] = [];
  const keys: number[] = [];
  const lw = Math.round((nx * cell) / leaf) + 1;
  const lh = Math.round((ny * cell) / leaf);
  const edgeKey = (px: number, py: number, vertical: boolean) => (Math.round(py / leaf) * lw + Math.round(px / leaf)) * 2 + (vertical ? 1 : 0);

  const pos = (val: number) => val > 0;
  // Where the curve crosses a leaf's edge: bisected a few times, then
  // placed by linear interpolation in what is left. Bisecting also tells
  // a root from a pole: towards a root the values either side shrink,
  // towards a pole (1/x − y = 0 at x = 0, which changes sign too) they
  // grow, and that is no curve.
  // Each edge is shared by two leaves: its crossing is worked out once and
  // kept (by the edge's key, for this frame) for the other.
  const cache = scratch.crossings(lw * (lh + 1) * 2);
  const stamp = scratch.stamp();
  const crossing = (key: number, x0: number, y0: number, x1: number, y1: number, va: number, vb: number): number[] | null => {
    if (cache.stamps[key] === stamp) {
      const px = cache.at[2 * key]!;
      return Number.isNaN(px) ? null : [px, cache.at[2 * key + 1]!];
    }
    cache.stamps[key] = stamp;
    const found = bisect(x0, y0, x1, y1, va, vb);
    cache.at[2 * key] = found ? found[0]! : NaN;
    cache.at[2 * key + 1] = found ? found[1]! : NaN;
    return found;
  };
  const bisect = (x0: number, y0: number, x1: number, y1: number, va: number, vb: number): number[] | null => {
    let a = 0;
    let b = 1;
    let fa = va;
    let fb = vb;
    // Three halvings: an eighth of a leaf, then the interpolation inside
    // it is exact to well under a pixel, and a pole's growth (eight
    // times) is already plain.
    for (let k = 0; k < 3; k++) {
      const m = (a + b) / 2;
      const fm = at(x0 + (x1 - x0) * m, y0 + (y1 - y0) * m);
      if (!Number.isFinite(fm)) return null;
      if (pos(fm) === pos(fa)) { a = m; fa = fm; } else { b = m; fb = fm; }
    }
    if (Math.abs(fa - fb) > Math.abs(va - vb)) return null;
    const t = a + ((b - a) * fa) / (fa - fb);
    return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
  };
  const segment = (a: number[] | null, ka: number, b: number[] | null, kb: number) => {
    if (!a || !b) return;
    pts.push(a[0]!, a[1]!, b[0]!, b[1]!);
    keys.push(ka, kb);
  };

  // The leaves drawn, by their place on the leaf grid.
  const done = scratch.done(lw * (lh + 1));
  const touched: number[] = [];
  // A leaf, its corner values clockwise from the top left (x0, y0).
  const leafCell = (x0: number, y0: number, d: number, tl: number, tr: number, br: number, bl: number) => {
    const id = Math.round(y0 / leaf) * lw + Math.round(x0 / leaf);
    if (!done[id]) { done[id] = 1; touched.push(id); }
    const x1 = x0 + d;
    const y1 = y0 + d;
    const ct = pos(tl) !== pos(tr);
    const cr = pos(tr) !== pos(br);
    const cb = pos(bl) !== pos(br);
    const cl = pos(tl) !== pos(bl);
    const kt = edgeKey(x0, y0, false);
    const kr = edgeKey(x1, y0, true);
    const kb = edgeKey(x0, y1, false);
    const kl = edgeKey(x0, y0, true);
    const top = ct ? crossing(kt, x0, y0, x1, y0, tl, tr) : null;
    const right = cr ? crossing(kr, x1, y0, x1, y1, tr, br) : null;
    const bottom = cb ? crossing(kb, x0, y1, x1, y1, bl, br) : null;
    const left = cl ? crossing(kl, x0, y0, x0, y1, tl, bl) : null;
    if (ct && cr && cb && cl) {
      // A saddle: the centre's sign says which corners are joined.
      if (pos(at(x0 + d / 2, y0 + d / 2)) === pos(tl)) { segment(top, kt, right, kr); segment(bottom, kb, left, kl); }
      else { segment(top, kt, left, kl); segment(right, kr, bottom, kb); }
      return;
    }
    const found: [number[] | null, number][] = [];
    if (ct) found.push([top, kt]);
    if (cr) found.push([right, kr]);
    if (cb) found.push([bottom, kb]);
    if (cl) found.push([left, kl]);
    if (found.length === 2) segment(found[0]![0], found[0]![1], found[1]![0], found[1]![1]);
  };
  const ok = Number.isFinite;
  const split = (x0: number, y0: number, d: number, tl: number, tr: number, br: number, bl: number) => {
    const finite = (ok(tl) ? 1 : 0) + (ok(tr) ? 1 : 0) + (ok(br) ? 1 : 0) + (ok(bl) ? 1 : 0);
    if (finite === 0) return;
    if (finite === 4) {
      // No sign change, and no corner exactly on the curve: nothing here.
      // (A zero corner splits on, or a curve that touches a grid line at
      // a lattice point, a circle's side at x = 3, would break in two.)
      const p = pos(tl);
      if (pos(tr) === p && pos(br) === p && pos(bl) === p && tl !== 0 && tr !== 0 && br !== 0 && bl !== 0) return;
      if (d <= leaf) { leafCell(x0, y0, d, tl, tr, br, bl); return; }
    } else if (d <= leaf) return;
    // Partly defined (the edge of a restriction, or of √'s domain): split
    // on, as the curve may run in the defined part.
    const m = d / 2;
    const t = at(x0 + m, y0);
    const r = at(x0 + d, y0 + m);
    const b = at(x0 + m, y0 + d);
    const l = at(x0, y0 + m);
    const c = at(x0 + m, y0 + m);
    split(x0, y0, m, tl, t, c, l);
    split(x0 + m, y0, m, t, tr, r, c);
    split(x0 + m, y0 + m, m, c, r, br, b);
    split(x0, y0 + m, m, l, c, b, bl);
  };
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * (nx + 1) + i;
      split(i * cell, j * cell, cell, grid[k]!, grid[k + 1]!, grid[k + nx + 2]!, grid[k + nx + 1]!);
    }
  }
  // A curve can poke a sliver into a cell whose corners all stayed on one
  // side (a circle just past a grid line): the line then stops at that
  // cell's edge. Each loose end's neighbour leaf across its edge is drawn
  // too, and so on until the line closes or truly ends (at the screen's
  // edge, a restriction, a pole). Rarely more than a few leaves.
  //
  // Segments are found by their ends' edges in two flat tables (the first
  // and second segment on each edge), kept between frames and wiped after
  // use: no maps or arrays made per segment, which is most of the cost
  // otherwise.
  const ends = scratch.ends(lw * (lh + 1) * 2);
  const used: number[] = [];
  let indexed = 0;
  const index = () => {
    for (; indexed < keys.length / 2; indexed++) {
      for (let e = 0; e < 2; e++) {
        const k = keys[2 * indexed + e]!;
        if (ends[2 * k]! < 0) { ends[2 * k] = indexed; used.push(k); } else if (ends[2 * k + 1]! < 0) ends[2 * k + 1] = indexed;
      }
    }
  };
  index();
  for (let round = 0; round < 64; round++) {
    const todo: number[] = [];
    for (let e = 0; e < keys.length; e++) {
      const k = keys[e]!;
      if (ends[2 * k + 1]! >= 0) continue;
      const at0 = k >> 1;
      const lx = at0 % lw;
      const ly = (at0 - lx) / lw;
      // The two leaves either side of the edge: left and right, or above and below.
      for (let side = 0; side < 2; side++) {
        const ax = k & 1 ? lx - 1 + side : lx;
        const ay = k & 1 ? ly : ly - 1 + side;
        const id = ay * lw + ax;
        if (ax >= 0 && ay >= 0 && ax < lw - 1 && ay < lh && !done[id]) { done[id] = 1; touched.push(id); todo.push(id); }
      }
    }
    if (todo.length === 0) break;
    for (const id of todo) {
      const lx = id % lw;
      const x0 = lx * leaf;
      const y0 = ((id - lx) / lw) * leaf;
      const tl = at(x0, y0);
      const tr = at(x0 + leaf, y0);
      const br = at(x0 + leaf, y0 + leaf);
      const bl = at(x0, y0 + leaf);
      if (ok(tl) && ok(tr) && ok(br) && ok(bl)) leafCell(x0, y0, leaf, tl, tr, br, bl);
    }
    index();
  }
  const lines = join(pts, keys, ends);
  for (const k of used) { ends[2 * k] = -1; ends[2 * k + 1] = -1; }
  for (const id of touched) done[id] = 0;
  return lines;
}

// The contour's tables, kept for the next frame (and the next plot): a
// frame draws one plot at a time, and each wipes what it wrote.
const scratch = (() => {
  let ends = new Int32Array(0);
  let done = new Uint8Array(0);
  // Crossings by edge, valid while their stamp is this contour's: no
  // wiping between contours, a new stamp each time.
  const crossings = { at: new Float64Array(0), stamps: new Int32Array(0) };
  let stamp = 0;
  return {
    crossings(n: number) {
      if (crossings.stamps.length < n) { crossings.at = new Float64Array(n * 2); crossings.stamps = new Int32Array(n); }
      return crossings;
    },
    stamp() {
      stamp = (stamp + 1) | 0;
      if (stamp === 0) { crossings.stamps.fill(0); stamp = 1; }
      return stamp;
    },
    ends(n: number) {
      if (ends.length < n * 2) { ends = new Int32Array(n * 2); ends.fill(-1); }
      return ends;
    },
    done(n: number) {
      if (done.length < n) done = new Uint8Array(n);
      return done;
    },
  };
})();

// Segments into lines: each end is matched with the other segment on the
// same leaf edge, so a circle comes out as one closed line (and a dashed
// one dashes evenly, with no seam at every cell).
function join(pts: number[], keys: number[], ends: Int32Array): Float64Array[] {
  const n = keys.length / 2;
  const seen = new Uint8Array(n);
  const out: Float64Array[] = [];
  const follow = (s0: number, key: number, into: number[]) => {
    let s = s0;
    let k = key;
    for (;;) {
      const a = ends[2 * k]!;
      const b = ends[2 * k + 1]!;
      const next = a !== s && a >= 0 && !seen[a] ? a : b !== s && b >= 0 && !seen[b] ? b : -1;
      if (next < 0) return;
      seen[next] = 1;
      // Its far end: the one not on edge k.
      const far = keys[2 * next] === k ? 1 : 0;
      into.push(pts[4 * next + 2 * far]!, pts[4 * next + 2 * far + 1]!);
      k = keys[2 * next + far]!;
      s = next;
    }
  };
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    seen[s] = 1;
    const fwd: number[] = [pts[4 * s]!, pts[4 * s + 1]!, pts[4 * s + 2]!, pts[4 * s + 3]!];
    follow(s, keys[2 * s + 1]!, fwd);
    const back: number[] = [];
    follow(s, keys[2 * s]!, back);
    const line = new Float64Array(back.length + fwd.length);
    // back runs away from the start: reversed, in pairs, before it.
    for (let k = 0; k < back.length; k += 2) {
      line[back.length - 2 - k] = back[k]!;
      line[back.length - 1 - k] = back[k + 1]!;
    }
    line.set(fwd, back.length);
    out.push(line);
  }
  return out;
}

const holds = (rel: Relation, v: number) => (rel === '<' ? v < 0 : rel === '<=' ? v <= 0 : rel === '>' ? v > 0 : rel === '>=' ? v >= 0 : false);

// The part of the screen where h(x, y) rel 0 holds, as rectangles
// [x, y, w, h, ...]: a strip `cell` pixels high for each row, tested
// every `stride` pixels along it, and where the answer changes between
// two tests the edge is found by bisection to half a pixel. So a strip
// costs a few dozen evaluations rather than one per pixel, and the
// shading meets its boundary line smoothly. A sliver narrower than the
// stride can be missed, as a contour misses a curve inside one cell.
export function region(h: Fn2, rel: Relation, v: View, s: Size, cell = 2, stride = 8): Float64Array {
  const out: number[] = [];
  const sy = yScaleOf(v);
  for (let py = 0; py < s.h; py += cell) {
    const y = v.cy - (py + cell / 2 - s.h / 2) / sy;
    const inAt = (px: number) => holds(rel, h(v.cx + (px - s.w / 2) / v.scale, y));
    let pa = 0;
    let a = inAt(0);
    let start = a ? 0 : -1;
    while (pa < s.w) {
      const pb = Math.min(s.w, pa + stride);
      const b = inAt(pb);
      if (b !== a) {
        // The edge between pa and pb, to within stride / 16.
        let lo = pa;
        let hi = pb;
        for (let k = 0; k < 4; k++) {
          const m = (lo + hi) / 2;
          if (inAt(m) === a) lo = m; else hi = m;
        }
        const edge = (lo + hi) / 2;
        if (b) start = edge;
        else { out.push(start, py, edge - start, cell); start = -1; }
      }
      pa = pb;
      a = b;
    }
    if (start >= 0) out.push(start, py, s.w - start, cell);
  }
  return Float64Array.from(out);
}

// ── What a frame draws ─────────────────────────────────────────────────

// One plot's shapes on screen, as both renderers draw them (the website's
// canvas, the apps' SVG): lines, dashed for a strict inequality; filled
// polygons and rectangles for the side an inequality holds on; dots.
export interface Shape {
  lines: Float64Array[];
  dashed: boolean;
  fills: Float64Array[];
  cells: Float64Array | null;
  dots: Float64Array | null;
}

// How finely: the apps' SVG costs more per shape than a canvas, so it asks
// for less. depth: a curve's refinement; cell and leaf: an implicit
// curve's grid, coarse and finest; shade and stride: a shaded region's
// strips and how far apart along them it is tested.
export interface Quality { depth: number; cell: number; leaf: number; shade: number; stride: number }
export const fine: Quality = { depth: 6, cell: 8, leaf: 2, shade: 2, stride: 8 };
export const coarse: Quality = { depth: 5, cell: 12, leaf: 3, shade: 3, stride: 12 };

export function shapeOf(p: Plot, v: View, s: Size, q: Quality = fine): Shape | null {
  const strict = (rel: Relation) => rel === '<' || rel === '>';
  switch (p.kind) {
    case 'curve': case 'fit': {
      const rel = p.kind === 'curve' ? p.rel : '=';
      const lines = sample(p.f, v, s, q.depth);
      const fills: Float64Array[] = [];
      if (rel !== '=') {
        // y < f(x): from the curve down to the bottom edge.
        const edge = rel === '<' || rel === '<=' ? s.h : 0;
        for (const r of lines) {
          const poly = new Float64Array(r.length + 4);
          poly.set(r);
          poly.set([r[r.length - 2]!, edge, r[0]!, edge], r.length);
          fills.push(poly);
        }
      }
      return { lines, dashed: strict(rel), fills, cells: null, dots: null };
    }
    case 'xcurve': {
      const lines = sampleSideways(p.g, v, s, q.depth);
      const fills: Float64Array[] = [];
      if (p.rel !== '=') {
        // x < g(y): from the curve to the left edge.
        const edge = p.rel === '<' || p.rel === '<=' ? 0 : s.w;
        for (const r of lines) {
          const poly = new Float64Array(r.length + 4);
          poly.set(r);
          poly.set([edge, r[r.length - 1]!, edge, r[1]!], r.length);
          fills.push(poly);
        }
      }
      return { lines, dashed: strict(p.rel), fills, cells: null, dots: null };
    }
    case 'implicit': {
      const lines = contour(p.h, v, s, q.cell, q.leaf);
      const cells = p.rel === '=' ? null : region(p.h, p.rel, v, s, q.shade, q.stride);
      return { lines, dashed: strict(p.rel), fills: [], cells, dots: null };
    }
    case 'point': {
      const a = toPx(v, s, p.x, p.y);
      return { lines: [], dashed: false, fills: [], cells: null, dots: Float64Array.of(a.px, a.py) };
    }
    case 'points': {
      const dots = new Float64Array(p.xs.length * 2);
      p.xs.forEach((x, k) => {
        const a = toPx(v, s, x, p.ys[k]!);
        dots[2 * k] = a.px;
        dots[2 * k + 1] = a.py;
      });
      return { lines: [], dashed: false, fills: [], cells: null, dots };
    }
    default: return null;
  }
}

// ── Points worth marking ───────────────────────────────────────────────

export type MarkKind = 'zero' | 'max' | 'min' | 'cross' | 'intercept';
// A point found on one curve, or where two cross, before it is known
// which lines of the list those are.
export interface Found { kind: MarkKind; x: number; y: number }
// A mark on the graph: and the lines it belongs to, as indexes into the
// plots it was found among (one line, or two for a crossing), so a mark
// tapped can follow its lines when they change and go when they go.
export interface Mark extends Found { lines: number[] }

// Where g changes sign on [a, b] and is continuous there: bisection to
// full precision. A sign change across a jump (1/x at 0) is not a zero.
function root(g: (x: number) => number, a: number, b: number): number | null {
  let ga = g(a);
  for (let k = 0; k < 80; k++) {
    const m = (a + b) / 2;
    const gm = g(m);
    if (!Number.isFinite(gm)) return null;
    if (gm === 0) return m;
    if (Math.sign(gm) === Math.sign(ga)) { a = m; ga = gm; } else b = m;
  }
  const x = (a + b) / 2;
  return Math.abs(g(x)) < 1e-6 * (1 + Math.abs(g(a)) + Math.abs(g(b))) ? x : null;
}

// Every x on [lo, hi] where g is zero, searched on n steps.
export function zerosOf(g: (x: number) => number, lo: number, hi: number, n = 400): number[] {
  const out: number[] = [];
  const h = (hi - lo) / n;
  let xa = lo;
  let ga = g(xa);
  for (let k = 1; k <= n; k++) {
    const xb = lo + k * h;
    const gb = g(xb);
    if (Number.isFinite(ga) && Number.isFinite(gb)) {
      if (ga === 0) out.push(xa);
      else if (Math.sign(ga) !== Math.sign(gb) && gb !== 0) {
        const r = root(g, xa, xb);
        if (r !== null) out.push(r);
      }
    }
    xa = xb;
    ga = gb;
  }
  if (Number.isFinite(ga) && ga === 0) out.push(xa);
  // A zero that touches (x² at 0) is found as a turning point instead;
  // the same zero found from two steps is kept once.
  return out.filter((x, i) => i === 0 || Math.abs(x - out[i - 1]!) > h / 2);
}

// Where g is zero on [lo, hi], touching zeros too: a line tangent to a
// circle meets it where g only touches 0, with no sign change to find.
export function meetsOf(g: (x: number) => number, lo: number, hi: number, n = 400): number[] {
  const out = zerosOf(g, lo, hi, n);
  const d = (hi - lo) * 1e-6;
  const slope = (x: number) => (g(x + d) - g(x - d)) / (2 * d);
  let typical = 0;
  for (let k = 0; k <= 20; k++) {
    const v = Math.abs(g(lo + ((hi - lo) * k) / 20));
    if (Number.isFinite(v)) typical = Math.max(typical, v);
  }
  for (const x of zerosOf(slope, lo, hi, n)) {
    const v = g(x);
    if (Number.isFinite(v) && Math.abs(v) <= 1e-7 * (1 + typical) && !out.some((o) => Math.abs(o - x) < (hi - lo) / n)) out.push(x);
  }
  return out.sort((a, b) => a - b);
}

// The marks for one curve on [lo, hi]: its zeros and turning points.
export function marksOf(f: (x: number) => number, lo: number, hi: number, n = 400): Found[] {
  const marks: Found[] = zerosOf(f, lo, hi, n).map((x) => ({ kind: 'zero', x, y: 0 }));
  // Turning points: where the slope changes sign. The slope is a central
  // difference at a step small for the view.
  const d = (hi - lo) * 1e-6;
  const slope = (x: number) => (f(x + d) - f(x - d)) / (2 * d);
  for (const x of zerosOf(slope, lo, hi, n)) {
    const y = f(x);
    if (!Number.isFinite(y)) continue;
    const left = f(x - (hi - lo) / n);
    const right = f(x + (hi - lo) / n);
    if (!Number.isFinite(left) || !Number.isFinite(right)) continue;
    // A flat line has no turning point; a slope's sign change across a
    // jump is not one either (checked by the sides).
    if (y > left && y > right) marks.push({ kind: 'max', x, y });
    else if (y < left && y < right) {
      marks.push({ kind: 'min', x, y });
      // A minimum on the axis (x² at 0) is a zero too.
      if (Math.abs(y) < 1e-9 && !marks.some((m) => m.kind === 'zero' && Math.abs(m.x - x) < 1e-6)) marks.push({ kind: 'zero', x, y: 0 });
    }
  }
  return marks;
}

// Where two curves cross on [lo, hi].
export function crossings(f: (x: number) => number, g: (x: number) => number, lo: number, hi: number, n = 400): Found[] {
  return zerosOf((x) => f(x) - g(x), lo, hi, n).map((x) => ({ kind: 'cross', x, y: f(x) }));
}

// Every mark in view: each curve's zeros, turning points and y-intercept,
// where an implicit curve or one on its side meets the axes, and where curves
// cross (a line through a circle, or tangent to one); the same point is
// kept once (for the lines it was found on first). Hidden lines are passed
// as empty. Each mark says which plots it belongs to.
export function allMarks(plots: readonly Plot[], v: View, s: Size): Mark[] {
  const lo = toGraph(v, s, 0, 0).x;
  const hi = toGraph(v, s, s.w, 0).x;
  const ylo = toGraph(v, s, 0, s.h).y;
  const yhi = toGraph(v, s, 0, 0).y;
  // Each kind of line with the index of its plot.
  const curves: { f: (x: number) => number; i: number }[] = [];
  const sides: { g: (y: number) => number; i: number }[] = [];
  const implicits: { h: Fn2; i: number }[] = [];
  plots.forEach((p, i) => {
    if (p.kind === 'curve' || p.kind === 'fit') curves.push({ f: p.f, i });
    if (p.kind === 'xcurve' && p.rel === '=') sides.push({ g: p.g, i });
    if (p.kind === 'implicit' && p.rel === '=') implicits.push({ h: p.h, i });
  });
  const marks: Mark[] = [];
  const add = (lines: number[]) => (m: Found) => { marks.push({ ...m, lines }); };
  const at = (kind: MarkKind, lines: number[]) => (x: number, y: number) => { marks.push({ kind, x, y, lines }); };
  for (const { f, i } of curves) {
    marksOf(f, lo, hi).forEach(add([i]));
    // Where it crosses the y-axis, when that is in view.
    const y0 = f(0);
    if (lo <= 0 && hi >= 0 && Number.isFinite(y0)) at('intercept', [i])(0, y0);
  }
  for (let a = 0; a < curves.length; a++) {
    for (let b = a + 1; b < curves.length; b++) crossings(curves[a]!.f, curves[b]!.f, lo, hi).forEach(add([curves[a]!.i, curves[b]!.i]));
  }
  for (const { g, i } of sides) {
    for (const y of zerosOf(g, ylo, yhi)) at('intercept', [i])(0, y);
    const x0 = g(0);
    if (Number.isFinite(x0) && x0 >= lo && x0 <= hi) at('intercept', [i])(x0, 0);
    for (const c of curves) for (const x of zerosOf((x) => x - g(c.f(x)), lo, hi)) at('cross', [c.i, i])(x, c.f(x));
  }
  for (const { h, i } of implicits) {
    for (const x of meetsOf((x) => h(x, 0), lo, hi)) at('intercept', [i])(x, 0);
    for (const y of meetsOf((y) => h(0, y), ylo, yhi)) at('intercept', [i])(0, y);
    for (const c of curves) for (const x of meetsOf((x) => h(x, c.f(x)), lo, hi)) at('cross', [c.i, i])(x, c.f(x));
  }
  // Two pixels each way: one mark for what is one spot on screen.
  const tx = 2 / v.scale;
  const ty = 2 / yScaleOf(v);
  return marks.filter((m, i) => Number.isFinite(m.y) && !marks.slice(0, i).some((o) => Math.abs(o.x - m.x) < tx && Math.abs(o.y - m.y) < ty));
}

// What a tap found: a mark (its kind), or a point along one line ('on');
// lines, the plots it belongs to, as indexes; dot, for a table's point or a
// point line, which of its dots.
export interface Hit { x: number; y: number; kind: MarkKind | 'on'; lines: number[]; dot?: number }

// A tap: the nearest mark within reach, else the nearest point of a shown
// plot: a curve at the tap's x, a table's dot, or (given the shapes last
// drawn) the nearest point along any other line. Reach is in pixels.
export function pick(plots: readonly Plot[], marks: readonly Mark[], v: View, s: Size, px: number, py: number, reach = 24,
  shapes?: readonly (Shape | null)[]): Hit | null {
  let best: (Hit & { d: number }) | null = null;
  const offer = (hit: Hit, d: number) => {
    if (d <= reach && (!best || d < best.d)) best = { ...hit, d };
  };
  for (const m of marks) {
    const p = toPx(v, s, m.x, m.y);
    offer({ x: m.x, y: m.y, kind: m.kind, lines: m.lines }, Math.hypot(p.px - px, p.py - py));
  }
  if (!best) {
    const { x } = toGraph(v, s, px, py);
    plots.forEach((p, i) => {
      if (p.kind === 'curve' || p.kind === 'fit') {
        const y = p.f(x);
        if (Number.isFinite(y)) offer({ x, y, kind: 'on', lines: [i] }, Math.abs(toPx(v, s, x, y).py - py));
        return;
      }
      // A table's dot or a point is exact; a point along a line is as drawn.
      if (p.kind === 'points') p.xs.forEach((xv, k) => { const q = toPx(v, s, xv, p.ys[k]!); offer({ x: xv, y: p.ys[k]!, kind: 'on', lines: [i], dot: k }, Math.hypot(q.px - px, q.py - py)); });
      if (p.kind === 'point') { const q = toPx(v, s, p.x, p.y); offer({ x: p.x, y: p.y, kind: 'on', lines: [i], dot: 0 }, Math.hypot(q.px - px, q.py - py)); }
      for (const r of shapes?.[i]?.lines ?? []) {
        for (let k = 0; k < r.length; k += 2) {
          const d = Math.hypot(r[k]! - px, r[k + 1]! - py);
          if (d <= reach && (!best || d < best.d)) {
            const g = toGraph(v, s, r[k]!, r[k + 1]!);
            best = { x: g.x, y: g.y, kind: 'on', lines: [i], d };
          }
        }
      }
    });
  }
  if (!best) return null;
  const { d: _d, ...hit } = best as Hit & { d: number };
  return hit;
}

// ── The point tapped, as its lines change ──────────────────────────────

// A point tapped and shown with its coordinates: what pick found, its
// lines named by their ids (which outlive a line's place in the list and
// are never used again once it is removed).
export interface Tapped { x: number; y: number; kind: MarkKind | 'on'; ids: number[]; dot?: number }

export function tappedOf(hit: Hit, lines: readonly GraphLine[]): Tapped | null {
  const ids = hit.lines.map((i) => lines[i]?.id);
  if (ids.some((id) => id === undefined)) return null;
  return { x: hit.x, y: hit.y, kind: hit.kind, ids: ids as number[], dot: hit.dot };
}

// The point tapped after the list changed (a line edited, removed or
// hidden, a slider moved): where it now is, or null when it has gone.
// plots are the list's shown plots, a hidden line's empty. A point goes
// with any of its lines; a mark becomes the same kind of mark on the same
// lines nearest where it was (y = x² − 4 edited to x² − 9 moves its zero
// at 2 to 3), and goes when there is none in view; a point along a line
// stays at its x on a curve (its y worked again), at its y on a curve on
// its side, on the nearest point of an implicit curve, and a table's dot
// follows its row's numbers.
export function follow(t: Tapped, lines: readonly GraphLine[], plots: readonly Plot[], v: View, s: Size): Tapped | null {
  const idx = t.ids.map((id) => lines.findIndex((l) => l.id === id));
  if (idx.some((i) => i < 0)) return null;
  const own = idx.map((i) => plots[i] ?? { kind: 'empty' as const });
  const moved = (x: number, y: number): Tapped | null => (Number.isFinite(x) && Number.isFinite(y) ? { ...t, x, y } : null);
  if (t.kind === 'on') {
    const p = own[0]!;
    switch (p.kind) {
      case 'curve': case 'fit': return moved(t.x, p.f(t.x));
      case 'xcurve': return moved(p.g(t.y), t.y);
      case 'point': return moved(p.x, p.y);
      case 'points': {
        const k = t.dot;
        return k !== undefined && k < p.xs.length ? moved(p.xs[k]!, p.ys[k]!) : null;
      }
      case 'implicit': {
        const q = onCurve(p.h, t.x, t.y, 1 / Math.max(v.scale, yScaleOf(v)));
        return q ? moved(q.x, q.y) : null;
      }
      default: return null;
    }
  }
  // A mark: found again among its own lines alone (one or two plots, so
  // quick enough to run on every step of a slider being dragged).
  let best: Mark | null = null;
  let d = Infinity;
  for (const m of allMarks(own, v, s)) {
    if (m.kind !== t.kind || m.lines.length !== own.length) continue;
    const dm = Math.hypot(m.x - t.x, m.y - t.y);
    if (dm < d) { best = m; d = dm; }
  }
  return best ? moved(best.x, best.y) : null;
}

// The point of h(x, y) = 0 nearest (x, y): Newton's steps along the
// gradient, worked by central differences; px, one pixel in graph units,
// is how close counts as on it. null when it does not settle within a few
// steps (the curve has gone from there, or h has no value near it). It may
// settle far from where it started: a circle shrunk by its slider takes
// the point with it.
function onCurve(h: Fn2, x: number, y: number, px: number): { x: number; y: number } | null {
  for (let k = 0; k < 12; k++) {
    const v = h(x, y);
    if (!Number.isFinite(v)) return null;
    const e = 1e-7 * (1 + Math.abs(x) + Math.abs(y));
    const gx = (h(x + e, y) - h(x - e, y)) / (2 * e);
    const gy = (h(x, y + e) - h(x, y - e)) / (2 * e);
    const g2 = gx * gx + gy * gy;
    if (!Number.isFinite(g2) || g2 === 0) return v === 0 ? { x, y } : null;
    const step = v / g2;
    x -= step * gx;
    y -= step * gy;
    // Settled: the last step under a hundredth of a pixel.
    if (Math.abs(step) * Math.sqrt(g2) < px / 100) return { x, y };
  }
  return null;
}

// A point's coordinates as the label shows them: four significant figures.
export function coords(x: number, y: number): string {
  const f = (n: number) => {
    if (Math.abs(n) < 1e-10) return '0';
    const s = Number(n.toPrecision(4));
    return Math.abs(s) >= 1e6 || Math.abs(s) < 1e-4 ? s.toExponential(2) : String(s);
  };
  return `(${f(x)}, ${f(y)})`;
}
