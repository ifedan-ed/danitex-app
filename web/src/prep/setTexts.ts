// Set texts in a paper scored as an exam (a mock, a blueprint mock, a CBT
// paper): the novels and plays kept out of general practice that the
// candidate adds, so a score is not tilted by books they are not reading.
// Default none. docs/prep.md#sets.

import type { SetText } from '../api/types';

// The API takes at most this many.
export const maxSetTexts = 20;

// Choosing or dropping one, never more than the API takes.
export function toggleSetText(chosen: readonly number[], id: number): number[] {
  if (chosen.includes(id)) return chosen.filter((x) => x !== id);
  if (chosen.length >= maxSetTexts) return [...chosen];
  return [...chosen, id];
}

// The chosen ones that are still offered, in the order offered: what is
// sent. A text of a subject no longer on the paper drops out.
export function chosenOf(chosen: readonly number[], offered: readonly SetText[]): number[] {
  return offered.filter((t) => chosen.includes(t.id)).map((t) => t.id);
}

// How many questions the chosen ones add, as the chips say.
export function addedBy(chosen: readonly number[], offered: readonly SetText[]): number {
  return offered.filter((t) => chosen.includes(t.id)).reduce((n, t) => n + t.questions, 0);
}
