// A practical's working on the phone, apart from the screen: the table's
// cells, the graph's points typed as pairs (a phone has no graph paper to
// click on; the website also takes points typed at the keyboard), the
// chart's values, the steps (an SQL step's text is its query, with the
// rows its last run gave; a sheet step's worksheet is its cells) and the
// precautions, turned into the answer the API stores
// (qbank.PracticalAnswer as JSON), exactly as the website's
// web/src/prep/practical.ts writes it so either can read the other's.
// Marking is the server's (internal/qbank Check).
import type { Practical } from "@/api/prep";
import { readPoint, type PointRead } from "../../../../web/src/prep/practical";
import type { SqlRows } from "../../../../web/src/prep/sqlRows";
import type { StoredFigure } from "@/features/labs/bench/construction";

export interface Working {
  table: string[][];
  xAxis: string;
  yAxis: string;
  points: { x: number; y: number }[];
  values: string[];
  steps: string[];
  /** An SQL step's rows from the last run of its query as it stands;
   * null until it is run, and again once the query is changed. */
  results: (SqlRows | null)[];
  /** A sheet step's cells as the learner filled them, by name. */
  sheets: Record<string, string>[];
  precautions: string;
  /** A construction practical: what is drawn on the sheet, as strokes;
   * null until something is. */
  figure: StoredFigure | null;
}

export function isChart(p: Practical): boolean {
  return p.graph?.kind === "bar" || p.graph?.kind === "pie";
}

/** Whether a practical has a graph to draw (a plotted one or a chart). */
export function hasGraph(p: Practical): boolean {
  return !!p.graph && (p.graph.points_expected > 0 || isChart(p) || !!p.graph.prompt);
}

export function emptyWorking(p: Practical): Working {
  const cols = p.table?.columns?.length ?? 0;
  return {
    table: (p.table?.rows ?? []).map(() => Array.from({ length: cols }, () => "")),
    xAxis: "", yAxis: "", points: [],
    values: (p.graph?.categories ?? []).map(() => ""),
    steps: (p.steps ?? []).map(() => ""),
    results: (p.steps ?? []).map(() => null),
    sheets: (p.steps ?? []).map(() => ({})),
    figure: null,
    precautions: "",
  };
}

interface StoredAnswer {
  table?: string[][];
  graph?: { x_axis?: string; y_axis?: string; points?: { x: number; y: number }[]; values?: string[] };
  steps?: string[];
  results?: (SqlRows | null)[];
  sheets?: (Record<string, string> | null)[];
  precautions?: string;
  figure?: StoredFigure;
}

/** A stored answer read back (the review, or an exam's question reopened);
 * one that cannot be read is an empty working rather than a failed screen
 * (web workingFrom). */
export function workingFrom(p: Practical, raw: string | null | undefined): Working {
  const w = emptyWorking(p);
  if (!raw) return w;
  let a: StoredAnswer;
  try { a = JSON.parse(raw) as StoredAnswer; } catch { return w; }
  if (!a || typeof a !== "object") return w;
  (a.table ?? []).forEach((row, i) => (row ?? []).forEach((cell, j) => { if (w.table[i] && j < w.table[i].length) w.table[i][j] = cell; }));
  w.xAxis = a.graph?.x_axis ?? "";
  w.yAxis = a.graph?.y_axis ?? "";
  w.points = (a.graph?.points ?? []).filter((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y));
  (a.graph?.values ?? []).forEach((v, i) => { if (i < w.values.length && typeof v === "string") w.values[i] = v; });
  (a.steps ?? []).forEach((s, i) => { if (i < w.steps.length && typeof s === "string") w.steps[i] = s; });
  (a.results ?? []).forEach((r, i) => {
    if (i < w.results.length && p.steps?.[i]?.kind === "sql" && r && Array.isArray(r.columns) && Array.isArray(r.rows)) w.results[i] = r;
  });
  (a.sheets ?? []).forEach((cells, i) => {
    if (i < w.sheets.length && p.steps?.[i]?.kind === "sheet" && cells && typeof cells === "object") {
      w.sheets[i] = Object.fromEntries(Object.entries(cells).filter(([, v]) => typeof v === "string"));
    }
  });
  w.precautions = a.precautions ?? "";
  if (p.lab?.kind === "construction" && Array.isArray(a.figure?.items) && a.figure.items.length > 0) w.figure = a.figure;
  return w;
}

/** A point typed as "0.05, 0.05" (or "0.05 0.05"); null when it is not two numbers. */
export function parsePoint(typed: string): { x: number; y: number } | null {
  const m = /^\s*(-?[\d.]+(?:e-?\d+)?)\s*[,;\s]\s*(-?[\d.]+(?:e-?\d+)?)\s*$/i.exec(typed);
  if (!m) return null;
  const x = Number(m[1]);
  const y = Number(m[2]);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

/** A point typed in the app's one box ("0.05, 0.05", or with a space or a
 * semicolon between), checked as the website checks its two boxes
 * (web/src/prep/practical.ts readPoint): two numbers, on the graph, not
 * plotted already, and not past the most a graph takes. A typographic
 * minus is read, as the website reads it. */
export function readTypedPoint(typed: string, g: NonNullable<Practical["graph"]>, plotted: readonly { x: number; y: number }[]): PointRead {
  const parts = typed.trim().split(/\s*[,;]\s*|\s+/).filter((x) => x !== "");
  if (parts.length !== 2) return { ok: false, message: "Type a number for each of x and y." };
  return readPoint(parts[0]!, parts[1]!, g, plotted);
}

/** A point tapped on the graph: the same checks but the reading, which a
 * tap inside the grid cannot get wrong. */
export function readTappedPoint(pt: { x: number; y: number }, g: NonNullable<Practical["graph"]>, plotted: readonly { x: number; y: number }[]): PointRead {
  return readPoint(String(pt.x), String(pt.y), g, plotted);
}

/** A part's marks as an exam paper prints them: "[2 marks]", "[1 mark]";
 * nothing for a part worth none (web PracticalCard). */
export function marksTag(n: number | null | undefined): string {
  if (!n || n <= 0) return "";
  return `[${marksText(n)} mark${n === 1 ? "" : "s"}]`;
}

/** The JSON the API stores: only what the learner wrote; given cells blank,
 * trailing empty steps dropped, text trimmed (as the website's answerOf). */
export function answerOf(p: Practical, w: Working): string {
  const out: Record<string, unknown> = {};
  if (p.table) {
    const rows = w.table.map((row, i) => row.map((cell, j) => (p.table?.rows?.[i]?.[j] ? "" : cell.trim())));
    if (rows.some((r) => r.some((c) => c !== ""))) out.table = rows;
  }
  if (p.graph && isChart(p)) {
    const values = w.values.map((v) => v.trim());
    while (values.length && values[values.length - 1] === "") values.pop();
    if (values.length) out.graph = { values };
  } else if (p.graph && (w.points.length || w.xAxis || w.yAxis)) {
    const g: Record<string, unknown> = { points: w.points };
    if (p.graph.choose_axes) { g.x_axis = w.xAxis; g.y_axis = w.yAxis; }
    out.graph = g;
  }
  const steps = w.steps.map((s) => s.trim());
  while (steps.length && steps[steps.length - 1] === "") steps.pop();
  if (steps.length) out.steps = steps;
  // An SQL step's rows and a sheet step's filled cells, one per step,
  // null for the others; given cells are the sheet's own, not sent.
  const results = (p.steps ?? []).map((s, i) => (s.kind === "sql" ? w.results[i] ?? null : null));
  while (results.length && results[results.length - 1] === null) results.pop();
  if (results.length) out.results = results;
  const sheets = (p.steps ?? []).map((s, i) => {
    if (s.kind !== "sheet") return null;
    const given = s.sheet?.cells ?? {};
    const cells = Object.entries(w.sheets[i] ?? {}).filter(([k, v]) => v.trim() !== "" && !(k in given));
    return cells.length ? Object.fromEntries(cells) : null;
  });
  while (sheets.length && sheets[sheets.length - 1] === null) sheets.pop();
  if (sheets.length) out.sheets = sheets;
  if (p.asks_precautions && w.precautions.trim()) out.precautions = w.precautions.trim();
  // The drawing goes with the answer, for whoever marks or reviews it.
  if (p.lab?.kind === "construction" && w.figure && w.figure.items.length > 0) out.figure = w.figure;
  return JSON.stringify(out);
}

/** Nothing filled in: an exam sends "" for it, which clears the answer,
 * rather than "{}" (the website's isBlank). */
export function isBlank(p: Practical, w: Working): boolean {
  return answerOf(p, w) === "{}";
}

/** What is still to do, said before submitting: the first answer counts. */
export function missingParts(p: Practical, w: Working): string[] {
  const out: string[] = [];
  let empty = 0;
  (p.table?.rows ?? []).forEach((row, i) => (row ?? []).forEach((given, j) => { if (!given && !w.table[i]?.[j]?.trim()) empty++; }));
  if (empty) out.push(empty === 1 ? "1 box in the table is empty" : `${empty} boxes in the table are empty`);
  if (p.graph && !isChart(p) && p.graph.points_expected > 0 && w.points.length < p.graph.points_expected) {
    out.push(`the graph has ${w.points.length} of ${p.graph.points_expected} points`);
  }
  if (p.graph && isChart(p) && w.values.some((v) => !v.trim())) out.push("the chart has values to fill in");
  const steps = (p.steps ?? []).filter((s, i) => s.kind !== "sheet" && !w.steps[i]?.trim()).length;
  if (steps) out.push(steps === 1 ? "1 step has no answer" : `${steps} steps have no answer`);
  const cells = (p.steps ?? []).reduce((n, s, i) => n + (s.sheet?.targets ?? []).filter((t) => !(w.sheets[i]?.[t.cell] ?? "").trim()).length, 0);
  if (cells) out.push(cells === 1 ? "1 worksheet cell is not filled in" : `${cells} worksheet cells are not filled in`);
  if (p.asks_precautions && !w.precautions.trim()) out.push("no precautions are written");
  return out;
}

/** A mark as people write it: 2, or 1.5. */
export function marksText(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** The marks a rubric criterion can be given: 0, 0.5, … up to its max. */
export function halves(max: number): number[] {
  return Array.from({ length: Math.max(0, Math.round(max * 2)) + 1 }, (_, i) => i / 2);
}

/** Where a practical's marking stands (web/src/prep/PracticalReview.tsx):
 * until the learner has marked the rubric herself the score is not a
 * verdict, so it is shown as what danitex checked and what is left hers. */
export function selfMarkState(r: { score: number; max: number; self_marks?: number[] | null; check: { score: number; marks: number }; practical: { rubric?: { marks: number }[] | null } }):
  { pending: boolean; right: boolean; headline: string; line: string } {
  const rubric = r.practical.rubric ?? [];
  const yours = r.max - r.check.marks;
  const pending = rubric.length > 0 && (r.self_marks === null || r.self_marks === undefined);
  const right = r.max > 0 && r.score * 2 >= r.max;
  const c = r.check;
  if (pending) {
    return {
      pending, right,
      headline: c.marks > 0 ? `danitex marked ${marksText(c.score)} of ${marksText(c.marks)}` : "Mark it yourself",
      line: `${c.marks > 0 ? "The other" : "All"} ${marksText(yours)} ${yours === 1 ? "mark is" : "marks are"} for you to give yourself: compare your answers with the model answer and use the marking guide below.`,
    };
  }
  return {
    pending, right,
    headline: `${marksText(r.score)} of ${marksText(r.max)} marks`,
    line: c.marks > 0 && rubric.length > 0 ? `danitex marked ${marksText(c.score)} of ${marksText(c.marks)}; you gave yourself ${marksText(r.score - c.score)} of ${marksText(yours)}.` : "",
  };
}

/**
 * How many practicals "Practise all" deals for a subject. The subject list's
 * own count is the true one: the topic list counts a practical under each
 * topic it is filed under (so its sum can be too many) and leaves out one
 * filed under no topic (so a subject listed with 1 practical opened onto
 * "No practicals here yet"). The topics' sum is used only when the subject's
 * count was not passed along (a link opened from elsewhere). At most 200, a
 * session's own limit.
 */
export function practicalsToDeal(subjectCount: number, topics: readonly { practicals: number }[]): number {
  const n = subjectCount > 0 ? subjectCount : topics.reduce((sum, t) => sum + t.practicals, 0);
  return Math.min(200, n);
}
