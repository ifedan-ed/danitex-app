// Copied from web/src/complabs/databases/sql.ts; keep the two in step.
// The databases lab's SQL: a small engine for exactly the SQL the WAEC and
// NECO syllabuses teach, run on the lab's own database (db.ts). It is pure
// TypeScript, synchronous, and fetches nothing, so the same file runs the
// website's lab and the phone app's (where a 650 KB SQLite in a web view
// would have to come over the network first), and a task's conditions can
// run a learner's query every time the checklist is drawn.
//
// What it takes: SELECT [DISTINCT] columns, *, Table.* or expressions with
// AS; FROM one table, several with commas, or INNER JOIN … ON; WHERE with
// = <> != < > <= >=, AND, OR, NOT, BETWEEN, IN, LIKE, IS NULL, + - * / and
// ||; COUNT, SUM, AVG, MIN and MAX, with GROUP BY; ORDER BY with ASC and
// DESC, by a column, an alias or a position; LIMIT. Anything else is refused
// with what it is, in plain words.
//
// It answers as SQLite does (sql.test.ts runs every task's query and a
// corpus of others in both, through sql.js, and compares): text compared
// with capitals mattering, LIKE without; NULL first when sorting up;
// numbers before text; SQLite's type affinity, so Age = '15' finds 15; a
// whole number divided by a whole number gives a whole number; a "double
// quoted" name that is no column is read as text. Where SQLite would answer
// a mistake (a column neither grouped nor counted takes a value from any
// row of its group), this engine refuses it and says why, because a
// learner should not be given a plausible wrong answer.

import { fieldIndex, same, tableOf, type Cell, type DataType, type Db, type Table } from './db';

export class SqlError extends Error {}
const fail = (msg: string): never => { throw new SqlError(msg); };

// ------------------------------------------------------------------ tokens

type TokKind = 'word' | 'name' | 'str' | 'num' | 'op' | 'end';
interface Tok { k: TokKind; v: string; at: number; end: number; dq?: boolean }

const OPS = ['<=', '>=', '<>', '!=', '==', '||', '=', '<', '>', '+', '-', '*', '/', '(', ')', ',', '.', ';', '%'];

function tokens(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i] as string;
    if (/\s/.test(c)) { i++; continue; }
    if (src.startsWith('--', i)) { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (src.startsWith('/*', i)) { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; continue; }
    const at = i;
    if (c === "'") {
      let v = ''; i++;
      for (;;) {
        if (i >= src.length) fail('A text value is not closed: every \' needs a \' after the text.');
        if (src[i] === "'") { if (src[i + 1] === "'") { v += "'"; i += 2; continue; } i++; break; }
        v += src[i++];
      }
      out.push({ k: 'str', v, at, end: i });
      continue;
    }
    if (c === '"' || c === '[' || c === '`') {
      const close = c === '[' ? ']' : c;
      const e = src.indexOf(close, i + 1);
      if (e < 0) fail(`A name in ${c}${close} is not closed.`);
      out.push({ k: 'name', v: src.slice(i + 1, e), at, end: e + 1, dq: c === '"' });
      i = e + 1;
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(src.slice(i)) as RegExpExecArray;
      i += m[0].length;
      if (/^[A-Za-z_]/.test(src[i] ?? '')) fail(`“${m[0]}${src.slice(i).match(/^\w+/)?.[0]}” is neither a number nor a name. A text value goes in single quotes: '${m[0]}${src.slice(i).match(/^\w+/)?.[0]}'.`);
      out.push({ k: 'num', v: m[0], at, end: i });
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i)) as RegExpExecArray;
      i += m[0].length;
      out.push({ k: 'word', v: m[0], at, end: i });
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) fail(`“${c}” has no meaning in SQL here.`);
    i += (op as string).length;
    out.push({ k: 'op', v: op as string, at, end: i });
  }
  out.push({ k: 'end', v: '', at: src.length, end: src.length });
  return out;
}

// Words that are SQL's own and cannot be a bare table or column name.
const KEYWORDS = new Set(['SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'ORDER', 'BY', 'GROUP', 'HAVING', 'ASC', 'DESC', 'AS', 'DISTINCT', 'ALL', 'LIKE',
  'BETWEEN', 'IN', 'IS', 'NULL', 'JOIN', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'OUTER', 'CROSS', 'NATURAL', 'ON', 'USING', 'LIMIT', 'OFFSET', 'UNION', 'EXCEPT', 'INTERSECT',
  'TRUE', 'FALSE', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'EXISTS', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'DROP', 'ALTER', 'INTO', 'VALUES', 'SET', 'WITH', 'TOP']);
// What each statement that is not a SELECT does, to say why it is not a query.
const CHANGES: Record<string, string> = {
  INSERT: 'INSERT adds records', UPDATE: 'UPDATE changes records', DELETE: 'DELETE removes records',
  CREATE: 'CREATE makes a table', DROP: 'DROP deletes a table', ALTER: 'ALTER changes a table\'s design',
};

// ------------------------------------------------------------------ the tree

type Agg = 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX';
export type Expr =
  | { k: 'lit'; v: Cell; real?: boolean }
  | { k: 'col'; table: string | null; name: string; dq: boolean; at: number }
  | { k: 'ref'; s: number; f: number; type: DataType }
  | { k: 'neg'; e: Expr }
  | { k: 'not'; e: Expr }
  | { k: 'bin'; op: string; a: Expr; b: Expr }
  | { k: 'like'; e: Expr; pat: Expr; not: boolean }
  | { k: 'between'; e: Expr; lo: Expr; hi: Expr; not: boolean }
  | { k: 'in'; e: Expr; list: Expr[]; not: boolean }
  | { k: 'null'; e: Expr; not: boolean }
  | { k: 'agg'; fn: Agg; arg: Expr | null; distinct: boolean };

interface Item { star: true; table: string | null }
interface ExprItem { star: false; e: Expr; alias: string | null; text: string }
interface Source { table: string; alias: string }
interface Select {
  distinct: boolean;
  items: (Item | ExprItem)[];
  from: Source[];
  on: Expr[];
  where: Expr | null;
  group: Expr[];
  order: { e: Expr; desc: boolean }[];
  limit: number | null;
}

class Parser {
  i = 0;
  constructor(readonly toks: Tok[], readonly src: string) {}
  get t(): Tok { return this.toks[this.i] as Tok; }
  word(w: string, at = 0): boolean { const t = this.toks[this.i + at]; return t?.k === 'word' && t.v.toUpperCase() === w; }
  op(o: string): boolean { return this.t.k === 'op' && this.t.v === o; }
  take(w: string): boolean { if (this.word(w)) { this.i++; return true; } return false; }
  takeOp(o: string): boolean { if (this.op(o)) { this.i++; return true; } return false; }
  need(w: string, why: string) { if (!this.take(w)) fail(why); }
  needOp(o: string, why: string) { if (!this.takeOp(o)) fail(why); }
  near(): string { return this.t.k === 'end' ? 'the end of the query' : `“${this.src.slice(this.t.at, this.t.end)}”`; }

  // A table's or a column's name: a plain word that is not SQL's own, or a name in [ ] or " ".
  name(what: string): { v: string; dq: boolean; at: number } {
    const t = this.t;
    if (t.k === 'name') { this.i++; return { v: t.v, dq: Boolean(t.dq), at: t.at }; }
    if (t.k === 'word' && !KEYWORDS.has(t.v.toUpperCase())) { this.i++; return { v: t.v, dq: false, at: t.at }; }
    return fail(`A ${what} was expected at ${this.near()}.${t.k === 'word' ? ` ${t.v.toUpperCase()} is a word of SQL's own; a name that is one goes in square brackets: [${t.v}].` : ''}`);
  }

  select(): Select {
    const first = this.t;
    if (first.k === 'word' && CHANGES[first.v.toUpperCase()]) {
      fail(`${CHANGES[first.v.toUpperCase()]}. A query here only reads: it begins with SELECT. Records are entered in a datasheet or a form, and tables are made in Design view.`);
    }
    if (first.k === 'end') fail('There is no query yet: type one, beginning with SELECT.');
    this.need('SELECT', `A query begins with SELECT, not ${this.near()}.`);
    const s: Select = { distinct: false, items: [], from: [], on: [], where: null, group: [], order: [], limit: null };
    if (this.take('DISTINCT')) s.distinct = true; else this.take('ALL');
    do s.items.push(this.item()); while (this.takeOp(','));
    if (this.word('FROM')) this.i++;
    else fail(this.t.k === 'end' ? 'Say which table the records come from: FROM and the table\'s name.' : `Between the columns and FROM, ${this.near()} is out of place. Columns are separated by commas.`);
    s.from.push(this.source());
    for (;;) {
      if (this.takeOp(',')) { s.from.push(this.source()); continue; }
      if (this.word('LEFT') || this.word('RIGHT') || this.word('FULL') || this.word('OUTER') || this.word('CROSS') || this.word('NATURAL')) {
        fail(`${this.t.v.toUpperCase()} joins are not in this lab: an INNER JOIN … ON, or the tables after FROM with a WHERE that matches their keys.`);
      }
      if (this.take('INNER') || this.word('JOIN')) {
        this.need('JOIN', 'INNER is followed by JOIN.');
        s.from.push(this.source());
        this.need('ON', `A JOIN needs ON and the fields that match, as ON Students.Class = Classes.ClassCode.`);
        s.on.push(this.expr());
        continue;
      }
      break;
    }
    if (this.take('WHERE')) s.where = this.expr();
    if (this.take('GROUP')) { this.need('BY', 'GROUP is followed by BY.'); do s.group.push(this.expr()); while (this.takeOp(',')); }
    if (this.word('HAVING')) fail('HAVING is not in this lab. A WHERE chooses the records before they are grouped.');
    if (this.take('ORDER')) {
      this.need('BY', 'ORDER is followed by BY.');
      do {
        const e = this.expr();
        const desc = this.take('DESC') ? true : (this.take('ASC'), false);
        s.order.push({ e, desc });
      } while (this.takeOp(','));
    }
    if (this.take('LIMIT')) {
      const t = this.t;
      if (t.k !== 'num' || !/^\d+$/.test(t.v)) fail('LIMIT is followed by a whole number: how many records to show.');
      s.limit = Number(t.v); this.i++;
    }
    while (this.takeOp(';')) { /* the semicolon that ends a statement */ }
    if (this.t.k !== 'end') {
      if (this.word('SELECT')) fail('Run one query at a time: one SELECT.');
      if (this.word('UNION') || this.word('EXCEPT') || this.word('INTERSECT')) fail(`${this.t.v.toUpperCase()} is not in this lab: one SELECT at a time.`);
      if (this.word('WHERE') || this.word('ORDER') || this.word('GROUP')) fail(`${this.t.v.toUpperCase()} is in the wrong place. The order is SELECT, FROM, WHERE, GROUP BY, ORDER BY.`);
      fail(`The query should have ended before ${this.near()}. Check the commas between columns, and that text values are in single quotes.`);
    }
    return s;
  }

  item(): Item | ExprItem {
    if (this.takeOp('*')) return { star: true, table: null };
    if ((this.t.k === 'word' || this.t.k === 'name') && this.toks[this.i + 1]?.v === '.' && this.toks[this.i + 2]?.v === '*') {
      const t = this.name('table');
      this.i += 2;
      return { star: true, table: t.v };
    }
    const from = this.t.at;
    const e = this.expr();
    const text = this.src.slice(from, (this.toks[this.i - 1] as Tok).end);
    let alias: string | null = null;
    if (this.take('AS')) alias = this.t.k === 'str' ? (this.i++, (this.toks[this.i - 1] as Tok).v) : this.name('name after AS').v;
    else if (this.t.k === 'name' || (this.t.k === 'word' && !KEYWORDS.has(this.t.v.toUpperCase()))) alias = this.name('name').v;
    return { star: false, e, alias, text };
  }

  source(): Source {
    if (this.takeOp('(')) fail('A query inside a query is not in this lab: name a table after FROM.');
    const t = this.name('table\'s name');
    let alias = t.v;
    if (this.take('AS')) alias = this.name('name after AS').v;
    else if (this.t.k === 'name' || (this.t.k === 'word' && !KEYWORDS.has(this.t.v.toUpperCase()))) alias = this.name('name').v;
    return { table: t.v, alias };
  }

  expr(): Expr {
    let a = this.and();
    while (this.take('OR')) a = { k: 'bin', op: 'OR', a, b: this.and() };
    return a;
  }
  and(): Expr {
    let a = this.not();
    while (this.take('AND')) a = { k: 'bin', op: 'AND', a, b: this.not() };
    return a;
  }
  not(): Expr {
    if (this.take('NOT')) return { k: 'not', e: this.not() };
    return this.compare();
  }
  compare(): Expr {
    let a = this.add();
    for (;;) {
      const t = this.t;
      if (t.k === 'op' && ['=', '==', '<>', '!=', '<', '>', '<=', '>='].includes(t.v)) {
        this.i++;
        const op = t.v === '==' ? '=' : t.v === '!=' ? '<>' : t.v;
        a = { k: 'bin', op, a, b: this.add() };
        continue;
      }
      if (this.word('IS')) {
        this.i++;
        const not = this.take('NOT');
        if (!this.take('NULL')) fail('IS is followed by NULL or NOT NULL here. To compare with a value, use =.');
        a = { k: 'null', e: a, not };
        continue;
      }
      const not = this.word('NOT') && (this.word('LIKE', 1) || this.word('BETWEEN', 1) || this.word('IN', 1));
      if (not) this.i++;
      if (this.take('LIKE')) { a = { k: 'like', e: a, pat: this.add(), not }; continue; }
      if (this.take('BETWEEN')) {
        const lo = this.add();
        this.need('AND', 'BETWEEN takes two values joined by AND: BETWEEN 50 AND 70.');
        a = { k: 'between', e: a, lo, hi: this.add(), not };
        continue;
      }
      if (this.take('IN')) {
        this.needOp('(', 'IN is followed by a list in brackets: IN (\'SS1\', \'SS2\').');
        if (this.word('SELECT')) fail('A query inside a query is not in this lab: list the values in the brackets.');
        const list: Expr[] = [];
        if (!this.op(')')) do list.push(this.add()); while (this.takeOp(','));
        this.needOp(')', 'The list after IN is not closed with ).');
        a = { k: 'in', e: a, list, not };
        continue;
      }
      return a;
    }
  }
  add(): Expr {
    let a = this.mul();
    for (;;) {
      if (this.op('+') || this.op('-')) { const op = this.t.v; this.i++; a = { k: 'bin', op, a, b: this.mul() }; continue; }
      return a;
    }
  }
  mul(): Expr {
    let a = this.cat();
    for (;;) {
      if (this.op('%')) fail('% is not in this lab\'s SQL. (In LIKE, % goes inside the quotes: LIKE \'A%\'.)');
      if (this.op('*') || this.op('/')) { const op = this.t.v; this.i++; a = { k: 'bin', op, a, b: this.cat() }; continue; }
      return a;
    }
  }
  cat(): Expr {
    let a = this.unary();
    while (this.takeOp('||')) a = { k: 'bin', op: '||', a, b: this.unary() };
    return a;
  }
  unary(): Expr {
    if (this.takeOp('-')) return { k: 'neg', e: this.unary() };
    if (this.takeOp('+')) return this.unary();
    return this.atom();
  }
  atom(): Expr {
    const t = this.t;
    if (t.k === 'num') { this.i++; return { k: 'lit', v: Number(t.v), real: /[.eE]/.test(t.v) }; }
    if (t.k === 'str') { this.i++; return { k: 'lit', v: t.v }; }
    if (this.takeOp('(')) {
      if (this.word('SELECT')) fail('A query inside a query is not in this lab.');
      const e = this.expr();
      this.needOp(')', `A bracket is not closed: ) was expected at ${this.near()}.`);
      return e;
    }
    if (this.take('NULL')) return { k: 'lit', v: null };
    if (this.take('TRUE')) return { k: 'lit', v: 1 };
    if (this.take('FALSE')) return { k: 'lit', v: 0 };
    if (t.k === 'word' && this.toks[this.i + 1]?.v === '(') return this.call();
    if (t.k === 'op' && t.v === '*') fail('* stands for every column, straight after SELECT, or in COUNT(*).');
    if (t.k === 'end') fail('The query stops before it is finished: a value or a column is missing at the end.');
    if (t.k === 'word' && KEYWORDS.has(t.v.toUpperCase())) {
      fail(`${t.v.toUpperCase()} is out of place here: a column or a value was expected.${this.word('FROM') ? ' Is there a comma after the last column? There should not be.' : ''}`);
    }
    const n = this.name('column');
    if (this.takeOp('.')) {
      const f = this.name('column');
      return { k: 'col', table: n.v, name: f.v, dq: f.dq, at: n.at };
    }
    return { k: 'col', table: null, name: n.v, dq: n.dq, at: n.at };
  }
  call(): Expr {
    const fn = this.t.v.toUpperCase();
    this.i += 2;
    if (!['COUNT', 'SUM', 'AVG', 'MIN', 'MAX'].includes(fn)) {
      fail(`${fn} is not a function in this lab. The ones taught are COUNT, SUM, AVG, MIN and MAX.`);
    }
    if (fn === 'COUNT' && this.takeOp('*')) {
      this.needOp(')', 'COUNT(*) has nothing else in its brackets.');
      return { k: 'agg', fn: 'COUNT', arg: null, distinct: false };
    }
    const distinct = this.take('DISTINCT');
    if (this.op(')')) fail(`${fn} needs a column in its brackets: ${fn}(Score).`);
    const arg = this.expr();
    if (this.op(',')) fail(`${fn} takes one column, not a list.`);
    this.needOp(')', `The brackets of ${fn}( are not closed.`);
    return { k: 'agg', fn: fn as Agg, arg, distinct };
  }
}

// ------------------------------------------------------------------ values as SQLite has them

// Which type a value has in SQLite's eyes, from where it came: REAL for
// Currency and Double, INTEGER for the other numbers, TEXT for text and dates.
type Kind = 'int' | 'real' | 'text' | 'any';
const kindOfType = (t: DataType, real: boolean): Kind => t === 'text' || t === 'date' ? 'text' : real ? 'real' : 'int';

const isNum = (v: Cell): v is number => typeof v === 'number';
// A text that is a well-formed number becomes that number (SQLite's NUMERIC affinity).
function numeric(v: Cell): Cell {
  if (typeof v !== 'string') return v;
  const s = v.trim();
  return /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s) ? Number(s) : v;
}
// A text in arithmetic: its leading number, or 0.
function asNumber(v: Cell): number | null {
  if (v === null) return null;
  if (typeof v === 'number') return v;
  const m = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(v);
  return m ? Number(m[0]) : 0;
}
// A number as SQLite writes it as text: a REAL that is whole keeps ".0".
function asText(v: Cell, kind: Kind): string | null {
  if (v === null) return null;
  if (typeof v === 'string') return v;
  if (kind === 'real' && Number.isInteger(v)) return `${v}.0`;
  return String(Number(v.toPrecision(15)));
}
// SQLite's order of values: NULL, then numbers, then text by its characters' codes.
export function compare(a: Cell, b: Cell): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? -1 : 1;
  if (isNum(a) && isNum(b)) return a < b ? -1 : a > b ? 1 : 0;
  if (isNum(a)) return -1;
  if (isNum(b)) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}
const truth = (v: Cell): boolean | null => (v === null ? null : (asNumber(v) as number) !== 0);
const bool = (b: boolean | null): Cell => (b === null ? null : b ? 1 : 0);

// ------------------------------------------------------------------ binding names to columns

interface Scope { db: Db; sources: { alias: string; table: Table }[] }

// Each column named in the query as the table and field it is, or the text
// it stands for when it was a "double quoted" name that is no column.
function bind(e: Expr, sc: Scope, aggOk: boolean, where: string): Expr {
  const b = (x: Expr, ok = aggOk) => bind(x, sc, ok, where);
  switch (e.k) {
    case 'col': {
      const hits: { s: number; f: number }[] = [];
      sc.sources.forEach((src, s) => {
        if (e.table !== null && !same(src.alias, e.table)) return;
        const f = fieldIndex(src.table, e.name);
        if (f >= 0) hits.push({ s, f });
      });
      if (e.table !== null && !sc.sources.some((src) => same(src.alias, e.table as string))) {
        const t = tableOf(sc.db, e.table);
        fail(t ? `${e.table}.${e.name} names the table ${t.name}, which is not after FROM in this query.` : `There is no table called ${e.table}. The tables here: ${tableList(sc.db)}.`);
      }
      if (hits.length > 1) fail(`${e.name} is a field of more than one table here: say which, as ${sc.sources[(hits[0] as { s: number }).s]?.alias}.${e.name}.`);
      const hit = hits[0];
      if (!hit) {
        if (e.dq && e.table === null) return { k: 'lit', v: e.name };
        const t = e.table ? sc.sources.find((x) => same(x.alias, e.table as string))?.table : null;
        const fields = (t ? [t] : sc.sources.map((x) => x.table)).flatMap((x) => x.fields.map((f) => f.name));
        fail(`There is no field called ${e.name}${t ? ` in ${t.name}` : ''}. The fields: ${fields.join(', ')}. If ${e.name} is a value, not a field, put it in single quotes: '${e.name}'.`);
      }
      const h = hit as { s: number; f: number };
      const f = sc.sources[h.s]?.table.fields[h.f];
      return { k: 'ref', s: h.s, f: h.f, type: f?.type as DataType };
    }
    case 'agg':
      if (!aggOk) fail(`${e.fn} cannot go in ${where}: ${where === 'WHERE' ? 'WHERE tests one record at a time, and ' : ''}${e.fn} works on a whole group of records. To choose records, test their fields in WHERE; to total them, put ${e.fn} after SELECT.`);
      return { ...e, arg: e.arg ? b(e.arg, false) : null };
    case 'neg': case 'not': return { ...e, e: b(e.e) };
    case 'bin': return { ...e, a: b(e.a), b: b(e.b) };
    case 'like': return { ...e, e: b(e.e), pat: b(e.pat) };
    case 'between': return { ...e, e: b(e.e), lo: b(e.lo), hi: b(e.hi) };
    case 'in': return { ...e, e: b(e.e), list: e.list.map((x) => b(x)) };
    case 'null': return { ...e, e: b(e.e) };
    default: return e;
  }
}
const tableList = (db: Db) => db.tables.map((t) => t.name).join(', ') || 'none yet';

const hasAgg = (e: Expr): boolean => {
  switch (e.k) {
    case 'agg': return true;
    case 'neg': case 'not': case 'null': return hasAgg(e.e);
    case 'bin': return hasAgg(e.a) || hasAgg(e.b);
    case 'like': return hasAgg(e.e) || hasAgg(e.pat);
    case 'between': return hasAgg(e.e) || hasAgg(e.lo) || hasAgg(e.hi);
    case 'in': return hasAgg(e.e) || e.list.some(hasAgg);
    default: return false;
  }
};
// The columns used outside COUNT, SUM, AVG, MIN and MAX.
function bare(e: Expr, out: { s: number; f: number }[] = []): { s: number; f: number }[] {
  switch (e.k) {
    case 'ref': out.push(e); break;
    case 'neg': case 'not': case 'null': bare(e.e, out); break;
    case 'bin': bare(e.a, out); bare(e.b, out); break;
    case 'like': bare(e.e, out); bare(e.pat, out); break;
    case 'between': bare(e.e, out); bare(e.lo, out); bare(e.hi, out); break;
    case 'in': bare(e.e, out); e.list.forEach((x) => bare(x, out)); break;
    default: break;
  }
  return out;
}

// SQLite's affinity: a column has its type's; any other expression none.
type Aff = 'num' | 'text' | 'none';
const affinity = (e: Expr): Aff => (e.k === 'ref' ? (e.type === 'text' || e.type === 'date' ? 'text' : 'num') : 'none');

// The kind of value an expression gives, for division and for writing numbers as text.
function kind(e: Expr, sc: Scope): Kind {
  switch (e.k) {
    case 'lit': return e.v === null ? 'any' : typeof e.v === 'string' ? 'text' : e.real ? 'real' : 'int';
    case 'ref': {
      const f = sc.sources[e.s]?.table.fields[e.f];
      return kindOfType(e.type, e.type === 'currency' || (e.type === 'number' && f?.num === 'double'));
    }
    case 'neg': return kind(e.e, sc);
    case 'bin':
      if (['+', '-', '*', '/'].includes(e.op)) { const a = kind(e.a, sc); const b = kind(e.b, sc); return a === 'int' && b === 'int' ? 'int' : 'real'; }
      return e.op === '||' ? 'text' : 'int';
    case 'agg':
      if (e.fn === 'COUNT') return 'int';
      if (e.fn === 'AVG') return 'real';
      return e.arg ? kind(e.arg, sc) : 'int';
    default: return 'int';
  }
}

// Both sides of a comparison as SQLite compares them, after affinity.
function sides(a: Expr, b: Expr, x: Cell, y: Cell): [Cell, Cell] {
  const fa = affinity(a); const fb = affinity(b);
  if (fa === 'num' && fb !== 'num') return [x, numeric(y)];
  if (fb === 'num' && fa !== 'num') return [numeric(x), y];
  if (fa === 'text' && fb === 'none') return [x, asText(y, 'int')];
  if (fb === 'text' && fa === 'none') return [asText(x, 'int'), y];
  return [x, y];
}

// LIKE: % any run of characters, _ one; capitals do not matter (for A to Z).
function like(text: string, pat: string): boolean {
  let re = '^';
  for (const ch of pat) re += ch === '%' ? '[\\s\\S]*' : ch === '_' ? '[\\s\\S]' : ch.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
  return new RegExp(`${re}$`, 'i').test(text);
}

// ------------------------------------------------------------------ evaluating

type RowOf = (Cell[] | null)[];
interface Ctx { sc: Scope; row: RowOf; group: RowOf[] | null }

function evaluate(e: Expr, c: Ctx): Cell {
  switch (e.k) {
    case 'lit': return e.v;
    case 'ref': return c.row[e.s]?.[e.f] ?? null;
    case 'col': return fail(`${e.name} was not looked up.`);
    case 'neg': { const v = asNumber(evaluate(e.e, c)); return v === null ? null : -v; }
    case 'not': { const v = truth(evaluate(e.e, c)); return bool(v === null ? null : !v); }
    case 'null': { const v = evaluate(e.e, c) === null; return bool(e.not ? !v : v); }
    case 'like': {
      const x = asText(evaluate(e.e, c), kind(e.e, c.sc)); const p = asText(evaluate(e.pat, c), kind(e.pat, c.sc));
      if (x === null || p === null) return null;
      return bool(like(x, p) !== e.not);
    }
    case 'between': {
      const v = evaluate(e.e, c);
      const lo = cmpOp('>=', e.e, e.lo, v, evaluate(e.lo, c));
      const hi = cmpOp('<=', e.e, e.hi, v, evaluate(e.hi, c));
      const r = and3(lo, hi);
      return e.not ? bool(r === null ? null : !r) : bool(r);
    }
    case 'in': {
      const v = evaluate(e.e, c);
      if (v === null) return e.list.length === 0 ? bool(e.not) : null;
      let unknown = false;
      for (const x of e.list) {
        const r = cmpOp('=', e.e, x, v, evaluate(x, c));
        if (r === true) return bool(!e.not);
        if (r === null) unknown = true;
      }
      return unknown ? null : bool(e.not);
    }
    case 'bin': {
      if (e.op === 'AND') {
        const a = truth(evaluate(e.a, c));
        if (a === false) return 0;
        return bool(and3(a, truth(evaluate(e.b, c))));
      }
      if (e.op === 'OR') {
        const a = truth(evaluate(e.a, c));
        if (a === true) return 1;
        const b = truth(evaluate(e.b, c));
        return b === true ? 1 : a === null || b === null ? null : 0;
      }
      const x = evaluate(e.a, c); const y = evaluate(e.b, c);
      if (e.op === '||') { const s = asText(x, kind(e.a, c.sc)); const t = asText(y, kind(e.b, c.sc)); return s === null || t === null ? null : s + t; }
      if (['+', '-', '*', '/'].includes(e.op)) {
        const a = asNumber(x); const b = asNumber(y);
        if (a === null || b === null) return null;
        if (e.op === '+') return a + b;
        if (e.op === '-') return a - b;
        if (e.op === '*') return a * b;
        if (b === 0) return null;
        return kind(e.a, c.sc) === 'int' && kind(e.b, c.sc) === 'int' ? Math.trunc(a / b) : a / b;
      }
      return bool(cmpOp(e.op, e.a, e.b, x, y));
    }
    case 'agg': return aggregate(e, c);
  }
}

const and3 = (a: boolean | null, b: boolean | null): boolean | null => (a === false || b === false ? false : a === null || b === null ? null : true);

function cmpOp(op: string, ea: Expr, eb: Expr, x: Cell, y: Cell): boolean | null {
  if (x === null || y === null) return null;
  const [a, b] = sides(ea, eb, x, y);
  const r = compare(a, b);
  switch (op) {
    case '=': return r === 0;
    case '<>': return r !== 0;
    case '<': return r < 0;
    case '>': return r > 0;
    case '<=': return r <= 0;
    default: return r >= 0;
  }
}

const keyOf = (v: Cell) => (v === null ? 'n' : typeof v === 'number' ? `#${v}` : `s${v}`);

function aggregate(e: Extract<Expr, { k: 'agg' }>, c: Ctx): Cell {
  const rows = c.group ?? [c.row];
  if (e.fn === 'COUNT' && !e.arg) return rows.length;
  let vals = rows.map((row) => evaluate(e.arg as Expr, { ...c, row, group: null })).filter((v) => v !== null);
  if (e.distinct) { const seen = new Set<string>(); vals = vals.filter((v) => { const k = keyOf(v); if (seen.has(k)) return false; seen.add(k); return true; }); }
  switch (e.fn) {
    case 'COUNT': return vals.length;
    case 'SUM': case 'AVG': {
      if (vals.length === 0) return null;
      const total = vals.reduce<number>((s, v) => s + (asNumber(v) as number), 0);
      return e.fn === 'SUM' ? total : total / vals.length;
    }
    default: {
      if (vals.length === 0) return null;
      return vals.reduce((m, v) => (e.fn === 'MIN' ? (compare(v, m) < 0 ? v : m) : (compare(v, m) > 0 ? v : m)));
    }
  }
}

// ------------------------------------------------------------------ running a query

export interface Column { name: string; type: DataType | null }
export interface Result { columns: Column[]; rows: Cell[][] }

// The type a result column is shown as: a field's own, a count as a number,
// a total or an average of money as money, and so on.
function shownType(e: Expr): DataType | null {
  if (e.k === 'ref') return e.type === 'autonumber' ? 'number' : e.type;
  if (e.k === 'agg') {
    if (e.fn === 'COUNT') return 'number';
    const t = e.arg ? shownType(e.arg) : null;
    if (e.fn === 'AVG') return t === 'currency' ? 'currency' : 'number';
    if (e.fn === 'SUM') return t === 'currency' ? 'currency' : 'number';
    return t;
  }
  if (e.k === 'bin' && ['+', '-', '*', '/'].includes(e.op)) {
    const a = shownType(e.a); const b = shownType(e.b);
    return a === 'currency' || b === 'currency' ? 'currency' : 'number';
  }
  return null;
}

// What a query gives on a database, or a SqlError saying what is wrong with it.
export function run(db: Db, sql: string): Result {
  const s = new Parser(tokens(sql), sql).select();
  const sources = s.from.map((src) => {
    const t = tableOf(db, src.table);
    if (!t) fail(`There is no table called ${src.table}.${db.queries.some((q) => same(q.name, src.table)) ? ' That is a query: this lab\'s SQL reads tables.' : ''} The tables here: ${tableList(db)}.`);
    return { alias: src.alias, table: t as Table };
  });
  sources.forEach((x, i) => { if (sources.findIndex((y) => same(y.alias, x.alias)) !== i) fail(`${x.alias} is named twice after FROM. To use one table twice, give each a different name with AS.`); });
  const sc: Scope = { db, sources };

  // SELECT's columns, * spread into the fields of every table (or the one named).
  const cols: { e: Expr; name: string }[] = [];
  for (const it of s.items) {
    if (it.star) {
      const which = it.table === null ? sources.map((_, i) => i) : [sources.findIndex((x) => same(x.alias, it.table as string))];
      if (which[0] === -1) fail(`${it.table}.* names a table that is not after FROM.`);
      for (const si of which) (sources[si] as { table: Table }).table.fields.forEach((f, fi) => cols.push({ e: { k: 'ref', s: si, f: fi, type: f.type }, name: f.name }));
    } else {
      const e = bind(it.e, sc, true, 'SELECT');
      cols.push({ e, name: it.alias ?? (e.k === 'ref' ? (sources[e.s]?.table.fields[e.f]?.name ?? it.text) : it.text) });
    }
  }
  if (cols.length === 0) fail('The table has no fields to show.');
  const on = s.on.map((x) => bind(x, sc, false, 'ON'));
  const where = s.where ? bind(s.where, sc, false, 'WHERE') : null;
  const group = s.group.map((x) => bind(x, sc, false, 'GROUP BY'));

  // ORDER BY: a number is a column of the result; a name that is a column's
  // AS name is that column; anything else is worked out from the records.
  const order = s.order.map((o) => {
    if (o.e.k === 'lit' && typeof o.e.v === 'number' && !o.e.real) {
      const n = o.e.v;
      if (n < 1 || n > cols.length) fail(`ORDER BY ${n} would sort by column ${n}, but the query gives ${cols.length} column${cols.length === 1 ? '' : 's'}.`);
      return { col: n - 1, e: null, desc: o.desc };
    }
    if (o.e.k === 'col' && o.e.table === null) {
      const alias = s.items.findIndex((it) => !it.star && it.alias !== null && same(it.alias, (o.e as { name: string }).name));
      if (alias >= 0) return { col: cols.findIndex((c) => c.name === (s.items[alias] as ExprItem).alias), e: null, desc: o.desc };
    }
    return { col: -1, e: bind(o.e, sc, true, 'ORDER BY'), desc: o.desc };
  });

  const grouped = group.length > 0 || cols.some((c) => hasAgg(c.e)) || order.some((o) => o.e && hasAgg(o.e));
  if (grouped) {
    // A column neither grouped nor counted would take any one record's value: refused.
    const keyed = group.flatMap((g) => bare(g));
    const loose = [...cols.map((c) => c.e), ...order.flatMap((o) => (o.e ? [o.e] : []))].flatMap((e) => bare(e)).find((r) => !keyed.some((k) => k.s === r.s && k.f === r.f));
    if (loose) {
      const f = sources[loose.s]?.table.fields[loose.f]?.name;
      fail(group.length === 0
        ? `${f} cannot be shown beside a COUNT, SUM, AVG, MIN or MAX of all the records: there is one answer for them all, and many ${f}s. To have an answer for each ${f}, add GROUP BY ${f}.`
        : `${f} is neither in GROUP BY nor inside COUNT, SUM, AVG, MIN or MAX, so the query cannot say which record's ${f} to give for a group. Add it to GROUP BY, or leave it out.`);
    }
  }

  // The records: every combination of the tables' records that meets ON and WHERE.
  let rows: RowOf[] = [[]];
  sources.forEach((src) => { rows = rows.flatMap((r) => src.table.rows.map((x) => [...r, x])); });
  const ctx = (row: RowOf, grp: RowOf[] | null = null): Ctx => ({ sc, row, group: grp });
  rows = rows.filter((r) => on.every((x) => truth(evaluate(x, ctx(r))) === true) && (!where || truth(evaluate(where, ctx(r))) === true));

  // Each line of the result, with the records it stands for (to sort by).
  let lines: { out: Cell[]; c: Ctx }[];
  if (grouped) {
    const groups = new Map<string, RowOf[]>();
    for (const r of rows) {
      const k = group.map((g) => keyOf(evaluate(g, ctx(r)))).join('|');
      groups.set(k, [...(groups.get(k) ?? []), r]);
    }
    // With no GROUP BY, all the records are one group, even when there are none.
    const all = group.length === 0 ? [rows] : [...groups.values()];
    lines = all.map((g) => { const c = ctx(g[0] ?? sources.map(() => null), g); return { out: cols.map((col) => evaluate(col.e, c)), c }; });
  } else {
    lines = rows.map((r) => { const c = ctx(r); return { out: cols.map((col) => evaluate(col.e, c)), c }; });
  }
  if (s.distinct) {
    const seen = new Set<string>();
    lines = lines.filter((l) => { const k = l.out.map(keyOf).join('|'); if (seen.has(k)) return false; seen.add(k); return true; });
  }
  if (order.length > 0) {
    const keys = lines.map((l) => order.map((o) => (o.e ? evaluate(o.e, l.c) : l.out[o.col] ?? null)));
    const idx = lines.map((_, i) => i).sort((a, b) => {
      for (let j = 0; j < order.length; j++) {
        const r = compare(keys[a]?.[j] ?? null, keys[b]?.[j] ?? null);
        if (r !== 0) return order[j]?.desc ? -r : r;
      }
      return a - b;
    });
    lines = idx.map((i) => lines[i] as { out: Cell[]; c: Ctx });
  }
  if (s.limit !== null) lines = lines.slice(0, s.limit);
  return { columns: cols.map((c) => ({ name: c.name, type: shownType(c.e) })), rows: lines.map((l) => l.out) };
}

export type Ran = { ok: true; result: Result } | { ok: false; error: string };

// A query run for the screen and the checks: its result or its error, never a throw.
export function runSafe(db: Db, sql: string): Ran {
  try {
    return { ok: true, result: run(db, sql) };
  } catch (e) {
    if (e instanceof SqlError) return { ok: false, error: e.message };
    throw e;
  }
}

// Whether a query sorts its result (so its order counts when it is compared).
export function sorts(sql: string): boolean {
  try { return new Parser(tokens(sql), sql).select().order.length > 0; } catch { return false; }
}
