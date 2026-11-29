// A practical's rules in the browser, apart from React: the learner's
// working (table cells, plotted points, axes, steps, precautions), turning
// it into the answer the API stores (qbank.PracticalAnswer, as JSON) and
// back, reading a point typed at the keyboard, and drawing the graph's
// scale. The marking itself is the server's (internal/qbank Check).

import type { Point, PublicGraph, PublicPractical } from '../api/types';
import type { StoredFigure } from '../labs/construction';
import type { SqlRows } from './sqlRows';

export interface Working {
  // Rows × columns, as the table has them; a given cell stays ''.
  table: string[][];
  xAxis: string;
  yAxis: string;
  points: Point[];
  // A bar or pie chart: the value given each category, as typed.
  values: string[];
  // One per step: an sql step's text is its query.
  steps: string[];
  // An sql step's rows from its last run of the query as it stands; null
  // until it is run, and again once the query is changed.
  results: (SqlRows | null)[];
  // A sheet step's cells as the learner filled them, by name.
  sheets: Record<string, string>[];
  precautions: string;
  // A construction practical: what is drawn on the sheet, as strokes; null
  // until something is.
  figure: StoredFigure | null;
}

// isChart: a bar or pie chart, answered with a value per category rather
// than plotted points.
export function isChart(g: PublicGraph | null | undefined): boolean {
  return g?.kind === 'bar' || g?.kind === 'pie';
}

export function emptyWorking(p: PublicPractical): Working {
  const rows = p.table?.rows ?? [];
  const cols = p.table?.columns?.length ?? 0;
  return {
    table: rows.map(() => Array.from({ length: cols }, () => '')),
    xAxis: '', yAxis: '', points: [],
    values: (p.graph?.categories ?? []).map(() => ''),
    steps: (p.steps ?? []).map(() => ''),
    results: (p.steps ?? []).map(() => null),
    sheets: (p.steps ?? []).map(() => ({})),
    precautions: '',
    figure: null,
  };
}

interface StoredAnswer {
  table?: string[][];
  graph?: { x_axis?: string; y_axis?: string; points?: Point[]; values?: string[] };
  steps?: string[];
  results?: (SqlRows | null)[];
  sheets?: (Record<string, string> | null)[];
  precautions?: string;
  figure?: StoredFigure;
}

// workingFrom reads a stored answer back (a reload, another device); one
// that cannot be read starts empty rather than failing the page.
export function workingFrom(p: PublicPractical, raw: string | null): Working {
  const w = emptyWorking(p);
  if (!raw) return w;
  let a: StoredAnswer;
  try {
    a = JSON.parse(raw) as StoredAnswer;
  } catch {
    return w;
  }
  (a.table ?? []).forEach((row, i) => row.forEach((cell, j) => {
    if (w.table[i] && j < w.table[i].length) w.table[i][j] = cell;
  }));
  w.xAxis = a.graph?.x_axis ?? '';
  w.yAxis = a.graph?.y_axis ?? '';
  w.points = (a.graph?.points ?? []).filter((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y));
  (a.graph?.values ?? []).forEach((v, i) => {
    if (i < w.values.length && typeof v === 'string') w.values[i] = v;
  });
  (a.steps ?? []).forEach((s, i) => {
    if (i < w.steps.length) w.steps[i] = s;
  });
  (a.results ?? []).forEach((r, i) => {
    if (i < w.results.length && p.steps?.[i]?.kind === 'sql' && r && Array.isArray(r.columns) && Array.isArray(r.rows)) w.results[i] = r;
  });
  (a.sheets ?? []).forEach((cells, i) => {
    if (i < w.sheets.length && p.steps?.[i]?.kind === 'sheet' && cells && typeof cells === 'object') {
      w.sheets[i] = Object.fromEntries(Object.entries(cells).filter(([, v]) => typeof v === 'string'));
    }
  });
  w.precautions = a.precautions ?? '';
  if (p.lab?.kind === 'construction' && Array.isArray(a.figure?.items) && a.figure.items.length > 0) w.figure = a.figure;
  return w;
}

// answerOf is the JSON the API stores. Only what the learner wrote is
// sent: given cells are blank, trailing empties dropped, text trimmed.
export function answerOf(p: PublicPractical, w: Working): string {
  const out: StoredAnswer = {};
  if (p.table) {
    const rows = w.table.map((row, i) => row.map((cell, j) => (p.table?.rows?.[i]?.[j] ? '' : cell.trim())));
    if (rows.some((r) => r.some((c) => c !== ''))) out.table = rows;
  }
  if (p.graph && isChart(p.graph)) {
    const values = w.values.map((v) => v.trim());
    while (values.length > 0 && values[values.length - 1] === '') values.pop();
    if (values.length > 0) out.graph = { values };
  } else if (p.graph && (w.points.length > 0 || w.xAxis || w.yAxis)) {
    out.graph = { points: w.points };
    if (p.graph.choose_axes) {
      out.graph.x_axis = w.xAxis;
      out.graph.y_axis = w.yAxis;
    }
  }
  const steps = w.steps.map((s) => s.trim());
  while (steps.length > 0 && steps[steps.length - 1] === '') steps.pop();
  if (steps.length > 0) out.steps = steps;
  // An sql step's rows, and a sheet step's filled cells, one per step.
  const results = (p.steps ?? []).map((s, i) => (s.kind === 'sql' ? w.results[i] ?? null : null));
  while (results.length > 0 && results[results.length - 1] === null) results.pop();
  if (results.length > 0) out.results = results;
  const sheets = (p.steps ?? []).map((s, i) => {
    if (s.kind !== 'sheet') return null;
    const given = s.sheet?.cells ?? {};
    const cells = Object.entries(w.sheets[i] ?? {}).filter(([k, v]) => v.trim() !== '' && !(k in given));
    return cells.length > 0 ? Object.fromEntries(cells) : null;
  });
  while (sheets.length > 0 && sheets[sheets.length - 1] === null) sheets.pop();
  if (sheets.length > 0) out.sheets = sheets;
  if (p.asks_precautions && w.precautions.trim()) out.precautions = w.precautions.trim();
  // The drawing goes with the answer, for whoever marks or reviews it.
  if (p.lab?.kind === 'construction' && w.figure && w.figure.items.length > 0) out.figure = w.figure;
  return JSON.stringify(out);
}

export function isBlank(p: PublicPractical, w: Working): boolean {
  return answerOf(p, w) === '{}';
}

// What is still to do, said plainly before the learner submits: the first
// answer counts, so a forgotten part is worth a warning.
export function missingParts(p: PublicPractical, w: Working): string[] {
  const out: string[] = [];
  const blanks = (p.table?.rows ?? []).flatMap((row, i) => (row ?? []).map((given, j) => (!given && !w.table[i]?.[j]?.trim() ? 1 : 0)));
  const empty = blanks.reduce((a: number, b: number) => a + b, 0);
  if (empty > 0) out.push(empty === 1 ? '1 box in the table is empty' : `${empty} boxes in the table are empty`);
  if (p.graph && isChart(p.graph)) {
    const left = w.values.filter((v) => !v.trim()).length;
    if (left > 0) out.push(`${left} of ${w.values.length} chart values are not given`);
  } else if (p.graph) {
    if (p.graph.choose_axes && (!w.xAxis || !w.yAxis)) out.push('The axes are not chosen');
    if (w.points.length < p.graph.points_expected) out.push(`Only ${w.points.length} of ${p.graph.points_expected} points are plotted`);
  }
  const kinds = (p.steps ?? []).map((s) => s.kind);
  const steps = w.steps.filter((s, i) => kinds[i] !== 'sheet' && !s.trim()).length;
  if (steps > 0) out.push(steps === 1 ? '1 question is not answered' : `${steps} questions are not answered`);
  const cells = (p.steps ?? []).reduce((n, s, i) => n + (s.sheet?.targets ?? []).filter((t) => !(w.sheets[i]?.[t.cell] ?? '').trim()).length, 0);
  if (cells > 0) out.push(cells === 1 ? '1 worksheet cell is not filled in' : `${cells} worksheet cells are not filled in`);
  if (p.asks_precautions && !w.precautions.trim()) out.push('The precautions are not written');
  return out;
}

// readNumber reads what a learner types: "12.5", "-3", "−3" (a typographic
// minus), "1.2e-3". Not "1,5": the server refuses a comma too.
export function readNumber(s: string): number | null {
  const t = s.trim().replace(/−/g, '-').replace(/\s+/g, '');
  if (t === '' || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

export type PointRead = { ok: true; point: Point } | { ok: false; message: string };

// readPoint is a point typed at the keyboard, which must be on the graph.
export function readPoint(xs: string, ys: string, g: PublicGraph, plotted: readonly Point[]): PointRead {
  const x = readNumber(xs);
  const y = readNumber(ys);
  if (x === null || y === null) return { ok: false, message: 'Type a number for each of x and y.' };
  if (x < g.x.min || x > g.x.max || y < g.y.min || y > g.y.max) {
    return { ok: false, message: `That point is off the graph: x runs ${g.x.min} to ${g.x.max}, y ${g.y.min} to ${g.y.max}.` };
  }
  if (plotted.length >= 100) return { ok: false, message: 'That is as many points as a graph takes.' };
  if (plotted.some((p) => p.x === x && p.y === y)) return { ok: false, message: 'That point is plotted already.' };
  return { ok: true, point: { x, y } };
}

// ticks are round-numbered marks along an axis, about `count` of them.
export function ticks(min: number, max: number, count = 5): number[] {
  const span = max - min;
  if (!(span > 0)) return [min];
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

// scale maps a value on an axis to a position along `length` pixels.
export function scale(v: number, min: number, max: number, length: number): number {
  return ((v - min) / (max - min)) * length;
}

// fromPixels is the reverse, for a click on the graph, rounded to a sensible
// number of places for the axis.
export function fromPixels(px: number, min: number, max: number, length: number): number {
  const v = min + (px / length) * (max - min);
  const step = (max - min) / 200;
  const places = Math.max(0, -Math.floor(Math.log10(step)));
  return Number(v.toFixed(Math.min(places, 10)));
}

// marks is a mark as people write it: 2, 1.5.
export function marks(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

// halves is 0, 0.5, … up to max: the marks a criterion can be given.
export function halves(max: number): number[] {
  return Array.from({ length: max * 2 + 1 }, (_, i) => i / 2);
}

// shownExpected is a cell's expected value as the review shows it: the
// number, or the first of a text cell's accepted answers.
export function shownExpected(v: number | string | string[] | null | undefined): string {
  if (v === null || v === undefined) return '';
  return Array.isArray(v) ? (v[0] ?? '') : String(v);
}

export function axisName(label: string, unit?: string): string {
  return unit ? `${label} (${unit})` : label;
}
