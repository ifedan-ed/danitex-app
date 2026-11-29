// Copied from web/src/complabs/sheets/book.ts; keep the two in step.
// The spreadsheet lab's worksheet: what is typed in each cell, how numbers
// are shown, and its chart. The formulas are worked out by danitex's own
// sheet engine (prep/formula.ts, the browser twin of the one that marks
// practicals), so a formula here gives what it gives in Excel or Calc.
// Every operation returns a new worksheet. No React here.

import { Sheet, cellName, columnName, compareValues, formatGeneral, parseCellName, roundExcel, shiftFormula, type SheetValue } from './formula';

export type NumFmt = 'general' | '0' | '0.0' | '0.00' | 'percent' | 'naira';
export const numFmts: Record<NumFmt, string> = {
  general: 'General', '0': 'Number: 0', '0.0': 'Number: 0.0', '0.00': 'Number: 0.00', percent: 'Percentage: 0%', naira: 'Currency: ₦0.00',
};

export type ChartKind = 'column' | 'bar' | 'line' | 'pie';
export const chartKinds: Record<ChartKind, string> = { column: 'Column chart', bar: 'Bar chart', line: 'Line chart', pie: 'Pie chart' };
export interface Chart { kind: ChartKind; labels: string; values: string; title: string }

export interface Book {
  cols: number;
  rows: number;
  // What was typed in each cell: a value, or a formula beginning with =.
  cells: Readonly<Record<string, string>>;
  formats: Readonly<Record<string, NumFmt>>;
  chart: Chart | null;
}

export function bookOf(rows: readonly (readonly (string | number)[])[], size: { cols?: number; rows?: number } = {}): Book {
  const cells: Record<string, string> = {};
  rows.forEach((row, r) => row.forEach((v, c) => { if (String(v) !== '') cells[cellName(c, r)] = String(v); }));
  return { cols: size.cols ?? Math.max(6, ...rows.map((r) => r.length)), rows: size.rows ?? Math.max(10, rows.length + 2), cells, formats: {}, chart: null };
}

export const sheetOf = (b: Book) => new Sheet(b.cols, b.rows, b.cells as Record<string, string>);
export const rawOf = (b: Book, cell: string) => b.cells[cell] ?? '';

export function setCell(b: Book, cell: string, raw: string): Book {
  const cells = { ...b.cells };
  if (raw === '') delete cells[cell]; else cells[cell] = raw;
  return { ...b, cells };
}

// A block of cells, by its corners: columns and rows from 0.
export interface Range { c1: number; r1: number; c2: number; r2: number }

export function rangeOf(a: string, b: string = a): Range | null {
  const x = parseCellName(a.trim().toUpperCase());
  const y = parseCellName(b.trim().toUpperCase());
  if (!x || !y) return null;
  return { c1: Math.min(x.col, y.col), r1: Math.min(x.row, y.row), c2: Math.max(x.col, y.col), r2: Math.max(x.row, y.row) };
}
// A range as it is typed: A2:D6, or one cell.
export function parseRange(text: string): Range | null {
  const parts = text.replace(/\$/g, '').split(':');
  if (parts.length > 2 || parts[0] === undefined) return null;
  return rangeOf(parts[0], parts[1] ?? parts[0]);
}
export const rangeName = (r: Range) => (r.c1 === r.c2 && r.r1 === r.r2 ? cellName(r.c1, r.r1) : `${cellName(r.c1, r.r1)}:${cellName(r.c2, r.r2)}`);
export function cellsOf(r: Range): string[] {
  const out: string[] = [];
  for (let row = r.r1; row <= r.r2; row++) for (let c = r.c1; c <= r.c2; c++) out.push(cellName(c, row));
  return out;
}
const inside = (b: Book, r: Range) => r.c2 < b.cols && r.r2 < b.rows;

// Fill down (Ctrl + D): the top row of the selection is copied into the
// rows under it. A formula's relative references move with it; one with a
// $ stays where it points. Dragging the fill handle does the same.
export function fillDown(b: Book, r: Range): Book | string {
  if (r.r2 === r.r1) return 'Select the cell to copy and the cells under it, then fill down.';
  const cells = { ...b.cells };
  for (let c = r.c1; c <= r.c2; c++) {
    const src = b.cells[cellName(c, r.r1)] ?? '';
    for (let row = r.r1 + 1; row <= r.r2; row++) {
      if (src === '') delete cells[cellName(c, row)];
      else cells[cellName(c, row)] = shiftFormula(src, row - r.r1, 0);
    }
  }
  return { ...b, cells };
}

export function setFormat(b: Book, r: Range, fmt: NumFmt): Book {
  const formats = { ...b.formats };
  for (const cell of cellsOf(r)) {
    if (fmt === 'general') delete formats[cell]; else formats[cell] = fmt;
  }
  return { ...b, formats };
}

const grouped = (n: string) => n.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const fixed = (v: number, places: number) => { const r = roundExcel(v, places); const [i, f] = Math.abs(r).toFixed(places).split('.'); return `${r < 0 ? '-' : ''}${grouped(i as string)}${f ? `.${f}` : ''}`; };

// A value as its cell shows it. The format changes only how a number
// looks: the cell still holds the whole number.
export function shown(v: SheetValue, fmt: NumFmt = 'general'): string {
  switch (v.kind) {
    case 'empty': return '';
    case 'text': return v.text;
    case 'error': return v.code;
    case 'bool': return v.bool ? 'TRUE' : 'FALSE';
    case 'number':
      switch (fmt) {
        case 'general': return Math.abs(v.num) >= 1e11 ? formatGeneral(v.num) : String(Number(v.num.toPrecision(10)));
        case '0': return fixed(v.num, 0);
        case '0.0': return fixed(v.num, 1);
        case '0.00': return fixed(v.num, 2);
        case 'percent': return `${fixed(v.num * 100, 0)}%`;
        case 'naira': return `₦${fixed(v.num, 2)}`;
      }
  }
}

// Sort the rows of a range by one of its columns. Whole rows of the range
// move together, and a formula that moves keeps pointing along its own row.
export function sortRows(b: Book, r: Range, by: number, order: 'asc' | 'desc'): Book | string {
  if (!inside(b, r)) return 'That range is not on the sheet.';
  if (by < r.c1 || by > r.c2) return `Column ${columnName(by)} is not in the range ${rangeName(r)}.`;
  if (r.r2 === r.r1) return 'Select at least two rows to sort.';
  const sheet = sheetOf(b);
  const rows = Array.from({ length: r.r2 - r.r1 + 1 }, (_, i) => r.r1 + i);
  const sorted = [...rows].sort((x, y) => {
    const c = compareValues(sheet.at(by, x), sheet.at(by, y));
    return (order === 'asc' ? c : -c) || x - y;
  });
  const cells = { ...b.cells };
  const formats = { ...b.formats };
  sorted.forEach((from, i) => {
    const to = rows[i] as number;
    for (let c = r.c1; c <= r.c2; c++) {
      const src = b.cells[cellName(c, from)];
      const f = b.formats[cellName(c, from)];
      if (src === undefined) delete cells[cellName(c, to)]; else cells[cellName(c, to)] = shiftFormula(src, to - from, 0);
      if (f === undefined) delete formats[cellName(c, to)]; else formats[cellName(c, to)] = f;
    }
  });
  return { ...b, cells, formats };
}

export interface Series { label: string; value: number }

// What a chart draws: a label and a number from each row (or column) of its two ranges.
export function seriesOf(b: Book, chart: Pick<Chart, 'labels' | 'values'>): Series[] | string {
  const l = parseRange(chart.labels);
  const v = parseRange(chart.values);
  if (!l || !inside(b, l)) return 'The range of labels is not a range on the sheet, such as A2:A6.';
  if (!v || !inside(b, v)) return 'The range of values is not a range on the sheet, such as D2:D6.';
  const ls = cellsOf(l);
  const vs = cellsOf(v);
  if ((l.c1 !== l.c2 && l.r1 !== l.r2) || (v.c1 !== v.c2 && v.r1 !== v.r2)) return 'Each range is one column (or one row) of cells.';
  if (ls.length !== vs.length) return `The labels (${ls.length}) and the values (${vs.length}) must be the same number of cells.`;
  if (vs.length < 2) return 'A chart needs at least two values.';
  const sheet = sheetOf(b);
  const out: Series[] = [];
  for (let i = 0; i < vs.length; i++) {
    const val = sheet.value(vs[i] as string);
    if (val.kind !== 'number') return `${vs[i]} is not a number: a chart's values must be numbers.`;
    out.push({ label: shown(sheet.value(ls[i] as string)), value: val.num });
  }
  return out;
}

export function setChart(b: Book, chart: Chart): Book | string {
  const s = seriesOf(b, chart);
  if (typeof s === 'string') return s;
  if (chart.kind === 'pie' && s.some((x) => x.value < 0)) return 'A pie chart cannot show a negative value.';
  return { ...b, chart: { ...chart, title: chart.title.trim(), labels: rangeName(parseRange(chart.labels) as Range), values: rangeName(parseRange(chart.values) as Range) } };
}
