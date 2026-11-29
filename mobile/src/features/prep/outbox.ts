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
  const list = async (sessionId: number): Promise<Pending[]> => {
    try {
      const raw = await store.getItem(key(sessionId));
      const v = raw ? (JSON.parse(raw) as Pending[]) : [];
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  };
  return {
    list,
    /** Keep an answer. `replace`: the latest stands (a CBT); otherwise the first does. */
    async put(sessionId: number, p: Pending, replace = false): Promise<void> {
      const all = await list(sessionId);
      const i = all.findIndex((x) => x.question_id === p.question_id);
      if (i >= 0 && !replace) return;
      if (i >= 0) all[i] = p; else all.push(p);
      await store.setItem(key(sessionId), JSON.stringify(all));
    },
    /** Forget the ones the server now has. */
    async drop(sessionId: number, ids: readonly number[]): Promise<void> {
      const left = (await list(sessionId)).filter((x) => !ids.includes(x.question_id));
      if (left.length) await store.setItem(key(sessionId), JSON.stringify(left));
      else await store.removeItem(key(sessionId));
    },
  };
}

export type Outbox = ReturnType<typeof outbox>;

/** Send what waits for a session through `send` (the answers call, up to
 * 300 at once), dropping what the server took. The error, when there is one,
 * is returned rather than thrown: the answers stay waiting and the player
 * says so. */
export async function flush<R extends { question_id: number }>(box: Outbox, sessionId: number, send: (a: Pending[]) => Promise<R[] | null>):
  Promise<{ replies: R[]; error: unknown | null; left: number }> {
  const waiting = await box.list(sessionId);
  if (waiting.length === 0) return { replies: [], error: null, left: 0 };
  try {
    const replies = (await send(waiting.slice(0, 300))) ?? [];
    await box.drop(sessionId, waiting.slice(0, 300).map((w) => w.question_id));
    return { replies, error: null, left: Math.max(0, waiting.length - 300) };
  } catch (error) {
    return { replies: [], error, left: waiting.length };
  }
}
