// An SQL step in the browser (docs/question-bank.md, "SQL and spreadsheet
// steps"): building the practical's dataset in a fresh SQLite database,
// running the learner's query on it, saying plainly what went wrong, and
// comparing rows. It takes sql.js's SqlJsStatic from whoever loaded it
// (sqlWorker.ts in the app, the npm file in the tests), so it is the same
// code either way. The server marks the rows it is sent with
// internal/qbank SameRows; compareRows is its twin, for the review.
//
// The danitex Prep phone app runs the same steps on the phone's own
// SQLite (mobile/src/features/prep/sqlRun.ts) and imports this file for
// everything but the engine: the tables' definitions (tableSql), the rules
// a statement is held to (refusal), what a run comes to (settle), the
// plain words for an error (friendly) and the comparing. So nothing here
// may import anything at run time (sql.js only as types).

import type { Database, SqlJsStatic } from 'sql.js';

export type Cell = number | string | null;
export interface SqlRows { columns: string[]; rows: Cell[][] }
export interface DataColumn { name: string; type: 'integer' | 'real' | 'text'; key?: boolean }
export interface DataTable { name: string; columns: DataColumn[] | null; rows: (unknown[] | null)[] | null }
export interface Dataset { tables: DataTable[] | null }
export interface SqlRules { modifies?: string; order: 'ordered' | 'any'; columns: 'ordered' | 'any' }

// What is sent at most: the expected rows are at most 50, so 51 shows a
// query gave too many without sending them all.
export const MAX_SENT_ROWS = 51;
const MAX_TEXT = 200;
// The rows shown to the learner at most; the count says how many there were.
export const MAX_SHOWN_ROWS = 200;

export type RunResult =
  | { ok: true; rows: SqlRows; total: number; table?: string; note?: string }
  | { ok: false; error: string; detail?: string };

export const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

// tableSql is the CREATE TABLE for one of the dataset's tables: its
// columns' types, and its key.
export function tableSql(t: DataTable): string {
  const cols = (t.columns ?? []).map((c) => `${quote(c.name)} ${c.type.toUpperCase()}${c.key ? ' PRIMARY KEY' : ''}`);
  return `CREATE TABLE ${quote(t.name)} (${cols.join(', ')})`;
}

// buildDatabase makes the dataset's tables in a fresh database.
export function buildDatabase(SQL: SqlJsStatic, d: Dataset): Database {
  const db = new SQL.Database();
  for (const t of d.tables ?? []) {
    db.run(tableSql(t));
    const ins = db.prepare(`INSERT INTO ${quote(t.name)} VALUES (${(t.columns ?? []).map(() => '?').join(', ')})`);
    for (const r of t.rows ?? []) ins.run((r ?? []).map((v) => (typeof v === 'number' || typeof v === 'string' ? v : null)));
    ins.free();
  }
  return db;
}

// firstWord is the statement's keyword, past comments, brackets and the
// semicolons of empty statements before it (SQLite hands "a;; b" over as
// a statement and then "; b", whose keyword is b's).
export function firstWord(sql: string): string {
  const s = sql.replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^[\s(;]+/, '');
  return (/^[A-Za-z]+/.exec(s)?.[0] ?? '').toUpperCase();
}

const READS = new Set(['SELECT', 'WITH', 'VALUES']);
const CHANGES = new Set(['INSERT', 'UPDATE', 'DELETE', 'REPLACE']);

// isRead: a statement whose rows are the step's answer (a SELECT's own).
export const isRead = (word: string) => READS.has(word);

// cell is a value as an answer carries it: a long text cut short, and a
// blob (which no dataset has) as no value.
export const cell = (v: unknown): Cell => {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return v.length > MAX_TEXT ? v.slice(0, MAX_TEXT) : v;
  return null;
};

export const TYPE_FIRST = 'Type a query first.';

// tooLong is said of a query stopped after `seconds`.
export const tooLong = (seconds: number) =>
  `Your query ran for more than ${seconds} seconds and was stopped. A WITH RECURSIVE needs a condition that ends it, and a join needs its ON.`;

// refusal says why the step's rules do not let statement n (from 1),
// whose keyword is word, run; null when they do.
export function refusal(rules: SqlRules, n: number, word: string): string | null {
  if (!rules.modifies) {
    if (n > 1) return 'This step takes one query. Run one SELECT, ending with a single semicolon.';
    if (!READS.has(word)) return `This step asks for a SELECT query, which reads the table and changes nothing. ${word || 'That'} is not one.`;
    return null;
  }
  if (!READS.has(word) && !CHANGES.has(word)) {
    return `Here you change the ${rules.modifies} table with INSERT, UPDATE or DELETE (and may look at it with SELECT). ${word || 'That'} is not one of them.`;
  }
  return null;
}

// What running the statements came to, for settle: how many ran, the
// last SELECT's rows and how many it gave, the rows changed, and (a step
// that changes a table) that table as it is afterwards, null where the
// engine gave no columns for an empty table.
export interface Ran {
  statements: number;
  rows: SqlRows | null;
  total: number;
  changed: number;
  after: { columns: string[]; values: unknown[][] } | null;
}

// settle is the run's result once every statement has run.
export function settle(d: Dataset, rules: SqlRules, ran: Ran): RunResult {
  if (ran.statements === 0) return { ok: false, error: 'There is no query there to run: only comments or semicolons.' };
  if (!rules.modifies) {
    if (ran.changed !== 0) return { ok: false, error: 'This step asks for a SELECT query, which changes nothing; yours changed the table.' };
    if (!ran.rows) return { ok: false, error: 'That query gave no rows to look at.' };
    return { ok: true, rows: ran.rows, total: ran.total };
  }
  // The table the step changes, as it is now, in the order it is kept.
  const after: SqlRows = { columns: ran.after?.columns ?? columnsOf(d, rules.modifies), rows: (ran.after?.values ?? []).map((r) => r.map(cell)) };
  return { ok: true, rows: after, total: after.rows.length, table: rules.modifies,
    note: ran.changed === 0 ? `Nothing in ${rules.modifies} changed.` : `${ran.changed} row${ran.changed === 1 ? '' : 's'} changed.` };
}

const totalChanges = (db: Database) => Number(db.exec('SELECT total_changes()')[0]?.values[0]?.[0] ?? 0);

// runQuery runs what the learner typed and answers the rows the step
// compares: a SELECT's own rows, or the changed table's rows afterwards.
export function runQuery(SQL: SqlJsStatic, d: Dataset, query: string, rules: SqlRules): RunResult {
  const q = query.trim();
  if (!q) return { ok: false, error: TYPE_FIRST };
  const db = buildDatabase(SQL, d);
  try {
    const before = totalChanges(db);
    let n = 0;
    let rows: SqlRows | null = null;
    let total = 0;
    for (const stmt of db.iterateStatements(q)) {
      n++;
      const word = firstWord(stmt.getSQL());
      const no = refusal(rules, n, word);
      if (no) return { ok: false, error: no };
      const got: Cell[][] = [];
      let count = 0;
      while (stmt.step()) {
        count++;
        if (got.length < MAX_SHOWN_ROWS) got.push(stmt.get().map(cell));
      }
      if (READS.has(word)) {
        rows = { columns: stmt.getColumnNames(), rows: got };
        total = count;
      }
    }
    const changed = totalChanges(db) - before;
    const res = rules.modifies && n > 0 ? db.exec(`SELECT * FROM ${quote(rules.modifies)}`)[0] : undefined;
    return settle(d, rules, { statements: n, rows, total, changed, after: res ? { columns: res.columns, values: res.values } : null });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: friendly(msg, d), detail: msg };
  } finally {
    db.close();
  }
}

function columnsOf(d: Dataset, table: string): string[] {
  return (d.tables ?? []).find((t) => t.name.toLowerCase() === table.toLowerCase())?.columns?.map((c) => c.name) ?? [];
}

// friendly says what an SQLite error means, for somebody learning SQL.
export function friendly(msg: string, d: Dataset): string {
  const tables = (d.tables ?? []).map((t) => t.name).join(', ');
  let m: RegExpExecArray | null;
  if ((m = /no such column: (\S+)/.exec(msg))) {
    return `There is no column called ${m[1]}. Check its spelling against the table; if ${m[1]} is a value, not a column, put it in single quotes: '${m[1]}'.`;
  }
  if ((m = /no such table: (\S+)/.exec(msg))) return `There is no table called ${m[1]}. The tables here: ${tables}.`;
  if ((m = /near "([^"]*)": syntax error/.exec(msg))) {
    return `SQLite could not read the query near “${m[1]}”. Check the keywords' spelling, a comma between each pair of columns, and that every quote and bracket is closed.`;
  }
  if (/incomplete input|unrecognized token/.test(msg)) return 'The query stops before it is finished: a quote or a bracket is not closed.';
  if ((m = /ambiguous column name: (\S+)/.exec(msg))) return `${m[1]} is a column of more than one table here: say which, as table.${m[1]}.`;
  if (/misuse of aggregate/.test(msg)) return 'COUNT, SUM and AVG cannot go in WHERE, which tests one row at a time: test a group with HAVING after GROUP BY.';
  if ((m = /UNIQUE constraint failed: (\S+)/.exec(msg))) return `That gives two rows the same ${m[1]}, and it is the table's key, so no two rows may share it.`;
  if ((m = /table (\S+) has (\d+) columns but (\d+) values were supplied/.exec(msg))) {
    return `${m[1]} has ${m[2]} columns, but ${m[3]} values were given: give one value per column, in the table's order, or name the columns.`;
  }
  if (/no such function/.test(msg)) return `${msg.replace(/^.*no such function: /, '')} is not a function SQLite knows. COUNT, SUM, AVG, MIN, MAX and ROUND are.`;
  return `SQLite says: ${msg}`;
}

// ----------------------------------------------------------------- comparing

const sameCell = (w: Cell, g: Cell, tol: number) => {
  if (w === null) return g === null;
  if (typeof w === 'number') return typeof g === 'number' && Math.abs(w - g) <= tol + 1e-9 * Math.max(1, Math.abs(w));
  return typeof g === 'string' && w === g;
};

function sameBag(want: Cell[], got: Cell[], tol: number): boolean {
  const used = got.map(() => false);
  return want.every((w) => {
    const k = got.findIndex((g, i) => !used[i] && sameCell(w, g, tol));
    if (k < 0) return false;
    used[k] = true;
    return true;
  });
}

// pairRows pairs each expected row with a sent one (columns in perm's
// order): position by position when ordered, otherwise one to one by
// augmenting paths. owner[g] is the expected row sent row g stands for.
function pairRows(want: Cell[][], got: Cell[][], perm: number[], ordered: boolean, tol: number): number[] {
  const same = (w: Cell[], g: Cell[]) => w.every((v, j) => sameCell(v, g[perm[j] ?? j] ?? null, tol));
  const owner = got.map(() => -1);
  if (ordered) {
    got.forEach((g, i) => {
      const w = want[i];
      if (w && same(w, g)) owner[i] = i;
    });
    return owner;
  }
  const assign = (w: number, seen: boolean[]): boolean => {
    for (let g = 0; g < got.length; g++) {
      if (seen[g] || !same(want[w] ?? [], got[g] ?? [])) continue;
      seen[g] = true;
      if (owner[g] === -1 || assign(owner[g] ?? -1, seen)) {
        owner[g] = w;
        return true;
      }
    }
    return false;
  };
  want.forEach((_, w) => assign(w, got.map(() => false)));
  return owner;
}

export interface Compared {
  same: boolean;
  // Per sent row: whether it is one of the expected rows.
  rowRight: boolean[];
  // How many expected rows nothing sent stands for.
  missing: number;
}

// compareRows is SameRows (internal/qbank/practical_sql.go): the same
// columns and rows, values the same, rows and columns in order when the
// rules say so; column names are never compared. It also says which sent
// rows are right, for the review.
export function compareRows(want: SqlRows, got: SqlRows, rules: Pick<SqlRules, 'order' | 'columns'>, tol = 0): Compared {
  const n = want.columns.length;
  const fail = (perm: number[] | null): Compared => {
    if (!perm || got.columns.length !== n) return { same: false, rowRight: got.rows.map(() => false), missing: want.rows.length };
    const owner = pairRows(want.rows, got.rows, perm, rules.order === 'ordered', tol);
    const covered = new Set(owner.filter((o) => o >= 0));
    return { same: false, rowRight: owner.map((o) => o >= 0), missing: want.rows.length - covered.size };
  };
  if (got.columns.length !== n || got.rows.some((r) => r.length !== n)) return fail(null);
  const ordered = rules.order === 'ordered';
  const tryPerm = (perm: number[]): Compared | null => {
    const owner = pairRows(want.rows, got.rows, perm, ordered, tol);
    const right = owner.filter((o) => o >= 0).length;
    if (got.rows.length === want.rows.length && right === want.rows.length) {
      return { same: true, rowRight: owner.map(() => true), missing: 0 };
    }
    return null;
  };
  const identity = want.columns.map((_, j) => j);
  if (rules.columns !== 'any') return tryPerm(identity) ?? fail(identity);
  const col = (rows: Cell[][], j: number) => rows.map((r) => r[j] ?? null);
  const cand = identity.map((j) => identity.filter((k) => sameBag(col(want.rows, j), col(got.rows, k), tol)));
  if (cand.some((c) => c.length === 0)) return fail(identity);
  const perm: number[] = [];
  const used = new Set<number>();
  let tries = 0;
  const search = (j: number): Compared | null => {
    if (j === n) {
      tries++;
      return tryPerm([...perm]);
    }
    for (const k of cand[j] ?? []) {
      if (used.has(k) || tries > 5000) continue;
      used.add(k);
      perm[j] = k;
      const r = search(j + 1);
      if (r) return r;
      used.delete(k);
    }
    return null;
  };
  return search(0) ?? fail(identity);
}

// toSend is a result as the answer carries it: at most 51 rows.
export function toSend(r: SqlRows): SqlRows {
  return { columns: r.columns, rows: r.rows.slice(0, MAX_SENT_ROWS) };
}
