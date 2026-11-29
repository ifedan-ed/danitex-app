// A question's ID as people say it ("Q12345"), and the reasons a learner
// can give when reporting a problem with it (docs/question-bank.md#reports).

import type { ReportReason } from '../api/types';

export function questionCode(id: number): string {
  return `Q${id}`;
}

// "Q12345", "q 12345" or "12345": the question's id, or null.
export function parseQuestionCode(s: string): number | null {
  const m = /^\s*q?\s*(\d{1,12})\s*$/i.exec(s);
  return m ? Number(m[1]) : null;
}

export const reportReasons: { value: ReportReason; label: string; hint: string }[] = [
  { value: 'wrong_answer', label: 'The answer is wrong', hint: 'The marked answer, or an option, is not right.' },
  { value: 'typo', label: 'A typo or formatting', hint: 'A spelling, a formula, maths that does not show properly.' },
  { value: 'picture', label: 'The picture', hint: 'Missing, wrong, unreadable or not matching the question.' },
  { value: 'other', label: 'Something else', hint: 'Say what in the box below.' },
];

export function reasonLabel(r: string): string {
  return reportReasons.find((x) => x.value === r)?.label ?? r;
}

// What a report may be sent with: a reason, and words when it is "other".
export function reportReady(reason: ReportReason | '', details: string): boolean {
  if (!reason) return false;
  return reason !== 'other' || details.trim().length > 0;
}
