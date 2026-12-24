// Answers waiting on the phone before the server has them (as the
// website's prep/outbox.ts does in IndexedDB). Every answer goes through
// here first, so a dropped connection never loses one: the player shows it
// as given at once, and it is sent now, or when the app next can. The first
// answer to a question is the one that counts, so a second answer to the
// same question never replaces one already waiting (except in a CBT, where
// the latest answer stands until it is submitted, as in the real test).
//
// The store is injected (AsyncStorage in the app, a Map in the tests), and
// all of it is kept under one key per session.
import AsyncStorage from "@react-native-async-storage/async-storage";

export interface Pending { question_id: number; answer: string; seconds?: number }

export interface Store {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const key = (sessionId: number) => `dx:prep:outbox:${sessionId}`;

export function outbox(store: Store = AsyncStorage) {
  const read = async (sessionId: number): Promise<Pending[]> => {
    try {
      const raw = await store.getItem(key(sessionId));
      const v = raw ? (JSON.parse(raw) as Pending[]) : [];
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  };
  // An answer and an acknowledgement both rewrite the session's whole key.
  // Serialise those small changes, leaving the network outside the queue so
  // the next answer can still be kept while a request is in flight.
  let written = Promise.resolve();
  function write<T>(change: () => Promise<T>): Promise<T> {
    const result = written.then(change);
    written = result.then(() => {}, () => {});
    return result;
  }
  return {
    list: (sessionId: number) => written.then(() => read(sessionId)),
    /** Keep an answer. `replace`: the latest stands (a CBT); otherwise the first does. */
    put(sessionId: number, p: Pending, replace = false): Promise<number> {
      return write(async () => {
        const all = await read(sessionId);
        const i = all.findIndex((x) => x.question_id === p.question_id);
        if (i >= 0 && !replace) return all.length;
        if (i >= 0) all[i] = p; else all.push(p);
        await store.setItem(key(sessionId), JSON.stringify(all));
        return all.length;
      });
    },
    /** A reply to A cannot acknowledge B, or a later Clear answer. */
    drop(sessionId: number, sent: readonly Pending[]): Promise<Pending[]> {
      return write(async () => {
        const batch = new Map(sent.map((a) => [a.question_id, a]));
        const left = (await read(sessionId)).filter((x) => {
          const old = batch.get(x.question_id);
          return !old || x.answer !== old.answer || x.seconds !== old.seconds;
        });
        if (left.length) await store.setItem(key(sessionId), JSON.stringify(left));
        else await store.removeItem(key(sessionId));
        return left;
      });
    },
  };
}

export type Outbox = ReturnType<typeof outbox>;

/** An answer the server refused for good, and why. */
export interface Rejected { answer: Pending; error: unknown }

// Statuses no retry can change on the answers call: 404, the session is not
// (or no longer) this person's; 422, an answer does not fit its question (not
// in the session, a practical's working that cannot be read, more than 2000
// characters). 409 (finished, time up) is the player's to handle, for the
// whole session.
function refusal(error: unknown): 404 | 422 | null {
  const status = (error as { status?: unknown } | null)?.status;
  return status === 404 || status === 422 ? status : null;
}

/** Send what waits for a session through `send` (the answers call, up to
 * 300 at once), dropping what the server took. The server takes a batch
 * whole or not at all, so a batch refused with 422 is halved and each half
 * sent again until the answer it cannot take is alone: that answer is
 * dropped and returned in `rejected`, and the others still go (the website's
 * outboxes drop such a batch too, web/src/prep/outbox.ts). A 404 drops the
 * batch, every answer in it rejected. Any other error, when there is one, is
 * returned rather than thrown: the answers stay waiting and the player says
 * so. */
export async function flush<R extends { question_id: number }>(box: Outbox, sessionId: number, send: (a: Pending[]) => Promise<R[] | null>):
  Promise<{ replies: R[]; error: unknown | null; left: number; rejected: Rejected[] }> {
  const waiting = await box.list(sessionId);
  if (waiting.length === 0) return { replies: [], error: null, left: 0, rejected: [] };
  const replies: R[] = [];
  const rejected: Rejected[] = [];
  const deliver = async (part: Pending[]): Promise<void> => {
    try {
      replies.push(...((await send(part)) ?? []));
      await box.drop(sessionId, part);
    } catch (error) {
      const refused = refusal(error);
      if (refused === 422 && part.length > 1) {
        const half = Math.ceil(part.length / 2);
        await deliver(part.slice(0, half));
        await deliver(part.slice(half));
        return;
      }
      if (refused === null) throw error;
      await box.drop(sessionId, part);
      for (const answer of part) rejected.push({ answer, error });
    }
  };
  let error: unknown | null = null;
  try {
    await deliver(waiting.slice(0, 300));
  } catch (e) {
    error = e;
  }
  const left = await box.list(sessionId);
  // A reply to an answer changed meanwhile is not the newer answer's.
  const newer = new Set(left.map((x) => x.question_id));
  return { replies: replies.filter((x) => !newer.has(x.question_id)), error, left: left.length, rejected };
}
