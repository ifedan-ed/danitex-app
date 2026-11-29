// The cards a post being written shows in its preview (the website's
// Composer Preview): the bank questions, lessons and danitex videos its
// {{question N}}, {{reading N}} and {{video N}} lines name. The thread's
// own cards are used where it has them; only the others are asked for, once
// each list of numbers (react-query keeps them), and a number that cannot
// be read is left out, so the card says it is not available, as the post
// itself would.
import { useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";
import type { ForumThread } from "@/api/learn";
import { splitEmbeds } from "./embeds";

type Cards = Pick<ForumThread, "questions" | "readings" | "videos">;

/** The numbers of each kind the text shows that `have` does not carry. */
export function missingCards(body: string, have?: Partial<Cards>): { questions: number[]; readings: number[]; videos: number[] } {
  const segs = splitEmbeds(body);
  const ids = (kind: "question" | "reading" | "video", got?: Record<string, unknown>) =>
    [...new Set(segs.flatMap((s) => (s.kind === kind ? [s.id] : [])))].filter((id) => !got?.[String(id)]).sort((a, b) => a - b);
  return { questions: ids("question", have?.questions), readings: ids("reading", have?.readings), videos: ids("video", have?.videos) };
}

/** Each id read with `one`, those that fail left out. */
async function each<T>(ids: number[], one: (id: number) => Promise<T>): Promise<Record<string, T>> {
  const out: Record<string, T> = {};
  await Promise.all(ids.map(async (id) => {
    try { out[String(id)] = await one(id); } catch { /* shown as not available */ }
  }));
  return out;
}

export function usePreviewCards(body: string, have?: Partial<Cards>): Cards {
  const need = missingCards(body, have);
  const qs = useQuery({
    queryKey: ["forums", "preview", "questions", need.questions.join(",")], enabled: need.questions.length > 0, staleTime: 300_000,
    queryFn: () => each(need.questions, async (id) => ({ ...(await api.get("/api/v1/qbank/questions/{id}", { params: { id } })), id }) as unknown as Cards["questions"][string]),
  });
  const rs = useQuery({
    queryKey: ["forums", "preview", "readings", need.readings.join(",")], enabled: need.readings.length > 0, staleTime: 300_000,
    queryFn: () => each(need.readings, async (id) => {
      const r = await api.get("/api/v1/readings/{id}", { params: { id } });
      return { id, title: r.title, summary: r.summary, subject_id: r.subject_id } as unknown as Cards["readings"][string];
    }),
  });
  const vs = useQuery({
    queryKey: ["forums", "preview", "videos", need.videos.join(",")], enabled: need.videos.length > 0, staleTime: 300_000,
    queryFn: () => each(need.videos, (id) => api.get("/api/v1/videos/{id}", { params: { id } })),
  });
  return {
    questions: { ...(have?.questions ?? {}), ...(qs.data ?? {}) },
    readings: { ...(have?.readings ?? {}), ...(rs.data ?? {}) },
    videos: { ...(have?.videos ?? {}), ...(vs.data ?? {}) },
  };
}
