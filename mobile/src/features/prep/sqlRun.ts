// An SQL step's query run on the phone (web/src/prep/sqlRows.ts runQuery,
// which the website runs in sql.js in a worker: sqlWorker.ts, sqlClient.ts).
// Here it is the phone's own SQLite (expo-sqlite): every run opens a fresh
// database in memory, makes the practical's tables in it exactly as the
// website does, runs what the learner typed one statement at a time under
// the step's rules, and closes it, so nothing a learner types can spoil the
// next try. Everything but the engine is the website's own file, imported
// rather than copied: the tables' definitions, the rules a statement is
// held to, what a run comes to, the plain words for an error. The rows a
// run gives are what is sent with the answer, and the server marks them.
//
// Where the phone has to differ, and why:
// - sql.js hands the statements over one at a time itself; expo-sqlite
//   prepares only the first of several, so `statements` splits the text
//   where SQLite would (a semicolon outside quotes, brackets and comments)
//   and leaves out the empty ones, as SQLite does.
// - The website stops a query that runs on by ending its worker. A phone's
//   SQLite cannot be stopped from JavaScript, so a SELECT is read a row at
//   a time with a clock between rows (a WITH RECURSIVE with no end gives
//   rows forever, and is stopped), and past the rows shown its rows are
//   counted by SQLite in one go, up to a bound. One that works for ever
//   inside a single row (a sum over an endless WITH RECURSIVE) is answered
//   as too long at the time limit, but cannot be ended underneath.
// - expo-sqlite's reader steps a statement once more after it finished,
//   and SQLite then runs it again: harmless for a SELECT, wrong for an
//   UPDATE. A statement that changes rows is therefore read in one go,
//   which stops when it is done.
import type { SQLiteDatabase, SQLiteStatement } from "expo-sqlite";

import {
  cell, firstWord, friendly, isRead, MAX_SHOWN_ROWS, quote, refusal, settle, tableSql, tooLong, TYPE_FIRST,
  type Cell, type Dataset, type RunResult, type SqlRows, type SqlRules,
} from "../../../../web/src/prep/sqlRows";

/** How long a run may take (as the website allows once SQLite is
 * loaded), and how many rows are counted past those shown: a query that
 * gives a million rows from tables of fifty has no end in sight, and is
 * treated as one that ran too long. */
export interface Limits { ms: number; cap: number }
export const LIMITS: Limits = { ms: 5_000, cap: 1_000_000 };

/** The statements in what was typed, in order, as SQLite takes them one at
 * a time: split at each semicolon outside a quoted text or name, a
 * bracketed name and a comment; empty ones (only spaces, comments and
 * semicolons) left out. An unclosed quote runs to the end, where SQLite
 * then says it is unclosed. */
export function statements(sql: string): string[] {
  const out: string[] = [];
  let from = 0;
  let i = 0;
  const n = sql.length;
  const push = (to: number) => {
    const text = sql.slice(from, to);
    if (text.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?(\*\/|$)/g, "").trim() !== "") out.push(text);
  };
  while (i < n) {
    const c = sql[i]!;
    if (c === "'" || c === '"' || c === "`" || c === "[") {
      const close = c === "[" ? "]" : c;
      i++;
      while (i < n) {
        if (sql[i] === close) {
          // A quote doubled inside a quoted text or name is the quote itself.
          if (close !== "]" && sql[i + 1] === close) { i += 2; continue; }
          break;
        }
        i++;
      }
      i++;
    } else if (c === "-" && sql[i + 1] === "-") {
      const end = sql.indexOf("\n", i);
      i = end < 0 ? n : end + 1;
    } else if (c === "/" && sql[i + 1] === "*") {
      const end = sql.indexOf("*/", i + 2);
      i = end < 0 ? n : end + 2;
    } else if (c === ";") {
      push(i);
      from = ++i;
    } else {
      i++;
    }
  }
  push(n);
  return out;
}

/** A value as an SQL literal, as sql.js binds it on the website: a whole
 * number that fits in 32 bits as an integer, any other number as a real
 * (so a text column keeps 3000000000 as "3000000000.0" on both), a text
 * quoted, and anything else (null, a value no column takes) as NULL. */
export function literal(v: unknown): string {
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "NULL";
    if (v === (v | 0)) return String(v);
    const s = String(v);
    return /[.e]/i.test(s) ? s : `${s}.0`;
  }
  if (typeof v === "string") return `'${v.replace(/'/g, "''")}'`;
  return "NULL";
}

/** The practical's tables made in an empty database: the website's own
 * CREATE TABLE for each (tableSql), then its rows as literals. Literals,
 * not bound values: how a number is bound differs between iOS and Android,
 * and a literal is read the same on both. */
export function seedSql(d: Dataset): string {
  const out: string[] = [];
  for (const t of d.tables ?? []) {
    out.push(tableSql(t));
    const width = (t.columns ?? []).length;
    for (const r of t.rows ?? []) {
      const row = r ?? [];
      out.push(`INSERT INTO ${quote(t.name)} VALUES (${Array.from({ length: width }, (_, j) => literal(row[j])).join(", ")})`);
    }
  }
  return out.map((s) => `${s};`).join("\n");
}

/** SQLite's own words in an expo-sqlite error, which wraps them: "Call to
 * function 'NativeStatement.prepareAsync' has been rejected. → Caused by:
 * Error code 1: no such table: pupils" is "no such table: pupils", as
 * sql.js says it and the website's plain words (friendly) read it. */
export function sqliteMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const coded = /Error code \d+: ([\s\S]*)$/.exec(msg);
  if (coded) return coded[1]!.trim();
  const caused = msg.split(/Caused by:\s*/);
  return (caused[caused.length - 1] ?? msg).trim();
}

class TooLong extends Error {}

/** A step of the run, given up on at the deadline. What SQLite is doing
 * underneath goes on; the run no longer waits for it. */
function within<T>(p: Promise<T>, deadline: number): Promise<T> {
  const left = deadline - Date.now();
  if (left <= 0) return Promise.reject(new TooLong());
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<T>((_, reject) => { timer = setTimeout(() => reject(new TooLong()), left); })])
    .finally(() => clearTimeout(timer));
}

async function totalChanges(db: SQLiteDatabase, deadline: number): Promise<number> {
  const r = await within(db.getFirstAsync<{ n: number }>("SELECT total_changes() AS n"), deadline);
  return Number(r?.n ?? 0);
}

type Raw = Record<string, unknown>;

/** One statement, prepared, run: its columns, the rows shown (at most
 * MAX_SHOWN_ROWS) and how many it gave in all. */
async function runOne(db: SQLiteDatabase, stmt: SQLiteStatement, text: string, word: string, deadline: number, cap: number): Promise<{ rows: SqlRows; total: number }> {
  const before = await totalChanges(db, deadline);
  const res = await within(stmt.executeForRawResultAsync<Raw>(), deadline);
  const columns = await within(stmt.getColumnNamesAsync(), deadline);
  if (!isRead(word) || (await totalChanges(db, deadline)) !== before) {
    // A statement that changes rows did all of it in its first step; it
    // is read to its end in one go (rows it returns), never stepped again.
    const all = isRead(word) ? [] : await within(res.getAllAsync(), deadline);
    return { rows: { columns, rows: all.slice(0, MAX_SHOWN_ROWS).map((r) => r.map(cell)) }, total: all.length };
  }
  const got: Cell[][] = [];
  const it = res[Symbol.asyncIterator]();
  for (;;) {
    const next = await within(it.next(), deadline);
    if (next.done) return { rows: { columns, rows: got }, total: got.length };
    if (got.length === MAX_SHOWN_ROWS) break;
    got.push(next.value.map(cell));
  }
  // More than are shown: SQLite counts the rest in one go, up to a bound
  // that also ends a query with no end.
  const counted = await within(db.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM (SELECT 1 FROM (\n${text}\n) LIMIT ${cap})`), deadline);
  const total = Number(counted?.n ?? 0);
  if (total >= cap) throw new TooLong();
  return { rows: { columns, rows: got }, total };
}

/** The step's query run on a fresh copy of the practical's tables: the
 * rows to show and send, or what went wrong in plain words with SQLite's
 * own beneath them, as on the website. */
export async function runSql(d: Dataset, query: string, rules: SqlRules, limits: Limits = LIMITS): Promise<RunResult> {
  const q = query.trim();
  if (!q) return { ok: false, error: TYPE_FIRST };
  const deadline = Date.now() + limits.ms;
  let db: SQLiteDatabase | undefined;
  try {
    // Loaded the first time an SQL step is run, as sql.js is on the website.
    // Metro loads this native module lazily. The runner also runs in Jest without VM modules.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const SQLite = require("expo-sqlite") as typeof import("expo-sqlite");
    // A connection of its own: an in-memory database is otherwise shared
    // by every opening of ":memory:", and the last run's tables would be there.
    db = await SQLite.openDatabaseAsync(":memory:", { useNewConnection: true });
    await db.execAsync(seedSql(d));
  } catch (e) {
    // Opening can succeed even when a worksheet fails to load.
    await db?.closeAsync().catch(() => {});
    return { ok: false, error: "SQLite could not be started on this phone. Close the app, open it again and run it again.", detail: sqliteMessage(e) };
  }
  let stuck = false;
  try {
    const before = await totalChanges(db, deadline);
    let n = 0;
    let rows: SqlRows | null = null;
    let total = 0;
    for (const text of statements(q)) {
      n++;
      const word = firstWord(text);
      // SQLite reads the statement before the rules are held to it, as on
      // the website: a misspelt SELECT is a spelling to fix, not a rule.
      const stmt = await within(db.prepareAsync(text), deadline);
      try {
        const no = refusal(rules, n, word);
        if (no) return { ok: false, error: no };
        const ran = await runOne(db, stmt, text, word, deadline, limits.cap);
        if (isRead(word)) { rows = ran.rows; total = ran.total; }
      } finally {
        // Not waited for: a statement still working would hold the run up.
        stmt.finalizeAsync().catch(() => {});
      }
    }
    const changed = (await totalChanges(db, deadline)) - before;
    let after: { columns: string[]; values: unknown[][] } | null = null;
    if (rules.modifies && n > 0) {
      const stmt = await within(db.prepareAsync(`SELECT * FROM ${quote(rules.modifies)}`), deadline);
      try {
        const res = await within(stmt.executeForRawResultAsync<Raw>(), deadline);
        const values = await within(res.getAllAsync(), deadline);
        after = { columns: await within(stmt.getColumnNamesAsync(), deadline), values };
      } finally {
        stmt.finalizeAsync().catch(() => {});
      }
    }
    return settle(d, rules, { statements: n, rows, total, changed, after });
  } catch (e) {
    if (e instanceof TooLong) { stuck = true; return { ok: false, error: tooLong(limits.ms / 1000) }; }
    const msg = sqliteMessage(e);
    return { ok: false, error: friendly(msg, d), detail: msg };
  } finally {
    // The database goes with the run. After a query that would not stop,
    // closing waits behind it, so it is asked for and not waited on.
    const closing = db.closeAsync().catch(() => {});
    if (!stuck) await closing;
  }
}
