// What a query's `meta` may say, and what the app does on coming back to
// the front (app/_layout.tsx): everything on screen is read again, so a
// result, a notice or a list is the server's latest, except two kinds of
// query whose reading again would change what the learner is working on.
//
// - sitting: a sitting in progress (a practice session, a SAT module, a
//   school sheet). Its answers live on the phone until sent; reading the
//   sitting again mid-way would put the server's older copy back over them.
// - dealt: a question the server deals afresh on every request (Prep theory's
//   GET /prep/theory/{subject}/next picks at random). Reading it again deals
//   another question, and the answer being typed would then sit under a
//   question it was not written for. A screenshot or a glance at another
//   app is a trip to the background, so this happened without the learner
//   doing anything. A dealt question changes only when the learner asks for
//   the next one (a new query key), never on its own.
//
// Both also want staleTime: Infinity, so nothing else (a reconnect) reads
// them again either. noPersist keeps a query out of the week-long cache on
// the phone. Declared to TanStack Query (Register), so a misspelt flag is a
// type error rather than a query that is quietly refreshed.
import type { QueryClient } from "@tanstack/react-query";

export type QueryMeta = {
  /** A sitting in progress: never read again on coming back. */
  sitting?: boolean;
  /** Dealt afresh by each request (random or next): never read again on
   * coming back, or the learner gets a different question. */
  dealt?: boolean;
  /** Never kept in the phone's cache. */
  noPersist?: boolean;
};

declare module "@tanstack/react-query" {
  interface Register {
    queryMeta: QueryMeta;
  }
}

/** Whether coming back to the front leaves this query as it is. */
export function keptOnResume(meta: QueryMeta | undefined): boolean {
  return !!(meta?.sitting || meta?.dealt);
}

/** Coming back to the front: what is on screen is read again, except a
 * sitting or a dealt question (above). */
export function refreshOnResume(client: QueryClient): Promise<void> {
  return client.invalidateQueries({ refetchType: "active", predicate: (q) => !keptOnResume(q.meta) });
}
