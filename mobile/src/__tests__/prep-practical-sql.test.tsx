/// <reference types="node" />
// A practical's SQL step on the phone. expo-sqlite is native, so here it
// is stood in for by real SQLite: sql.js (its asm.js build, which runs in
// Node without WebAssembly, from the website's own node_modules), behind
// the same calls expo-sqlite makes, with expo-sqlite's ways kept where the
// runner depends on them (a statement prepared from the first of several,
// a reader that steps once more after the end, errors wrapped in "Call to
// function … Caused by: Error code n: …"). So the phone's runner runs real
// queries on the practical's tables, and every case is also run through
// the website's own runner (web/src/prep/sqlRows.ts runQuery, on sql.js)
// and must come out the same. Then the step in the practical card, what
// it sends, and the step marked in the review.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { resolve } from "node:path";

import type { Practical, PracticalReveal } from "@/api/prep";
import { PracticalCard } from "@/features/prep/PracticalCard";
import { literal, runSql, seedSql, sqliteMessage, statements } from "@/features/prep/sqlRun";
import { PracticalMarks } from "@/features/prep/PracticalMarks";
import { runQuery, type Dataset, type RunResult, type SqlRules } from "../../../web/src/prep/sqlRows";

type SqlJs = { Database: new () => SqlDb };
type SqlStmt = { step(): boolean; get(): unknown[]; getColumnNames(): string[]; getAsObject(): Record<string, unknown>; reset(): void; free(): boolean };
type SqlDb = { exec(sql: string): unknown; prepare(sql: string): SqlStmt; close(): void };

// A loaded server renders a worksheet slowly; the steps are many.
jest.setTimeout(60_000);

const sqlAsm = resolve(__dirname, "..", "..", "..", "web", "node_modules", "sql.js", "dist", "sql-asm.js");
let SQL: SqlJs;
const mockClosed = jest.fn();
// A statement whose text has this in it never answers, as a query SQLite
// works on for ever inside one step would not.
const mockHang = "/*hang*/";

// The stand-in, made when the runner first loads expo-sqlite (after this
// file has run, so it may use what the file defines).
jest.mock("expo-sqlite", () => mockExpoSqlite());
function mockExpoSqlite() {
  const init = jest.requireActual<() => Promise<SqlJs>>(sqlAsm);
  const ready: Promise<SqlJs> = init();
  // An error as expo-sqlite passes SQLite's on.
  const rethrow = (fn: string, e: unknown): never => {
    throw new Error(`Call to function '${fn}' has been rejected.\n→ Caused by: Error code 1: ${e instanceof Error ? e.message : String(e)}`);
  };
  const guard = <T,>(fn: string, f: () => T): T => { try { return f(); } catch (e) { return rethrow(fn, e); } };
  class Statement {
    s: SqlStmt;
    constructor(s: SqlStmt) { this.s = s; }
    async executeForRawResultAsync() {
      const s = this.s;
      // runAsync: reset and one step; the first row, or [] when it is done.
      s.reset();
      const first = guard("NativeStatement.runAsync", () => (s.step() ? s.get() : []));
      const step = () => guard("NativeStatement.stepAsync", () => (s.step() ? s.get() : null));
      async function* rows() {
        if (first.length) yield first;
        // As expo-sqlite's reader: one more step after the end, which
        // SQLite answers by running the statement again.
        let r;
        do { r = step(); if (r) yield r; } while (r);
      }
      const gen = rows() as AsyncGenerator<unknown[]> & { getAllAsync(): Promise<unknown[][]> };
      gen.getAllAsync = async () => {
        if (!first.length) return [];
        const out = [first];
        for (;;) { const r = guard("NativeStatement.getAllAsync", () => (s.step() ? s.get() : null)); if (!r) break; out.push(r); }
        return out;
      };
      return gen;
    }
    async getColumnNamesAsync() { return this.s.getColumnNames(); }
    async finalizeAsync() { this.s.free(); }
  }
  class Database {
    db: SqlDb;
    constructor(db: SqlDb) { this.db = db; }
    async execAsync(src: string) { guard("NativeDatabase.execAsync", () => this.db.exec(src)); }
    async prepareAsync(src: string) {
      if (src.includes(mockHang)) return new Promise(() => {});
      return new Statement(guard("NativeStatement.prepareAsync", () => this.db.prepare(src)));
    }
    async getFirstAsync(src: string) {
      const s = guard("NativeStatement.prepareAsync", () => this.db.prepare(src));
      try { return guard("NativeStatement.runAsync", () => (s.step() ? s.getAsObject() : null)); } finally { s.free(); }
    }
    async closeAsync() { this.db.close(); mockClosed(); }
  }
  return {
    openDatabaseAsync: jest.fn(async (name: string, opts: { useNewConnection?: boolean }) => {
      if (name !== ":memory:" || !opts?.useNewConnection) throw new Error("a run opens its own database in memory");
      return new Database(new (await ready).Database());
    }),
  };
}

beforeAll(async () => { SQL = await jest.requireActual<() => Promise<SqlJs>>(sqlAsm)(); });

// The website's test school (web/src/prep/sqlRows.test.ts).
const school: Dataset = {
  tables: [
    { name: "students", columns: [{ name: "adm_no", type: "integer", key: true }, { name: "surname", type: "text" }, { name: "sex", type: "text" }, { name: "class", type: "text" }],
      rows: [[1001, "Okafor", "F", "SS2A"], [1002, "Bello", "M", "SS2A"], [1003, "Eze", "M", "SS2B"], [1004, "Adeyemi", "F", "SS2B"], [1005, "Musa", "F", "SS2A"]] },
    { name: "scores", columns: [{ name: "adm_no", type: "integer" }, { name: "score", type: "real" }],
      rows: [[1001, 78], [1002, 55.5], [1003, 91], [1004, null], [1005, 47]] },
  ],
};
const select: SqlRules = { order: "ordered", columns: "ordered" };
const change: SqlRules = { modifies: "students", order: "any", columns: "ordered" };
const web = (q: string, rules: SqlRules): RunResult => runQuery(SQL as never, school, q, rules);

describe("the phone's runner, against the website's", () => {
  const cases: [string, SqlRules][] = [
    ["SELECT surname FROM students WHERE sex = 'F' ORDER BY surname;", select],
    ["SELECT s.class, COUNT(*) AS n, ROUND(AVG(c.score), 2) FROM students s JOIN scores c ON s.adm_no = c.adm_no GROUP BY s.class", select],
    ["SELECT * FROM scores WHERE score IS NULL OR score > 90", select],
    ["/* the girls */ -- first\n(SELECT surname FROM students WHERE sex = 'F')", select],
    ["SELECT 'a;b' AS \"x;y\", [c;d] FROM (SELECT 1 AS [c;d])", select],
    ["VALUES (1, 'one'), (2, 'two')", select],
    ["SELECT a.adm_no FROM students a, students b, students c", select],
    ["SELECT a.adm_no FROM students a, students b, students c, students d", select],
    ["DELETE FROM students WHERE class = 'SS2A'", select],
    ["SELECT 1; SELECT 2;", select],
    ["SELECT 1; SELEC 2", select],
    ["DROP TABLE students", select],
    ["WITH x AS (SELECT 1) DELETE FROM students", select],
    ["  -- only a comment\n;", select],
    ["", select],
    ["SELECT COUNT(*) FROM students WHERE class = SS2A", select],
    ["SELECT * FROM pupils", select],
    ["SELEC surname FROM students", select],
    ["SELECT surname FROM students WHERE class = 'SS2A", select],
    ["SELECT class FROM students WHERE COUNT(*) > 2", select],
    ["SELECT MEDIAN(score) FROM scores", select],
    ["INSERT INTO students VALUES (1006, 'Ibe', 'M', 'SS2B');\nUPDATE students SET class = 'SS3A' WHERE adm_no = 1001;\nDELETE FROM students WHERE surname = 'Bello';", change],
    ["UPDATE students SET class = 'SS3A' WHERE adm_no = 1001;; DELETE FROM students WHERE adm_no = 1002;", change],
    ["UPDATE students SET class = 'X' WHERE adm_no = 9999", change],
    ["WITH n AS (SELECT 1007 AS a) INSERT INTO students SELECT a, 'Obi', 'M', 'SS1A' FROM n", change],
    ["INSERT INTO students VALUES (1008, 'Ade', 'F', 'SS1B') RETURNING *", change],
    ["SELECT COUNT(*) FROM students", change],
    ["INSERT INTO students VALUES (1001, 'Ibe', 'M', 'SS2B')", change],
    ["INSERT INTO students VALUES (1009, 'Ibe')", change],
    ["DROP TABLE scores", change],
  ];
  test.each(cases)("%s", async (q, rules) => {
    expect(await runSql(school, q, rules)).toEqual(web(q, rules));
  });

  test("an UPDATE is run once, not again by the reader", async () => {
    const r = await runSql({ tables: [{ name: "t", columns: [{ name: "n", type: "integer" }], rows: [[1]] }] }, "UPDATE t SET n = n + 1", { modifies: "t", order: "any", columns: "ordered" });
    expect(r).toEqual({ ok: true, rows: { columns: ["n"], rows: [[2]] }, total: 1, table: "t", note: "1 row changed." });
  });

  test("a failed worksheet load closes its private database before the next run", async () => {
    mockClosed.mockClear();
    const duplicate = { tables: [school.tables![0], school.tables![0]] };
    expect(await runSql(duplicate, "SELECT 1", select)).toMatchObject({ ok: false, error: expect.stringMatching(/^SQLite could not be started/) });
    expect(mockClosed).toHaveBeenCalledTimes(1);
    expect(await runSql(school, "SELECT COUNT(*) FROM students", select)).toMatchObject({ ok: true, rows: { rows: [[5]] } });
    expect(mockClosed).toHaveBeenCalledTimes(2);
  });

  test("every run starts from the tables as given", async () => {
    await runSql(school, "DELETE FROM students", change);
    expect(await runSql(school, "SELECT COUNT(*) FROM students", select)).toMatchObject({ ok: true, rows: { rows: [[5]] } });
  });

  test("a query with no end is stopped", async () => {
    const endless = "WITH RECURSIVE r(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM r) SELECT n FROM r";
    expect(await runSql(school, endless, select, { ms: 5_000, cap: 1_000 })).toEqual({ ok: false, error: expect.stringMatching(/^Your query ran for more than 5 seconds and was stopped/) });
    expect(await runSql(school, `SELECT ${mockHang} 1`, select, { ms: 30, cap: 1_000 })).toEqual({ ok: false, error: expect.stringMatching(/more than 0.03 seconds/) });
  });
});

describe("reading what was typed as SQLite does", () => {
  test("statements split at semicolons outside quotes, brackets and comments; empty ones left out", () => {
    expect(statements("SELECT 'a;b'; ;; -- c;\n /* d; */ SELECT \"e;\" FROM [f;g];")).toEqual(["SELECT 'a;b'", " -- c;\n /* d; */ SELECT \"e;\" FROM [f;g]"]);
    expect(statements("SELECT 'it''s; fine'")).toEqual(["SELECT 'it''s; fine'"]);
    expect(statements("SELECT 'open; SELECT 2")).toEqual(["SELECT 'open; SELECT 2"]);
    expect(statements("  -- nothing\n;  /* at all */ ;")).toEqual([]);
  });

  test("a value is written as sql.js binds it", () => {
    expect([literal(3), literal(-7), literal(3_000_000_000), literal(64.5), literal(1e21), literal("O'Brien"), literal(null), literal(true)])
      .toEqual(["3", "-7", "3000000000.0", "64.5", "1e+21", "'O''Brien'", "NULL", "NULL"]);
    expect(seedSql(school)).toMatch(/^CREATE TABLE "students" \("adm_no" INTEGER PRIMARY KEY, "surname" TEXT, "sex" TEXT, "class" TEXT\);\nINSERT INTO "students" VALUES \(1001, 'Okafor', 'F', 'SS2A'\);/);
  });

  test("SQLite's own words are taken out of expo-sqlite's error", () => {
    expect(sqliteMessage(new Error("Call to function 'NativeStatement.prepareAsync' has been rejected.\n→ Caused by: Error code 1: no such table: pupils"))).toBe("no such table: pupils");
    expect(sqliteMessage(new Error("near \"x\": syntax error"))).toBe("near \"x\": syntax error");
  });
});

// The website's practical with an SQL step (web/src/prep/practicalWork.dom.test.tsx).
const task = (): Practical => ({
  aim: "To query a table.", apparatus: [], procedure: [], table: null as never, graph: null as never, asks_precautions: false, auto_marks: 2, hand_marks: 0,
  dataset: { tables: [{ name: "students", columns: [{ name: "adm_no", type: "integer", key: true }, { name: "surname", type: "text" }, { name: "class", type: "text" }],
    rows: [[1003, "Eze", "SS2B"], [1004, "Adeyemi", "SS2B"]] }] },
  steps: [{ prompt: "List the SS2B surnames, A to Z.", kind: "sql", marks: 2, sql: { order: "ordered", columns: "ordered" } }],
});

describe("the SQL step in the practical card", () => {
  test("runs a query, shows its rows or a plain error, and sends the rows with the query", async () => {
    const onAnswer = jest.fn();
    await render(<PracticalCard practical={task()} stem="The school database." label="Practical" locked={false} submitLabel="Check my practical" onAnswer={onAnswer} />);
    expect(screen.getByText(/The rows must come in the order asked for/)).toBeTruthy();
    // The tables are folded away until wanted.
    expect(screen.queryByLabelText("The students table")).toBeNull();
    await fireEvent.press(screen.getByText("Tables: students (2 rows)"));
    expect(screen.getByLabelText("The students table")).toBeTruthy();

    const box = screen.getByLabelText("Step 1: your query");
    await fireEvent.changeText(box, "SELECT surname FROM students WHERE class = SS2A");
    await fireEvent.press(screen.getByTestId("sql-run"));
    await waitFor(() => expect(screen.getByTestId("sql-error")).toBeTruthy());
    expect(screen.getByText(/^There is no column called SS2A\./)).toBeTruthy();
    expect(screen.getByText("SQLite: no such column: SS2A")).toBeTruthy();

    await fireEvent.changeText(box, "SELECT surname FROM students ORDER BY surname");
    await fireEvent.press(screen.getByTestId("sql-run"));
    await waitFor(() => expect(screen.getByTestId("sql-result-line").props.children).toBe("2 rows"));
    const result = screen.getByLabelText("Your query's result");
    expect(within(result).getByText("Adeyemi")).toBeTruthy();

    // Changed since it ran: said so, and run again when it is sent.
    await fireEvent.changeText(box, "SELECT surname FROM students ORDER BY surname ");
    expect(screen.getByTestId("sql-result-line").props.children).toMatch(/changed the query since: run it again/);
    await fireEvent.press(screen.getByTestId("practical-submit"));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(JSON.parse(onAnswer.mock.calls[0][0])).toEqual({ steps: ["SELECT surname FROM students ORDER BY surname"], results: [{ columns: ["surname"], rows: [["Adeyemi"], ["Eze"]] }] });
  });

  test("in practice the query's rows are checked by the walk-through", async () => {
    const onWalk = jest.fn(async () => ({ right: true, checked: true }) as never);
    await render(<PracticalCard practical={task()} stem="The school database." label="Practical" locked={false} submitLabel="Check" onAnswer={jest.fn()} onWalk={onWalk} />);
    await fireEvent.changeText(screen.getByLabelText("Step 1: your query"), "SELECT surname FROM students ORDER BY surname");
    // Checked once the learner asks to be walked through, as on the website.
    expect(screen.queryByText("Check this step")).toBeNull();
    await fireEvent.press(screen.getByText("Walk me through it"));
    await fireEvent.press(screen.getByText("Check this step"));
    await waitFor(() => expect(screen.getByText("That is it")).toBeTruthy());
    expect(onWalk).toHaveBeenCalledWith({ part: "step", index: 0, column: 0, value: JSON.stringify({ columns: ["surname"], rows: [["Adeyemi"], ["Eze"]] }) });
  });
});

describe("the SQL step marked in the review", () => {
  test("shows why it is not right, the rows marked, a query that gives them and the rows wanted", async () => {
    const t = task();
    const reveal = {
      practical: { aim: t.aim, dataset: t.dataset, rubric: [], precautions: [], steps: [{ prompt: "List the SS2B surnames, A to Z.", kind: "sql", marks: 2,
        sql: { order: "ordered", columns: "ordered", query: "SELECT surname FROM students WHERE class = 'SS2B' ORDER BY surname;", expected: { columns: ["surname"], rows: [["Adeyemi"], ["Eze"]] } } }] },
      score: 0, max: 2, self_marks: null, check: { table: null, graph: null, score: 0, marks: 2, steps: [{ checked: true, correct: false, score: 0, marks: 2 }] },
    } as unknown as PracticalReveal;
    const answer = JSON.stringify({ steps: ["SELECT surname FROM students"], results: [{ columns: ["surname"], rows: [["Eze"], ["Adeyemi"]] }] });
    await render(<PracticalMarks task={t} reveal={reveal} answer={answer} />);
    expect(screen.getByText(/the right rows, in the wrong order/)).toBeTruthy();
    expect(screen.getByText("SELECT surname FROM students")).toBeTruthy();
    expect(screen.getByText("SELECT surname FROM students WHERE class = 'SS2B' ORDER BY surname;")).toBeTruthy();
    // In order, as the step asks, neither row is where it should be.
    expect(screen.getByLabelText("Eze: not a row wanted")).toBeTruthy();
    expect(screen.getByLabelText("The rows wanted")).toBeTruthy();
  });

  test("a query that did not run, or gave rows not wanted, is said so", async () => {
    const t = task();
    const full = { steps: [{ prompt: "p", kind: "sql", marks: 2, sql: { order: "any", columns: "ordered", expected: { columns: ["surname"], rows: [["Adeyemi"], ["Eze"]] } } }] };
    const check = { steps: [{ checked: true, correct: false, score: 0, marks: 2 }] };
    const reveal = { practical: full, check, score: 0, max: 2, self_marks: null } as unknown as PracticalReveal;
    await render(<PracticalMarks task={t} reveal={reveal} answer={JSON.stringify({ steps: ["SELEC"] })} />);
    expect(screen.getByText("Not right. It gave no rows: it did not run.")).toBeTruthy();
    await render(<PracticalMarks task={t} reveal={reveal} answer={JSON.stringify({ steps: ["q"], results: [{ columns: ["surname"], rows: [["Eze"], ["Okafor"]] }] })} />);
    expect(screen.getByText("Not right. 1 of the 2 rows wanted is missing, and 1 of yours is not wanted.")).toBeTruthy();
  });
});
