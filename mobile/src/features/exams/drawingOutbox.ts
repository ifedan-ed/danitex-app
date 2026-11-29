// An exam's drawings waiting to reach the server, kept on the phone as its
// text answers are (outbox.ts, same rules): a weak connection or a closed
// app loses nothing, and the student carries on while it waits.
//
// Per attempt, never per exam, for the same reason as the answers. Each
// drawing is known by the key the phone gave it, and only its latest change
// waits: a drawing redrawn while offline is sent once, as it now is, and
// one removed after it was drawn waits as a removal. Each is stamped with
// when it was made (saved_at, on the server's clock); the server ignores a
// copy older than what it has, so a late one never replaces a newer.
//
// The pictures are kept one to a row: AsyncStorage on Android reads a row
// whole into a window of about 2 MB, and a handful of drawings in one row
// could pass it. The list of what waits, in order, is a small row of its own.
import AsyncStorage from "@react-native-async-storage/async-storage";

import { ApiError } from "@/api/client";
import type { KeyValue } from "./outbox";

export interface WaitingDrawing {
  attemptId: number;
  question_id: number;
  key: string;
  op: "put" | "delete";
  /** The PNG, base64; puts only. */
  image?: string;
  /** The pad's strokes; puts only. */
  strokes?: unknown;
  saved_at: string;
}

type Entry = Pick<WaitingDrawing, "question_id" | "key" | "op" | "saved_at">;

export interface DrawingStore {
  put(w: WaitingDrawing): Promise<void>;
  /** Everything waiting for the attempt, oldest change first. */
  list(attemptId: number): Promise<WaitingDrawing[]>;
  /** Forgets what was sent, unless it changed again since (a newer saved_at). */
  remove(attemptId: number, sent: WaitingDrawing): Promise<void>;
}

const indexKey = (attemptId: number) => `dx:exam:drawings:${attemptId}`;
const rowKey = (attemptId: number, e: Pick<Entry, "question_id" | "key">) => `dx:exam:drawing:${attemptId}:${e.question_id}:${e.key}`;
const same = (a: Pick<Entry, "question_id" | "key">, b: Pick<Entry, "question_id" | "key">) => a.question_id === b.question_id && a.key === b.key;

export function storedDrawings(kv: KeyValue = AsyncStorage): DrawingStore {
  // One change at a time, as outbox.ts: the index is read, changed and
  // written back, and two saves close together must not lose each other.
  let turn: Promise<unknown> = Promise.resolve();
  const inTurn = <T,>(fn: () => Promise<T>): Promise<T> => {
    const next = turn.then(fn, fn);
    turn = next.catch(() => undefined);
    return next;
  };
  const readIndex = async (attemptId: number): Promise<Entry[]> => {
    try {
      const raw = await kv.getItem(indexKey(attemptId));
      const rows: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(rows) ? (rows as Entry[]) : [];
    } catch {
      return [];
    }
  };
  const writeIndex = (attemptId: number, rows: Entry[]) =>
    rows.length ? kv.setItem(indexKey(attemptId), JSON.stringify(rows)) : kv.removeItem(indexKey(attemptId));
  return {
    put: (w) => inTurn(async () => {
      // The picture first: an index naming a row that is not there yet
      // would be read as nothing waiting.
      await kv.setItem(rowKey(w.attemptId, w), JSON.stringify(w));
      const rows = (await readIndex(w.attemptId)).filter((r) => !same(r, w));
      rows.push({ question_id: w.question_id, key: w.key, op: w.op, saved_at: w.saved_at });
      await writeIndex(w.attemptId, rows);
    }),
    list: (attemptId) => inTurn(async () => {
      const out: WaitingDrawing[] = [];
      for (const e of await readIndex(attemptId)) {
        try {
          const raw = await kv.getItem(rowKey(attemptId, e));
          if (raw) out.push(JSON.parse(raw) as WaitingDrawing);
        } catch {
          // A row that cannot be read is skipped, not the whole outbox.
        }
      }
      return out;
    }),
    remove: (attemptId, sent) => inTurn(async () => {
      const rows = await readIndex(attemptId);
      const left = rows.filter((r) => !(same(r, sent) && r.saved_at === sent.saved_at));
      if (left.length === rows.length) return;
      await writeIndex(attemptId, left);
      await kv.removeItem(rowKey(attemptId, sent));
    }),
  };
}

let shared: DrawingStore | null = null;
export function drawingStore(): DrawingStore {
  return (shared ??= storedDrawings());
}

// Refusals that will never change: time is up, the attempt is over or on
// another device (409), a drawing or question the server will not take
// (422, 404), or a picture too big (413). The drawing is dropped rather
// than tried for ever. A pause (423), a server error and no connection are
// tried again.
function permanent(err: unknown): boolean {
  return err instanceof ApiError && [404, 409, 413, 422].includes(err.status);
}

export interface DrawingSendResult {
  sent: number;
  dropped: number;
  error: unknown;
}

/** Sends an attempt's waiting drawings one by one, oldest change first.
 * A refused one is dropped and the rest still go (one drawing over the cap
 * must not hold back the others); a connection lost or a pause stops, and
 * everything not sent waits for the next time. */
export async function flushDrawings(store: DrawingStore, attemptId: number,
  send: (w: WaitingDrawing) => Promise<unknown>): Promise<DrawingSendResult> {
  const out: DrawingSendResult = { sent: 0, dropped: 0, error: null };
  for (const w of await store.list(attemptId)) {
    try {
      await send(w);
      out.sent++;
      await store.remove(attemptId, w);
    } catch (err) {
      out.error = err;
      if (!permanent(err)) return out;
      out.dropped++;
      await store.remove(attemptId, w);
    }
  }
  return out;
}
