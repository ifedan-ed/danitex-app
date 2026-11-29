// A question saved or taken out of Saved questions, told to the cached
// session so the review and the result agree without a refetch. Pure, so
// the tests hold it. (Reporting a problem is QuestionReport.tsx, with the
// website's own reasons.)
/** The session's cached copy with one question's saved mark changed, so
 * coming back to it (the review, the result) shows what was just done. */
export function withBookmark<T extends { questions?: { id: number; bookmarked: boolean }[] | null }>(s: T | undefined, questionId: number, on: boolean): T | undefined {
  if (!s?.questions) return s;
  return { ...s, questions: s.questions.map((q) => (q.id === questionId ? { ...q, bookmarked: on } : q)) };
}
