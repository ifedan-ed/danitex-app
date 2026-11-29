// The drawings of one answer as a screen holds them, apart from the screen:
// what the server sent, with what still waits on the phone laid over it.
import { readDrawing, type Drawing } from "./model";

export interface LocalDrawing {
  key: string;
  /** The strokes, when the phone has them (the student's own). */
  drawing: Drawing | null;
  /** The picture's address, for a drawing seen without its strokes. */
  url?: string;
}

/** A drawing as the API sends it (DrawingOut). */
export interface DrawingRow {
  key: string;
  url: string;
  strokes?: unknown;
  question_id?: number;
}

export function fromRows(rows: readonly DrawingRow[] | null | undefined): LocalDrawing[] {
  return (rows ?? []).map((r) => ({ key: r.key, drawing: readDrawing(r.strokes), url: r.url }));
}

/** A change made on the phone: a drawing saved (drawn or redrawn) or
 * removed. A saved one keeps its place in the list; a new one goes last. */
export function applyChange(list: readonly LocalDrawing[], key: string, drawing: Drawing | null): LocalDrawing[] {
  if (!drawing) return list.filter((d) => d.key !== key);
  const at = list.findIndex((d) => d.key === key);
  if (at < 0) return [...list, { key, drawing }];
  const next = list.slice();
  next[at] = { ...next[at], drawing };
  return next;
}
