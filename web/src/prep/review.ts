// The review's rules, apart from React: stepping through a finished paper
// question by question, as the player does, through the questions a filter
// keeps (docs/web.md#danitex-prep, "Review").

import type { SessionQuestion } from '../api/types';
import { isAnswered, reviewMatches, type ReviewFilter } from './cbt/cbt';

export type ReviewState = 'right' | 'wrong' | 'open';

// A practical counts as right at half its marks, which the API has said
// in correct.
export function reviewState(q: SessionQuestion): ReviewState {
  if (!isAnswered(q.answer)) return 'open';
  return q.correct ? 'right' : 'wrong';
}

export const reviewFilters: readonly ReviewFilter[] = ['all', 'wrong', 'unanswered', 'flagged'];

export function filterOf(s: string | null): ReviewFilter {
  return (reviewFilters as readonly string[]).includes(s ?? '') ? (s as ReviewFilter) : 'all';
}

// The questions (as indexes in the paper) a filter keeps, within [from, to).
export function keptIndexes(questions: readonly SessionQuestion[], f: ReviewFilter, from = 0, to = questions.length): number[] {
  const out: number[] = [];
  for (let i = from; i < to; i++) if (questions[i] && reviewMatches(questions[i]!, f)) out.push(i);
  return out;
}

// The next (dir 1) or previous (dir -1) kept question from index; null at
// either end. From a question the filter does not keep, the nearest kept one
// that way.
export function step(kept: readonly number[], index: number, dir: 1 | -1): number | null {
  if (dir === 1) return kept.find((i) => i > index) ?? null;
  for (let k = kept.length - 1; k >= 0; k--) if (kept[k]! < index) return kept[k]!;
  return null;
}

// Where the review opens: ?q= (1-based) when it is in the paper, else the
// first kept question, else the first.
export function openAt(asked: number, kept: readonly number[], count: number): number {
  if (Number.isInteger(asked) && asked >= 1 && asked <= count) return asked - 1;
  return kept[0] ?? 0;
}
