// Watching a real run of a practical, apart from React: where the player
// is (a frame, or the results at the end), moving through it, where each
// reading is drawn, and the results table set beside the learner's own
// (docs/prep.md#watching-a-real-run). The run itself is written by
// danitex's editors and checked by the server (internal/qbank Run).

import type { PracticalRun, RunReading } from '../api/types';

// A run is its frames, then, when it fills the table in, the results.
export function runLength(run: PracticalRun): number {
  return (run.frames ?? []).length + (hasResults(run) ? 1 : 0);
}

export function hasResults(run: PracticalRun): boolean {
  return (run.table ?? []).length > 0;
}

// isResults: position i is the results at the end, not a frame.
export function isResults(run: PracticalRun, i: number): boolean {
  return hasResults(run) && i === (run.frames ?? []).length;
}

// move goes forward or back one, and stays inside the run.
export function move(run: PracticalRun, i: number, by: 1 | -1): number {
  return Math.min(Math.max(i + by, 0), runLength(run) - 1);
}

// autoplayNext is where playing goes after i: the next position, or null
// at the end, where playing stops rather than starting over.
export function autoplayNext(run: PracticalRun, i: number): number | null {
  return i + 1 < runLength(run) ? i + 1 : null;
}

// How long each frame stays up while playing: long enough to read its
// caption and readings, a little longer for more of them.
export function frameMillis(run: PracticalRun, i: number): number {
  const f = (run.frames ?? [])[i];
  if (!f) return 0;
  const words = f.caption.split(/\s+/).length + (f.readings ?? []).length * 4;
  return Math.min(4000 + words * 250, 12000);
}

// onPicture: a reading with a place is drawn on the picture; the rest are
// listed beside it.
export function onPicture(r: RunReading): r is RunReading & { x: number; y: number } {
  return typeof r.x === 'number' && typeof r.y === 'number';
}

export function readingText(r: RunReading): string {
  return r.unit ? `${r.value} ${r.unit}` : r.value;
}

export interface ResultCell {
  run: string;
  // What the learner wrote in that cell, when the cell was theirs to fill
  // in and they did; null for a given cell or one left empty.
  yours: string | null;
  // Theirs and the run's read as the same number (or the same text).
  same: boolean | null;
}

// results is the run's table cell by cell, with the learner's own value
// beside every cell that was theirs to fill in. Readings differ from run
// to run, so "same" is a comparison, never a mark.
// A text column's cells are compared as text, so "1000001" is not the
// run's "01000001"; kinds are the columns' kinds, in order.
export function results(run: PracticalRun, given: (string[] | null)[] | null | undefined, mine: string[][] | null,
  kinds: readonly (string | undefined)[] = []): ResultCell[][] {
  return (run.table ?? []).map((row, i) => (row ?? []).map((cell, j) => {
    const g = given?.[i]?.[j] ?? '';
    const y = !g && mine ? (mine[i]?.[j] ?? '').trim() : '';
    if (!y) return { run: cell, yours: null, same: null };
    return { run: cell, yours: y, same: kinds[j] === 'text' ? sameText(cell, y) : sameValue(cell, y) };
  }));
}

function sameText(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function sameValue(a: string, b: string): boolean {
  const num = (s: string) => {
    const t = s.trim().replace(/−/g, '-');
    return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t) ? Number(t) : null;
  };
  const x = num(a);
  const y = num(b);
  if (x !== null && y !== null) return x === y;
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}
