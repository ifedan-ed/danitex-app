// "Ask the tutor about this": what the tutor is asked when a learner presses
// "Ask about this" under an explanation or selects words in one (or in a
// lesson). Pure, so the wording and the limits are tested without a page.

export interface About {
  // The bank question the explanation belongs to; none for a lesson.
  questionId?: number;
  // The words the learner selected, if any.
  quote?: string;
  // Where they were, for the first message ("the lesson Adding fractions").
  where?: string;
  // The subject the new conversation keeps to, when known.
  subjectId?: number;
}

// MaxQuote matches the API (tutor.MaxQuote).
export const maxQuote = 1000;

// tidyQuote makes a selection fit to send: one line of words, cut at
// maxQuote characters on a word.
export function tidyQuote(raw: string): string {
  const t = raw.replace(/\s+/g, ' ').trim();
  if (t.length <= maxQuote) return t;
  const cut = t.slice(0, maxQuote - 1);
  const at = cut.lastIndexOf(' ');
  return `${(at > maxQuote / 2 ? cut.slice(0, at) : cut).trimEnd()}…`;
}

// prefill is the question put in the box, for the learner to send or change.
export function prefill(a: About): string {
  const quoted = a.quote ? `“${a.quote.length > 160 ? `${a.quote.slice(0, 157).trimEnd()}…` : a.quote}”` : '';
  if (a.questionId) {
    return quoted
      ? `Can you explain this part of the explanation more simply: ${quoted}?`
      : 'Can you explain this question further? Walk me through why the answer is right and the others are wrong.';
  }
  const where = a.where ? ` in ${a.where}` : '';
  return quoted ? `Can you explain this${where} more simply: ${quoted}?` : `Can you explain this${where} more simply?`;
}

// bodyOf is what goes with the message to the API.
export function bodyOf(a: About): { question_id?: number; quote?: string } {
  return { ...(a.questionId ? { question_id: a.questionId } : {}), ...(a.quote ? { quote: a.quote } : {}) };
}
