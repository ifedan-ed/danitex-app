// The session player's rules, apart from React: where to pick up, how long is
// left, and when a mock's waiting answers should be sent.

import type { PrepSession, Reveal } from '../api/types';

export interface Given {
  answer: string;
  correct: boolean | null;
  reveal: Reveal | null;
  // Saved on this device, not yet confirmed by the server.
  waiting: boolean;
}

// What the server already has for each question, so a reload or another
// device picks up where the learner was.
export function givenFrom(session: PrepSession): Map<number, Given> {
  const out = new Map<number, Given>();
  for (const q of session.questions ?? []) {
    if (q.answer !== null) out.set(q.id, { answer: q.answer, correct: q.correct, reveal: q.reveal, waiting: false });
  }
  return out;
}

// Answers still in the outbox from an earlier visit count as given (the first
// answer is the one that counts), shown as waiting until the server has them.
export function withWaiting(given: ReadonlyMap<number, Given>, waiting: readonly { question_id: number; answer: string }[]): Map<number, Given> {
  const out = new Map(given);
  for (const p of waiting) {
    if (!out.has(p.question_id)) out.set(p.question_id, { answer: p.answer, correct: null, reveal: null, waiting: true });
  }
  return out;
}

export function firstUnanswered(ids: readonly number[], given: ReadonlyMap<number, Given>): number {
  const i = ids.findIndex((id) => !given.has(id));
  return i === -1 ? Math.max(0, ids.length - 1) : i;
}

// Seconds left on a mock by the server's clock; null for an untimed session.
export function secondsLeft(endsAt: string | null | undefined, serverNowMs: number): number | null {
  if (!endsAt) return null;
  const end = Date.parse(endsAt);
  if (Number.isNaN(end)) return null;
  return Math.max(0, Math.ceil((end - serverNowMs) / 1000));
}

// A mock sends its answers in batches, not one request per tap: every
// `batch` answers, or when time is nearly up, so little is ever left only on
// the device.
export function shouldSend(waiting: number, left: number | null, batch = 5): boolean {
  if (waiting === 0) return false;
  return waiting >= batch || (left !== null && left <= 60);
}

// Fill-in answers may list alternatives as "a|b"; shown as "a or b".
export function shownAnswer(correct: string): string {
  return correct.split('|').map((s) => s.trim()).filter(Boolean).join(' or ');
}
