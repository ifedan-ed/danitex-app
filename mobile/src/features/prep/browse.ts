// Browse's words and lists (web/src/prep/BrowsePage.tsx), pure so they are
// tested without a screen.

/** "1 question", "1,240 questions". */
export const questionCount = (k: number) => `${k.toLocaleString("en-GB")} ${k === 1 ? "question" : "questions"}`;

/** An exam's years from its facets, newest first; a question with no year
 * (0) is left out, as it opens no paper. */
export function yearsOf(list: readonly { value: string; count: number }[] | null | undefined): { year: number; count: number }[] {
  return (list ?? []).map((f) => ({ year: Number(f.value), count: f.count }))
    .filter((y) => Number.isInteger(y.year) && y.year > 0)
    .sort((a, b) => b.year - a.year);
}
