// The question player's rules, apart from the screen (web/src/prep/player.ts
// and cbt.ts, as the website has them): what is already answered, where to
// pick up, how long is left on a mock, when a mock's waiting answers are
// sent, which passage a question belongs to, and which questions a review
// filter keeps. Pure, so the tests hold them.
import type { Passage, PassageRef, Reveal, Session, SessionQuestion } from "@/api/prep";

export interface Given {
  answer: string;
  correct: boolean | null;
  reveal: Reveal | null;
  /** Saved on this phone, not yet confirmed by the server. */
  waiting: boolean;
}

/** What the server already has for each question, so reopening the session
 * (or opening it on another device) picks up where the learner was. */
export function givenFrom(session: Pick<Session, "questions">): Map<number, Given> {
  const out = new Map<number, Given>();
  for (const q of session.questions ?? []) {
    // A CBT answer cleared before submitting comes back empty: not given.
    if (isAnswered(q.answer)) out.set(q.id, { answer: q.answer, correct: q.correct, reveal: q.reveal ?? null, waiting: false });
  }
  return out;
}

/** Answers still waiting on the phone from an earlier visit count as given
 * (the first answer is the one that counts), shown as waiting. With
 * `latest` (a CBT or an SAT module, where the latest answer stands until
 * submitted) a waiting answer is newer than the server's copy, so it
 * replaces it, and an empty one is a cleared answer (as the website's
 * CbtPlayer reads its outbox). */
export function withWaiting(given: ReadonlyMap<number, Given>, waiting: readonly { question_id: number; answer: string }[], latest = false): Map<number, Given> {
  const out = new Map(given);
  for (const p of waiting) {
    if (latest && !isAnswered(p.answer)) out.delete(p.question_id);
    else if (latest || !out.has(p.question_id)) out.set(p.question_id, { answer: p.answer, correct: null, reveal: null, waiting: true });
  }
  return out;
}

/** Answers the server refused for good (outbox.ts's flush, `rejected`) are
 * no longer shown as given, unless a newer answer to the question waits:
 * the question can be answered again while the session is open. */
export function withoutRefused(given: ReadonlyMap<number, Given>, refused: readonly { answer: { question_id: number; answer: string } }[]): Map<number, Given> {
  const out = new Map(given);
  for (const { answer: a } of refused) {
    const g = out.get(a.question_id);
    if (g?.waiting && g.answer === a.answer) out.delete(a.question_id);
  }
  return out;
}

/** What the learner is told about refused answers: each question by its
 * number on the screen, with the server's reason ("Question 812: an answer
 * here is at most 2000 characters" names the bank's id, not the screen's). */
export function refusedNote(refused: readonly { answer: { question_id: number }; error: unknown }[], ids: readonly number[]): string {
  const seen = new Set<number>();
  const parts: string[] = [];
  for (const { answer, error } of refused) {
    if (seen.has(answer.question_id)) continue;
    seen.add(answer.question_id);
    const n = ids.indexOf(answer.question_id) + 1;
    const message = error instanceof Error ? error.message : "";
    const why = message.replace(/^Question \d+:?\s*/, "").trim();
    parts.push(`${n > 0 ? `question ${n}` : "a question"}${why ? ` (${why})` : ""}`);
  }
  if (!parts.length) return "";
  const shown = parts.slice(0, 3).join("; ");
  const more = parts.length > 3 ? `; and ${parts.length - 3} more` : "";
  return `The server did not accept your answer to ${shown}${more}. The rest were saved.`;
}

export function firstUnanswered(ids: readonly number[], given: ReadonlyMap<number, Given>): number {
  const i = ids.findIndex((id) => !given.has(id));
  return i === -1 ? Math.max(0, ids.length - 1) : i;
}

/** Where to open: the question the learner left on (the server keeps it),
 * else the first open one. */
export function openingIndex(position: number | null | undefined, count: number, fallback: number): number {
  return position !== null && position !== undefined && position >= 0 && position < count ? position : fallback;
}

/** Seconds left on a mock by the server's clock; null for an untimed session. */
export function secondsLeft(endsAt: string | null | undefined, serverNowMs: number): number | null {
  if (!endsAt) return null;
  const end = Date.parse(endsAt);
  if (Number.isNaN(end)) return null;
  return Math.max(0, Math.ceil((end - serverNowMs) / 1000));
}

/** A mock sends answers in batches, not one request per tap: every
 * `batch` answers, or when time is nearly up, so little is ever only on the phone. */
export function shouldSend(waiting: number, left: number | null, batch = 5): boolean {
  if (waiting === 0) return false;
  return waiting >= batch || (left !== null && left <= 60);
}

/** A fill-in answer may list alternatives as "a|b"; shown as "a or b". */
export function shownAnswer(correct: string): string {
  return correct.split("|").map((s) => s.trim()).filter(Boolean).join(" or ");
}

/** 75 seconds as "1:15"; an hour and more as "1:02:03". */
export function clockLabel(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

/** The passage a question is part of (a comprehension, a cloze, a figure). */
export function passageFor(passages: readonly Passage[] | null | undefined, ref: PassageRef | null | undefined): Passage | null {
  if (!ref) return null;
  return (passages ?? []).find((p) => p.id === ref.id) ?? null;
}

/** A cloze passage numbers its gaps: "Gap 3". Other passages say nothing. */
export function gapLabel(passage: Passage | null, ref: PassageRef | null | undefined): string | null {
  return passage?.type === "cloze" && ref ? `Gap ${ref.position}` : null;
}

/** Whether a text is an answer at all (an empty answer clears one in a CBT). */
export function isAnswered(a: string | null | undefined): a is string {
  return a !== undefined && a !== null && a.trim() !== "";
}

/** Whether a practice answer is right, by the website's comparison: a
 * multiple choice by its exact text, a fill-in by any of its "a|b"
 * alternatives, ignoring case and spaces at the ends. Used only to mark a
 * downloaded pack offline; the server's mark is the one kept. */
export function markLocally(type: string, given: string, correct: string): boolean {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  if (type === "fill_blank") return correct.split("|").some((alt) => norm(alt) === norm(given));
  return given.trim() === correct.trim();
}

export type ReviewFilter = "all" | "wrong" | "unanswered" | "flagged";

/** A finished question's state in the review. A practical counts as right
 * at half its marks, which the API has said in `correct`. */
export function reviewState(q: Pick<SessionQuestion, "answer" | "correct">): "right" | "wrong" | "open" {
  if (!isAnswered(q.answer)) return "open";
  return q.correct ? "right" : "wrong";
}

export function reviewMatches(q: Pick<SessionQuestion, "answer" | "correct" | "flagged">, f: ReviewFilter): boolean {
  if (f === "wrong") return isAnswered(q.answer) && q.correct === false;
  if (f === "unanswered") return !isAnswered(q.answer);
  if (f === "flagged") return q.flagged;
  return true;
}

/** The questions (as indexes) a filter keeps. */
export function keptIndexes(questions: readonly SessionQuestion[], f: ReviewFilter): number[] {
  const out: number[] = [];
  questions.forEach((q, i) => { if (reviewMatches(q, f)) out.push(i); });
  return out;
}

/** The section (a CBT's subject) a question index falls in, by the
 * sections' question ids. */
export function sectionOf(sections: readonly { name: string; question_ids: number[] | null }[] | null | undefined, questionId: number): number {
  return (sections ?? []).findIndex((s) => (s.question_ids ?? []).includes(questionId));
}
