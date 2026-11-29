// Question packs kept on the phone (docs/prep-packs.md, "Downloads for
// phones"): the pack's document (with its answers when the curator allows
// them offline, answers_offline), and the session started from it while
// there was a signal. The learner then practises with no signal: each
// answer is marked on the phone from the pack's answers, kept in the
// outbox, and sent to that session by question id when the phone is next
// online; the score that counts is the server's. A pack without offline
// answers is still read offline, its answers marked when they reach the
// server.
//
// Kept in AsyncStorage, one key per pack and an index of them; the store
// is injected so the tests use a Map.
import AsyncStorage from "@react-native-async-storage/async-storage";

import type { PackDownload } from "@/api/prep";
import type { Store } from "./outbox";

export interface KeptPack {
  pack: PackDownload;
  /** The session the answers go to, started when the pack was downloaded. */
  sessionId: number;
  downloadedAt: string;
}

const INDEX = "dx:prep:packs";
const one = (id: number) => `dx:prep:pack:${id}`;

export function packStore(store: Store = AsyncStorage) {
  const ids = async (): Promise<number[]> => {
    try { const v = JSON.parse((await store.getItem(INDEX)) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
  };
  return {
    ids,
    async get(id: number): Promise<KeptPack | null> {
      try { const raw = await store.getItem(one(id)); return raw ? (JSON.parse(raw) as KeptPack) : null; } catch { return null; }
    },
    async put(k: KeptPack): Promise<void> {
      await store.setItem(one(k.pack.id), JSON.stringify(k));
      const all = await ids();
      if (!all.includes(k.pack.id)) await store.setItem(INDEX, JSON.stringify([...all, k.pack.id]));
    },
    async remove(id: number): Promise<void> {
      await store.removeItem(one(id));
      await store.setItem(INDEX, JSON.stringify((await ids()).filter((x) => x !== id)));
    },
  };
}

/** Whether the kept copy is older than the pack as published now. */
export function isStale(kept: KeptPack | null, publishedVersion: number): boolean {
  return !!kept && kept.pack.version < publishedVersion;
}

/** The packs list's filters (the website's PacksPage): a subject, an exam
 * (a target slug) and, with an exam, a year. */
export interface PackFilter {
  subjectId?: number;
  target?: string;
  year?: number;
}

/** GET /prep/packs's query for a filter and a page. A year without an exam
 * means nothing to the API, so it is not sent. */
export function packQuery(f: PackFilter, beforeId?: number): { subject_id?: number; target?: string; year?: number; before_id?: number } {
  return {
    ...(f.subjectId ? { subject_id: f.subjectId } : {}),
    ...(f.target ? { target: f.target } : {}),
    ...(f.target && f.year ? { year: f.year } : {}),
    ...(beforeId ? { before_id: beforeId } : {}),
  };
}

/** The years a pack may be filtered by, newest first, from the earliest the
 * website's year box takes: a list to tap on a phone, not a number to type. */
export function packYears(now: Date = new Date(), from = 1950): number[] {
  const out: number[] = [];
  for (let y = now.getFullYear(); y >= from; y--) out.push(y);
  return out;
}
