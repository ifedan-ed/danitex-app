// An exam's answers waiting to reach the server, kept on the phone so a
// dropped connection or a closed app loses nothing (the website's
// web/src/exams/outbox.ts, with AsyncStorage for IndexedDB; keep the rules
// in step). Kept per attempt, never per exam: a re-take, or another student
// signing in on a shared phone, must not find or send an earlier attempt's
// answers. The latest answer stands, so a question holds one waiting
// answer, the newest, stamped with when it was given (saved_at); the server
// ignores one older than what it has.
import AsyncStorage from "@react-native-async-storage/async-storage";

import { ApiError } from "@/api/client";
import type { ExamAnswerIn } from "./sitting";

export interface Waiting {
  attemptId: number;
  question_id: number;
  answer: string;
  saved_at: string;
}

export interface AnswerStore {
  put(w: Waiting): Promise<void>;
  list(attemptId: number): Promise<Waiting[]>;
  /** Removes only what was sent: an answer changed while the batch was in
   * flight has a newer saved_at and stays. */
  remove(attemptId: number, sent: readonly Waiting[]): Promise<void>;
}

export interface KeyValue {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const key = (attemptId: number) => `dx:exam:answers:${attemptId}`;

/** One row per attempt holding its waiting answers. Every change reads the
 * row, changes it and writes it back, so changes run one after another
 * (`turn`): two taps close together must not each write back a row without
 * the other's answer. */
export function storedAnswers(kv: KeyValue = AsyncStorage): AnswerStore {
  let turn: Promise<unknown> = Promise.resolve();
  const inTurn = <T,>(fn: () => Promise<T>): Promise<T> => {
    const next = turn.then(fn, fn);
    turn = next.catch(() => undefined);
    return next;
  };
  const read = async (attemptId: number): Promise<Waiting[]> => {
    try {
      const raw = await kv.getItem(key(attemptId));
      const rows: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(rows) ? (rows as Waiting[]) : [];
    } catch {
      return [];
    }
  };
  const write = (attemptId: number, rows: Waiting[]) => (rows.length ? kv.setItem(key(attemptId), JSON.stringify(rows)) : kv.removeItem(key(attemptId)));
  return {
    put: (w) => inTurn(async () => {
      const rows = (await read(w.attemptId)).filter((r) => r.question_id !== w.question_id);
      rows.push(w);
      await write(w.attemptId, rows);
    }),
    list: (attemptId) => inTurn(() => read(attemptId)),
    remove: (attemptId, sent) => inTurn(async () => {
      const gone = new Map(sent.map((w) => [w.question_id, w.saved_at]));
      const rows = await read(attemptId);
      const left = rows.filter((r) => gone.get(r.question_id) !== r.saved_at);
      if (left.length !== rows.length) await write(attemptId, left);
    }),
  };
}

let shared: AnswerStore | null = null;
export function answerStore(): AnswerStore {
  return (shared ??= storedAnswers());
}

// Refusals that will never change (time is up, the attempt was submitted or
// moved, a question not on the paper): the answers are dropped, not retried
// for ever.
function permanent(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 409 || err.status === 422 || err.status === 404);
}

export interface SaveResult<T> {
  sent: number;
  reply: T | null;
  error: unknown;
}

/** Sends an attempt's waiting answers in batches of at most 300 (the API's
 * limit) and forgets each batch once the server has it. */
export async function flushAnswers<T>(store: AnswerStore, attemptId: number, send: (a: ExamAnswerIn[]) => Promise<T>): Promise<SaveResult<T>> {
  const waiting = await store.list(attemptId);
  const out: SaveResult<T> = { sent: 0, reply: null, error: null };
  for (let i = 0; i < waiting.length; i += 300) {
    const batch = waiting.slice(i, i + 300);
    try {
      out.reply = await send(batch.map(({ question_id, answer, saved_at }) => ({ question_id, answer, saved_at })));
      out.sent += batch.length;
      await store.remove(attemptId, batch);
    } catch (err) {
      if (permanent(err)) await store.remove(attemptId, batch);
      out.error = err;
      return out;
    }
  }
  return out;
}
