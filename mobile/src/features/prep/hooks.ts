// Prep's shared queries and the one way a session is started, so every
// screen asks the same cache keys (Home, Practice and the builder all read
// the subjects once) and every start lands in the player the same way.
import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import type { PrepRequest } from "@/api/prep";
import { useToast } from "@/components/ui";

const TEN_MINUTES = 10 * 60_000;

export function useSubjects() {
  return useQuery({ queryKey: ["qbank", "subjects"], queryFn: () => api.get("/api/v1/qbank/subjects"), staleTime: TEN_MINUTES });
}

export function useTargets() {
  return useQuery({ queryKey: ["qbank", "targets"], queryFn: () => api.get("/api/v1/qbank/targets"), staleTime: TEN_MINUTES });
}

/** A subject's name by id, for rows that carry only the id. */
/** Whether Theory is offered: only where answers are marked (GET
 * /prep/theory's on, docs/theory.md), as the website's Prep home leaves its
 * tile out otherwise. The same key and staleness as Theory's own screen, so
 * opening it reads no more. False while unknown: a tile that appears late
 * is better than one that leads to "coming soon". */
export function useTheoryOn(): boolean {
  const q = useQuery({ queryKey: ["prep", "theory"], queryFn: () => api.get("/api/v1/prep/theory"), staleTime: 5 * 60_000 });
  return q.data?.on === true;
}

export function useSubjectName(): (id: number | null | undefined) => string {
  const s = useSubjects();
  // One function while the list stands, so a list row given it (Saved
  // questions' FlatList) is not drawn again on every render.
  const data = s.data;
  return useCallback((id) => (data ?? []).find((x) => x.id === id)?.name ?? "", [data]);
}

/** Start a session and open it in the player. */
export function useStartSession() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (body: PrepRequest) => api.post("/api/v1/prep/sessions", body),
    onSuccess: (s) => {
      // The player opens on what the server just sent, without asking again.
      qc.setQueryData(["prep", "session", s.id], s);
      qc.invalidateQueries({ queryKey: ["prep", "sessions"] });
      router.push(`/prep/session/${s.id}`);
    },
    onError: (e) => toast((e as Error).message, { error: true }),
  });
}
