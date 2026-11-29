// A result's rules apart from the screen (app/(app)/prep/result/[id].tsx):
// which questions were missed, each with its place in the session, as the
// website's PrepResultPage lists them; and where "Practise my weak topics"
// leads from a CBT subject (web/src/prep/cbt/cbt.ts weakLink); a CBT subject's
// line; where the review's Done leads. Pure.
import type { Result, Session, SessionQuestion } from "@/api/prep";

type CbtSection = NonNullable<NonNullable<Result["cbt"]>["sections"]>[number];

/** The missed questions in the session's order, each with its number (1-based). */
export function missedOf(missed: readonly number[] | null | undefined, questions: readonly SessionQuestion[]): { q: SessionQuestion; n: number }[] {
  const out = new Set(missed ?? []);
  return questions.flatMap((q, i) => (out.has(q.id) ? [{ q, n: i + 1 }] : []));
}

/** The builder, filled in with a CBT subject's weakest topics and JAMB, as
 * the website's link does; null when there is nothing to practise (a
 * subject the paper could not name, or no weak topic). */
export function weakStart(s: Pick<CbtSection, "subject_id" | "weak">): string | null {
  const weak = s.weak ?? [];
  if (s.subject_id === null || weak.length === 0) return null;
  return `/prep/start?subject=${s.subject_id}&topic=${weak.map((t) => t.topic_id).join(",")}&exam=jamb`;
}

/** How many missed questions the result draws at first: each carries its
 * explanation, so a long paper's list grows on asking instead. */
export const MISSED_PAGE = 10;

/** A CBT subject's line under its bar, the website's words: what was right
 * and answered, and what the bank could not fill (a short paper of a thin
 * subject deals fewer questions than JAMB's count, and its 100 is of those). */
export function sectionLine(s: Pick<CbtSection, "correct" | "questions" | "answered" | "want">): string {
  return `${s.correct} of ${s.questions} right · ${s.answered} answered${s.want > s.questions ? ` · the bank had ${s.questions} of ${s.want}` : ""}`;
}

/** Where Back to the result and Done lead: an SAT module's mock result,
 * else the session's own result (a CBT's too, in the app). */
export function resultPathOf(s: Pick<Session, "id" | "kind" | "sat">): string {
  return s.kind === "sat" && s.sat?.sat_mock_id ? `/prep/sat/${s.sat.sat_mock_id}/result` : `/prep/result/${s.id}`;
}
