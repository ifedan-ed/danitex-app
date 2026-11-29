// A conversation's contents: the questions the learner asked, in order, as
// the panel beside the thread lists them. Pure, so the numbering and the
// shortening are tested without a browser.

import type { TutorMessage } from '../api/types';

// Where a turn sits on the page. The bubble carries this id (ChatPanel), so
// the contents can bring a question back into view without knowing how the
// thread is drawn.
export const turnId = (messageId: number): string => `tt-turn-${messageId}`;

export interface Turn {
  id: number;
  // 1-based: "Question 3" is the third thing the learner asked, which is how
  // they remember it ("where did I ask about projectiles?").
  n: number;
  label: string;
}

// One line for a question that may be a paragraph: the first line, spaces
// collapsed, cut at a word before it swamps the panel. The whole question is
// in the thread, a press away, so nothing is lost by shortening it here.
export function turnLabel(content: string, max = 72): string {
  const line = content.replace(/\s+/g, ' ').trim();
  if (line.length <= max) return line;
  const cut = line.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[,;:.]+$/, '')}…`;
}

// turns lists the learner's own questions. The tutor's answer follows the
// question it answers, so listing both would say everything twice, and an
// answer has no short name of its own: the question is what the learner
// looks back for. A question with nothing in it (the stream kept only the
// attachment) is left out rather than listed as a blank row.
export function turns(messages: readonly TutorMessage[]): Turn[] {
  const out: Turn[] = [];
  messages.forEach((m) => {
    if (m.role !== 'user') return;
    const label = turnLabel(m.content);
    if (!label) return;
    out.push({ id: m.id, n: out.length + 1, label });
  });
  return out;
}
