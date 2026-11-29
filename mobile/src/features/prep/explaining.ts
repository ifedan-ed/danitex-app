// The rules of what follows an explanation (RevealExtras.tsx), pure so
// tests hold them. Copied from web/src/prep/ExplainVideos.tsx (videoLines)
// and web/src/prep/Discussions.tsx (discussionsLabel); keep them in step.
import type { components } from "@/api/schema";

type Explaining = components["schemas"]["ExplainingVideos"];

/** What to show, in order: the question's own videos first, then each topic
 * found, nearest first. At most two topics, so a question filed under many
 * does not bury its explanation. */
export function videoLines(v: Explaining | undefined) {
  const own = v?.question ?? [];
  const topics = (v?.topics ?? []).filter((t) => (t.videos ?? []).length > 0).slice(0, 2);
  return { own, topics };
}

export function discussionsLabel(n: number): string {
  return n === 1 ? "Discussions about this question (1 thread)" : `Discussions about this question (${n} threads)`;
}
