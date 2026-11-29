// The computing practicals' SQL and spreadsheet steps, apart from the
// screen (web/src/prep/SheetStep.tsx, SqlStep.tsx and WorkReview.tsx keep
// these beside their React): how a worksheet's cell shows its value, how
// far a formula is copied down, the line that says an SQL step's rules,
// and what the review says of a query that was not right. The worksheet's
// formulas are the computer lab's engine (features/labs/computer/sheets/
// formula.ts, the website's prep/formula.ts line for line, which is the
// twin of the server's marker); the rows are compared by the website's
// own sqlRows.ts.
import type { Practical } from "@/api/prep";
import { cellName, formatGeneral, shiftFormula, type SheetValue } from "@/features/labs/computer/sheets/formula";
import { compareRows, type SqlRows, type SqlRules } from "../../../../web/src/prep/sqlRows";

type Sheet = NonNullable<NonNullable<Practical["steps"]>[number]["sheet"]>;

/** A value as a narrow cell shows it, to 10 significant digits. */
export function shownValue(v: SheetValue): string {
  switch (v.kind) {
    case "number": return Math.abs(v.num) >= 1e11 ? formatGeneral(v.num) : String(Number(v.num.toPrecision(10)));
    case "text": return v.text;
    case "error": return v.code;
    case "bool": return v.bool ? "TRUE" : "FALSE";
  }
  return "";
}

/** The last row a copy down from (col, row) fills by itself: as far as the
 * data beside it, the nearest column to the left with a given cell in this
 * row down to its last given cell in a row (a fill handle's double-click in
 * Excel). Rows count from 0. */
export function fillDownTo(given: Readonly<Record<string, string>>, col: number, row: number): number {
  for (let c = col - 1; c >= 0; c--) {
    if (!(cellName(c, row) in given)) continue;
    let r = row;
    while (cellName(c, r + 1) in given) r++;
    return r;
  }
  return row;
}

/** The cells after copying the one at (col, row) down to `toRow` (a row
 * number as people count, from 1): its relative references move a row at
 * a time, $ ones stay, and given cells are passed over. */
export function copiedDown(sheet: Sheet, cells: Readonly<Record<string, string>>, col: number, row: number, toRow: number): Record<string, string> {
  const given = sheet.cells ?? {};
  const raw = cells[cellName(col, row)] ?? "";
  const next = { ...cells };
  for (let r = row + 1; r < toRow; r++) {
    const name = cellName(col, r);
    if (name in given) continue;
    next[name] = shiftFormula(raw, r - row, 0);
  }
  return next;
}

/** What an SQL step allows and how its rows are compared, in a line. */
export function rulesLine(rules: SqlRules | undefined): string {
  if (!rules) return "";
  const parts: string[] = [];
  parts.push(rules.modifies
    ? `Change the ${rules.modifies} table with INSERT, UPDATE or DELETE; what is checked is the whole table afterwards.`
    : "One SELECT query.");
  parts.push(rules.order === "ordered" ? "The rows must come in the order asked for." : "The rows may come in any order.");
  if (!rules.modifies) parts.push(rules.columns === "ordered" ? "The columns in the order asked for." : "The columns in any order.");
  return parts.join(" ");
}

/** The line under a run's rows: how many, how many shown, what changed,
 * and whether the query has been changed since. */
export function runLine(r: { total: number; table?: string; note?: string }, shownMax: number, stale: boolean): string {
  const n = r.total;
  return `${r.table ? `The ${r.table} table now: ` : ""}${n} row${n === 1 ? "" : "s"}${n > shownMax ? `, the first ${shownMax} shown` : ""}`
    + `${r.note ? `. ${r.note}` : ""}${stale ? " You have changed the query since: run it again." : ""}`;
}

/** An SQL step marked: the rows wanted, which of the learner's are among
 * them, and why it is not right, in words (web WorkReview SqlReview). */
export function sqlVerdict(task: { expected: { columns: string[] | null; rows: (unknown[] | null)[] | null } } & SqlRules & { tolerance?: number },
  rows: SqlRows | null): { want: SqlRows; rowRight?: boolean[]; why: string } {
  const want: SqlRows = { columns: task.expected.columns ?? [], rows: (task.expected.rows ?? []).map((r) => (r ?? []) as SqlRows["rows"][number]) };
  if (!rows) return { want, why: "It gave no rows: it did not run." };
  const tol = task.tolerance ?? 0;
  const cmp = compareRows(want, rows, task, tol);
  // The right rows in the wrong order is worth saying in so many words.
  if (!cmp.same && task.order === "ordered" && compareRows(want, rows, { ...task, order: "any" }, tol).same) {
    return { want, rowRight: cmp.rowRight, why: "These are the right rows, in the wrong order: the step asks for them in order, so the query needs its ORDER BY." };
  }
  if (rows.columns.length !== want.columns.length) {
    return { want, rowRight: cmp.rowRight, why: `It gave ${rows.columns.length} column${rows.columns.length === 1 ? "" : "s"}; the rows wanted have ${want.columns.length}.` };
  }
  const extra = cmp.rowRight.filter((r) => !r).length;
  return {
    want, rowRight: cmp.rowRight,
    why: `${cmp.missing} of the ${want.rows.length} rows wanted ${cmp.missing === 1 ? "is" : "are"} missing`
      + `${extra > 0 ? `, and ${extra} of yours ${extra === 1 ? "is" : "are"} not wanted` : ""}.`,
  };
}

/** A sheet target's right value as the review shows it. */
export function targetShown(v: unknown): string {
  return typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v);
}
