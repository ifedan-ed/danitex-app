// The learning side's reads, each with its cache key in one place, so two
// screens asking for the same thing share one request and one cached copy
// (and both refresh together). Lessons and books change rarely: they are
// kept fresh for ten minutes and on the phone for a week (app/_layout.tsx),
// so a lesson read once opens again without a connection.
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";

const TEN_MIN = 10 * 60_000;

export const useReadingSubjects = () =>
  useQuery({ queryKey: ["readings", "subjects"], queryFn: () => api.get("/api/v1/readings/subjects"), staleTime: TEN_MIN });

export const useTopics = (subjectId: number) =>
  useQuery({ queryKey: ["qbank", "topics", subjectId], queryFn: () => api.get("/api/v1/qbank/topics", { query: { subject_id: subjectId } }),
    enabled: subjectId > 0, staleTime: TEN_MIN });

export const useReadings = (subjectId: number, targetId?: number) =>
  useQuery({ queryKey: ["readings", "subject", subjectId, targetId ?? 0],
    queryFn: () => api.get("/api/v1/readings", { query: { subject_id: subjectId, ...(targetId ? { target_id: targetId } : {}) } }),
    enabled: subjectId > 0, staleTime: TEN_MIN });

export const useReading = (id: number) =>
  // Its pictures at the phone's size (docs/images.md, Sizes): as sharp on a
  // phone's screen, about half the bytes on a learner's data plan.
  useQuery({ queryKey: ["readings", "one", id], queryFn: () => api.get("/api/v1/readings/{id}", { params: { id }, query: { size: "phone" } }), enabled: id > 0, staleTime: TEN_MIN });

export const useVideoSearch = (q: string, limit = 30) =>
  useQuery({ queryKey: ["videos", "search", q, limit],
    queryFn: () => api.get("/api/v1/videos/search", { query: { q: q || undefined, limit } }),
    // Signed links lapse (docs/videos.md); a list a few minutes old is fine,
    // and the player asks for the video afresh before it plays.
    staleTime: 60_000 });

export const useLibrary = (q: string) =>
  // The shelf stays while a search is asked, rather than a spinner per pause.
  useQuery({ queryKey: ["library", q], queryFn: () => api.get("/api/v1/library", { query: { q: q || undefined } }), staleTime: TEN_MIN, placeholderData: keepPreviousData });

