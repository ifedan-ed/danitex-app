// "Ask the tutor about this" on the phone: what the tutor is asked when a
// learner taps "Ask about this" under an explanation, or long-presses a
// paragraph of one (or of a lesson), the phone's stand-in for the website's
// select-to-ask. The wording, the limits and the body are the website's own
// file (web/src/tutor/ask.ts, read across the repo by Metro as the
// calculator's are), so a conversation started on the phone reads the same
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

/** A text cut into the paragraphs a long press picks from: blank lines
 * part them, except inside a display formula ($$ … $$), which may hold one
 * and is a single piece of maths. Each paragraph is drawn by MathText on its
 * own, which draws it exactly as it would inside the whole. */
export function paragraphs(text: string): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  let inDisplay = false;
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    // An odd number of $$ on a line opens or closes a display formula.
    if (((line.match(/\$\$/g) ?? []).length) % 2 === 1) inDisplay = !inDisplay;
    if (!inDisplay && line.trim() === "") {
      if (cur.length) out.push(cur.join("\n"));
      cur = [];
    } else cur.push(line);
  }
  if (cur.length) out.push(cur.join("\n"));
  return out.filter((p) => p.trim() !== "");
}

/** The About for a bank question under its explanation: what the API needs
 * (its id, its subject) and what the sheet shows of it. */
export function aboutQuestion(id: number, q: { stem: string; subject_id?: number | null }, given: string | null | undefined, correctAnswer: string | null | undefined): About {
  return { questionId: id, subjectId: q.subject_id ?? undefined, stem: q.stem, answer: given ?? null, correctAnswer: correctAnswer ?? null };
}
