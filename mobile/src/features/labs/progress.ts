// How far a learner has got in the labs that keep their progress on the
// device (photosynthesis, electricity, the computer labs), as the website
// keeps it in the browser (web/src/complabs/progress.ts: the same shape and
// the same rules, so the two say the same about one learner). Kept in
// AsyncStorage under the signed-in person's id, so two learners sharing a
// phone do not see each other's. Not on the server yet: the website's
// progress is not either (docs/computer-labs.md, "Open decisions"), so a
// learner's phone and computer each keep their own.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { api } from "@/api/client";
import type { Store } from "@/features/prep/outbox";

export interface LabProgress {
  /** Practice rounds finished. */
  rounds: number;
  /** Mastery checks tried, and when one was passed (an ISO date), if ever. */
  checks: number;
  mastered: string | null;
}

export type Progress<Id extends string = string> = Partial<Record<Id, LabProgress>>;
export type Outcome = { kind: "practice" } | { kind: "check"; passed: boolean };

const none: LabProgress = { rounds: 0, checks: 0, mastered: null };

/** What an outcome makes of a lab's progress. Mastery, once reached, stays. */
export function after(p: LabProgress | undefined, outcome: Outcome, now: Date): LabProgress {
  const was = p ?? none;
  if (outcome.kind === "practice") return { ...was, rounds: was.rounds + 1 };
  return { ...was, checks: was.checks + 1, mastered: was.mastered ?? (outcome.passed ? now.toISOString() : null) };
}

/** Whether a lab has been started at all (a round or a check). */
export const started = (p: LabProgress | undefined) => !!p && (p.rounds > 0 || p.checks > 0);

/** The state a card shows: Mastered, In progress or Not started. */
export function stateOf(p: LabProgress | undefined): "mastered" | "started" | "none" {
  if (p?.mastered) return "mastered";
  return started(p) ? "started" : "none";
}

/** A set of labs' progress under a name of its own ("photosynthesis",
 * "electricity", "computer-labs"). The store is injected (AsyncStorage in
 * the app, a Map in the tests). Reads are cached in memory per person, so
 * every screen showing the same labs sees one object until a save, and a
 * save tells every screen at once. */
export function progressStore<Id extends string>(name: string, store: Store = AsyncStorage) {
  const keyOf = (userId: number) => `danitex.${name}.${userId}`;
  const cache = new Map<number, Progress<Id>>();
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((l) => l());

  async function read(userId: number): Promise<Progress<Id>> {
    const had = cache.get(userId);
    if (had) return had;
    let value: Progress<Id> = {};
    try {
      const text = await store.getItem(keyOf(userId));
      const parsed: unknown = text ? JSON.parse(text) : null;
      if (parsed && typeof parsed === "object") value = parsed as Progress<Id>;
    } catch {
      // Unreadable or corrupt: start again rather than fail the screen.
    }
    // A save may have landed while this read was waiting: keep the save's.
    if (!cache.has(userId)) cache.set(userId, value);
    return cache.get(userId)!;
  }

  async function save(userId: number, lab: Id, outcome: Outcome, now = new Date()): Promise<Progress<Id>> {
    const all = await read(userId);
    const next = { ...all, [lab]: after(all[lab], outcome, now) } as Progress<Id>;
    cache.set(userId, next);
    tell();
    try { await store.setItem(keyOf(userId), JSON.stringify(next)); } catch { /* kept in memory for this run */ }
    return next;
  }

  function subscribe(on: () => void) {
    listeners.add(on);
    return () => { listeners.delete(on); };
  }

  /** Every lab's progress for the signed-in person, and how to add to it. */
  function use(): { progress: Progress<Id>; record: (lab: Id, outcome: Outcome) => void } {
    const id = useMyId();
    const [, setLoaded] = useState(0);
    // The first read is from storage (async); after it the cache answers.
    useEffect(() => {
      if (id === undefined || cache.has(id)) return;
      let on = true;
      read(id).then(() => { if (on) setLoaded((n) => n + 1); });
      return () => { on = false; };
    }, [id]);
    const progress = useSyncExternalStore(subscribe, () => (id === undefined ? EMPTY : cache.get(id) ?? EMPTY)) as Progress<Id>;
    const record = useCallback((lab: Id, outcome: Outcome) => { if (id !== undefined) void save(id, lab, outcome); }, [id]);
    return { progress, record };
  }

  return { read, save, use, /** for tests */ forget: () => cache.clear() };
}

const EMPTY = {};

/** The signed-in person's id, from the same ["me"] query More and Account use. */
export function useMyId(): number | undefined {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get("/api/v1/auth/me"), staleTime: 5 * 60_000 });
  return me.data?.id;
}
