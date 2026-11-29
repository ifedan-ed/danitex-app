// The atlas's data from the server: the learner's progress (best quizzes,
// flashcards due), a system's flashcards, and the two things it keeps (a
// quiz's result, a card's review). The atlas reads without any of it: the
// drawings and notes are in the app.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

import { api } from "@/api/client";
import type { components } from "@/api/schema";

export type AtlasAttemptIn = Omit<components["schemas"]["AtlasAttemptIn"], "$schema">;
export type AtlasGrade = components["schemas"]["AtlasReviewIn"]["grade"];

export function useAtlasProgress() {
  return useQuery({ queryKey: ["atlas", "progress"], queryFn: () => api.get("/api/v1/atlas/progress"), retry: false, staleTime: 60_000 });
}

export function useAtlasCards(systemId: string) {
  return useQuery({ queryKey: ["atlas", "cards", systemId], queryFn: () => api.get("/api/v1/atlas/cards", { query: { system_id: systemId } }) });
}

export function useQuizDone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AtlasAttemptIn) => api.post("/api/v1/atlas/quiz-attempts", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["atlas", "progress"] }),
  });
}

export function useReview(systemId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ part, grade }: { part: string; grade: AtlasGrade }) =>
      api.post("/api/v1/atlas/cards/{part_id}/review", { system_id: systemId, grade }, { params: { part_id: part } }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["atlas", "progress"] }); },
  });
}

/** Whether the phone asks for less motion (Settings › Accessibility):
 * then the flows stand still, as on the website. */
export function useStill(): boolean {
  const [still, setStill] = useState(false);
  useEffect(() => {
    let on = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (on) setStill(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setStill);
    return () => { on = false; sub.remove(); };
  }, []);
  return still;
}
