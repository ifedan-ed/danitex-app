// A subject's mark sheet on the phone: what a typed mark means, the totals,
// and the save queue that keeps every typed mark until the school has it.
//
// The rules are the website's (web/src/staff/sheet.ts, and the API's
// results.CheckCells): a mark is blank or a number from 0 to the
// component's weight with at most two decimal places; a comma is a decimal
// point. The API checks again; these exist so a teacher sees a bad mark as
// it is typed.
//
// Better than the website for a phone: the sheet saves as the teacher types
// (no Save button to forget), and marks typed with no signal are kept on
// the phone (pendingKey) and sent when the connection is back. A save sends
// only marks that differ from the server's, so it never overwrites a mark
// someone else changed meanwhile in another box.
import type { ScoreComponent, Sheet } from "@/api/school";

export type GridStudent = { id: number; name: string; admissionNo: string };

export type Grid = {
  students: GridStudent[];
  components: ScoreComponent[];
  /** What the server has. */
  saved: Record<number, Record<string, number | null>>;
  /** What is in each box now, as typed. */
  typed: Record<number, Record<string, string>>;
};

export function formatMark(v: number | null | undefined): string {
  return v === null || v === undefined ? "" : String(v);
}

export function gridFrom(sheet: Sheet): Grid {
  const components = sheet.components ?? [];
  const g: Grid = { students: [], components, saved: {}, typed: {} };
  for (const r of sheet.rows ?? []) {
    g.students.push({ id: r.student_id, name: r.name ?? "", admissionNo: r.admission_no ?? "" });
    g.saved[r.student_id] = {};
    g.typed[r.student_id] = {};
    for (const c of components) {
      const raw = (r.scores as Record<string, number | null | undefined>)[c.name];
      const v = raw ?? null;
      g.saved[r.student_id][c.name] = v;
      g.typed[r.student_id][c.name] = formatMark(v);
    }
  }
  return g;
}

export type Parsed = { ok: true; value: number | null } | { ok: false; message: string };

export function parseMark(text: string, weight: number): Parsed {
  const t = text.trim().replace(",", ".");
  if (t === "") return { ok: true, value: null };
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(t)) return { ok: false, message: `A number from 0 to ${weight}` };
  if ((t.split(".")[1] ?? "").length > 2) return { ok: false, message: "At most two decimal places" };
  const value = Number(t);
  // In hundredths, as the API compares them.
  if (Math.round(value * 100) > Math.round(weight * 100)) return { ok: false, message: `At most ${weight}` };
  return { ok: true, value };
}

export function setCell(g: Grid, studentId: number, component: string, text: string): Grid {
  return { ...g, typed: { ...g.typed, [studentId]: { ...g.typed[studentId], [component]: text } } };
}

/** A key on the number pad applied to a box's text: a digit, ".", or
 * "back". A key that would make the mark impossible (a third decimal, a
 * second point, more than the weight allows in digits) is refused here, so
 * the pad cannot type a mark the API would refuse. */
export function padKey(text: string, key: string, weight: number): string {
  if (key === "back") return text.slice(0, -1);
  if (key === "clear") return "";
  if (key === ".") return text.includes(".") ? text : (text === "" ? "0." : `${text}.`);
  if (!/^\d$/.test(key)) return text;
  const next = text === "0" ? key : text + key;
  if ((next.split(".")[1] ?? "").length > 2) return text;
  const p = parseMark(next, weight);
  return p.ok ? next : text;
}

export type SaveRow = { student_id: number; scores: Record<string, number | null> };

export function cellError(g: Grid, studentId: number, component: string): string | null {
  const c = g.components.find((x) => x.name === component);
  if (!c) return null;
  const p = parseMark(g.typed[studentId]?.[component] ?? "", c.weight);
  return p.ok ? null : p.message;
}

export function errorCount(g: Grid): number {
  let n = 0;
  for (const s of g.students) for (const c of g.components) if (cellError(g, s.id, c.name)) n++;
  return n;
}

/** The rows to send: only marks that differ from the server's (null clears one). */
export function changes(g: Grid): SaveRow[] {
  const rows: SaveRow[] = [];
  for (const s of g.students) {
    const scores: Record<string, number | null> = {};
    for (const c of g.components) {
      const p = parseMark(g.typed[s.id]?.[c.name] ?? "", c.weight);
      if (!p.ok) continue;
      if (p.value !== (g.saved[s.id]?.[c.name] ?? null)) scores[c.name] = p.value;
    }
    if (Object.keys(scores).length) rows.push({ student_id: s.id, scores });
  }
  return rows;
}

export function changeCount(g: Grid): number {
  return changes(g).reduce((n, r) => n + Object.keys(r.scores).length, 0);
}

/** After the school took `rows`: those marks are now the server's. Marks
 * typed while the save was on its way stay unsaved and go with the next. */
export function markSent(g: Grid, rows: SaveRow[]): Grid {
  const saved = { ...g.saved };
  for (const r of rows) saved[r.student_id] = { ...saved[r.student_id], ...r.scores };
  return { ...g, saved };
}

/** Marks kept on the phone from an earlier visit (not yet sent), put back
 * into a freshly loaded sheet; a student no longer on it is dropped. */
export function applyPending(g: Grid, rows: SaveRow[]): Grid {
  let out = g;
  for (const r of rows) {
    if (!out.typed[r.student_id]) continue;
    for (const [c, v] of Object.entries(r.scores)) {
      if (out.components.some((x) => x.name === c)) out = setCell(out, r.student_id, c, formatMark(v));
    }
  }
  return out;
}

/** Where one sheet's unsent marks are kept on the phone: per school and
 * per person, so marks one teacher left unsent are never put into the
 * sheet, and sent, under another's sign-in (signing out also deletes
 * them, lib/wipe.ts; this holds if that did not run). */
export const pendingKey = (origin: string, userId: number, classSubjectId: number, termId: number) =>
  `dx:marks:${origin}:${userId}:${classSubjectId}:${termId}`;

/** The sheet's query key, shared by the screen that reads it and the saver
 * that writes what the school took back into it. */
export const sheetKey = (classSubjectId: number, termId: number) => ["school", "sheet", classSubjectId, termId] as const;

/** The sheet as the school has it after it took `rows`: the saver writes
 * this into the query cache. Without it the cache (kept on the phone for a
 * week) still held the sheet as first opened, so a sheet reopened, even
 * after a restart, showed the teacher's saved marks gone ("0 of 25
 * complete · All saved", cloud test 2026-11-20). */
export function sheetAfterSave(sheet: Sheet, rows: SaveRow[]): Sheet {
  const by = new Map(rows.map((r) => [r.student_id, r.scores]));
  return {
    ...sheet,
    rows: (sheet.rows ?? []).map((r) => {
      const sent = by.get(r.student_id);
      return sent ? { ...r, scores: { ...r.scores, ...sent } } : r;
    }),
  };
}

/** A fresh copy of the sheet from the school, with the marks still unsent
 * on top: on opening, those the phone kept from an earlier visit; later
 * (the school's copy read again), those typed on screen and not yet sent,
 * so a reload never takes a mark from under the teacher's fingers. */
export function withUnsent(sheet: Sheet, unsent: SaveRow[]): Grid {
  return applyPending(gridFrom(sheet), unsent);
}

/** The student's total of the marks now in their boxes; null with none. */
export function rowTotal(g: Grid, studentId: number): number | null {
  let total = 0;
  let any = false;
  for (const c of g.components) {
    const p = parseMark(g.typed[studentId]?.[c.name] ?? "", c.weight);
    if (p.ok && p.value !== null) { total += p.value; any = true; }
  }
  return any ? Math.round(total * 100) / 100 : null;
}

/** The most a student can score: the components' weights added up. */
export function maxTotal(g: Grid): number {
  return Math.round(g.components.reduce((n, c) => n + c.weight, 0) * 100) / 100;
}

/** Whether a student has a mark in every component. */
export function isComplete(g: Grid, studentId: number): boolean {
  return g.components.every((c) => {
    const p = parseMark(g.typed[studentId]?.[c.name] ?? "", c.weight);
    return p.ok && p.value !== null;
  });
}

export function completeCount(g: Grid): number {
  return g.students.filter((s) => isComplete(g, s.id)).length;
}

/** The next box after (student, component) in reading order: the next
 * component, then the next student's first; null at the very end. */
export function nextBox(g: Grid, row: number, col: number): [number, number] | null {
  if (col + 1 < g.components.length) return [row, col + 1];
  if (row + 1 < g.students.length) return [row + 1, 0];
  return null;
}

/** The next box with no mark yet after (student, component), in reading
 * order; null when every later box has one. Next moves here, not to the
 * next box: typing a class's exam marks into a sheet whose CAs were in
 * moved from one student's Exam to the next one's CA1, and the next mark
 * typed replaced that CA1. */
export function nextGap(g: Grid, row: number, col: number): [number, number] | null {
  for (let at = nextBox(g, row, col); at; at = nextBox(g, at[0], at[1])) {
    const s = g.students[at[0]];
    if ((g.typed[s.id]?.[g.components[at[1]].name] ?? "") === "") return at;
  }
  return null;
}

/** Where results stand, and what that lets this person do (the API's
 * results.ChangeAllowed): change freely, change with a reason (an admin
 * changing approved or released results; audited), or not at all. */
export type EditRule = { mode: "open" | "reason" | "locked"; note: string | null };

export function editRule(status: string, admin: boolean): EditRule {
  switch (status) {
    case "submitted":
      return admin
        ? { mode: "open", note: "Submitted for approval. As a school admin you may still change them." }
        : { mode: "locked", note: "Submitted for approval. Ask a school admin to return them if something needs changing." };
    case "approved":
    case "released":
      return admin
        ? { mode: "reason", note: `These results are ${status}. A change needs a reason, kept in the audit log.` }
        : { mode: "locked", note: `These results are ${status}. Only a school admin may change them now.` };
    default:
      return { mode: "open", note: null };
  }
}

const STATUS: Record<string, string> = { draft: "Draft", submitted: "Submitted", approved: "Approved", released: "Released" };
export const statusLabel = (s: string) => STATUS[s] ?? s;
export const statusTone = (s: string): "neutral" | "info" | "ok" | "brand" =>
  s === "released" ? "ok" : s === "approved" ? "brand" : s === "submitted" ? "info" : "neutral";
