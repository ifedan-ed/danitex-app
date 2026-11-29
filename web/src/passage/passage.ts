import type { Passage, PassageRef } from '../api/types';

// A question's passage (a comprehension or cloze passage, a shared figure or
// table, a case) as the player, the review and the exam paper show it above
// the question (docs/prep.md#groups). Pure, so it is tested on its own.

export const passageKinds: Record<Passage['type'], string> = {
  comprehension: 'Comprehension passage',
  cloze: 'Cloze passage',
  figure: 'Figure',
  case: 'Case study',
};

// Each passage by its id, for a list of groups as a session or paper sends them.
export function passagesById(groups: Passage[] | null | undefined): Map<number, Passage> {
  return new Map((groups ?? []).map((g) => [g.id, g]));
}

// The passage a question is asked under, or null when it stands alone (or
// its passage is not in the list).
export function passageFor(byId: Map<number, Passage>, ref: PassageRef | null | undefined): Passage | null {
  return ref ? byId.get(ref.id) ?? null : null;
}

// "Questions 3–7 are on this passage": the numbers (1-based, in the paper's
// order) of the passage's questions, from the paper's ids.
export function passageSpan(passage: Passage, order: number[]): { first: number; last: number; count: number } | null {
  const at = (passage.question_ids ?? []).map((id) => order.indexOf(id)).filter((i) => i >= 0).sort((a, b) => a - b);
  if (at.length === 0) return null;
  return { first: at[0]! + 1, last: at[at.length - 1]! + 1, count: at.length };
}

export function spanLabel(passage: Passage, order: number[]): string {
  const span = passageSpan(passage, order);
  if (!span) return '';
  if (span.count === 1) return `Question ${span.first} is on this ${noun(passage)}`;
  return `Questions ${span.first}–${span.last} are on this ${noun(passage)}`;
}

function noun(p: Passage): string {
  return p.type === 'figure' ? 'figure' : p.type === 'case' ? 'case' : 'passage';
}

// A cloze question's gap ("Gap 3"), from its place in the group.
export function gapLabel(passage: Passage | null, ref: PassageRef | null | undefined): string | null {
  return passage?.type === 'cloze' && ref ? `Gap ${ref.position}` : null;
}
