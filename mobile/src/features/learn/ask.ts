// "Ask the tutor about this" on the phone: what the tutor is asked when a
// learner taps "Ask about this" under an explanation or a lesson (a long
// press on their words selects them instead, since 2026-12-04). The
// wording, the limits and the body are the website's own file
// (web/src/tutor/ask.ts, read across the repo by Metro as the calculator's
// are), so a conversation started on the phone reads the same
// in the Tutor tab on either. Pure, so tests hold it.
import { plainTitle } from "@/features/shared/plainMath";
import { bodyOf, maxQuote, prefill as webPrefill, tidyQuote, type About as WebAbout } from "../../../../web/src/tutor/ask";

export { bodyOf, maxQuote, tidyQuote };

/** What the learner is reading when they ask: the website's, and what the
 * sheet shows of a question so it stays one tap away (never sent: the API
 * reads the stored question by its id). */
export type About = WebAbout & {
  stem?: string;
  /** The learner's answer and the right one, for that same card. */
  answer?: string | null;
  correctAnswer?: string | null;
};

/** The question put in the box: the website's, with a quote's maths in
 * Unicode, since a phone's text box cannot draw a formula and "$x^2$" in a
 * sentence reads as noise. The quote sent stays as stored (bodyOf). */
export function prefill(a: About): string {
  return webPrefill({ ...a, quote: a.quote ? plainTitle(a.quote) : undefined });
}

/** The About for a bank question under its explanation: what the API needs
 * (its id, its subject) and what the sheet shows of it. */
export function aboutQuestion(id: number, q: { stem: string; subject_id?: number | null }, given: string | null | undefined, correctAnswer: string | null | undefined): About {
  return { questionId: id, subjectId: q.subject_id ?? undefined, stem: q.stem, answer: given ?? null, correctAnswer: correctAnswer ?? null };
}
