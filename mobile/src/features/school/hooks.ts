// The School app's shared reads: the school year and term a screen is on,
// and a teacher's classes. Each is cached by react-query (and kept on the
// phone for a week by the root's persister), so the Scores tab opens at
// once, offline too, and refreshes behind.
import { useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";
import { pickSession, pickTerm, today } from "./calendar";

/** enabled: false asks nothing (Home, for anyone but a teacher). */
export function useCalendar(enabled = true) {
  const sessions = useQuery({ queryKey: ["school", "sessions"], queryFn: () => api.get("/api/v1/schools/sessions"), staleTime: 10 * 60_000, enabled });
  const session = pickSession(sessions.data ?? [], today());
  const terms = useQuery({
    queryKey: ["school", "terms", session?.id],
    queryFn: () => api.get("/api/v1/schools/sessions/{id}/terms", { params: { id: session!.id } }),
    enabled: enabled && !!session,
    staleTime: 10 * 60_000,
  });
  const term = pickTerm(terms.data ?? [], today());
  return {
    session, term,
    isPending: sessions.isPending || (!!session && terms.isPending),
    error: sessions.error ?? terms.error,
    refetch: () => Promise.all([sessions.refetch(), terms.refetch()]),
  };
}

/** The classes for Scores. every: the office's list of every class subject
 * with its teacher (school admins only; the API answers 403 to anyone
 * else), rather than only the subjects the person teaches. */
export function useMyClasses(sessionId?: number, termId?: number, every = false) {
  return useQuery({
    queryKey: ["school", "my-classes", sessionId, termId, every],
    queryFn: () => api.get("/api/v1/schools/my-classes", { query: { session_id: sessionId!, term_id: termId, ...(every ? { every: true } : {}) } }),
    enabled: !!sessionId,
  });
}

/** The words of an error for a screen. */
export const errText = (e: unknown) => (e as Error)?.message || "Something went wrong.";
