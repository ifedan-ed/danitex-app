// The longest theory or essay answer, in characters: the server's
// marking.MaxAnswer (internal/marking/marking.go), the one limit for what a
// candidate may write in an exam, an admission test, a scholarship exam or
// Prep's theory, and for what a suggested mark reads, so whoever marks it
// reads all of it. danitex Prep and School import this file as it is (no
// copy to drift), and a Go test (TestAnswerLimitIsSharedByTheApps) reads
// this line and fails if it ever differs from the server's.
export const MAX_ANSWER = 6000;

// Characters as the server counts them: by code point, so a Yoruba or Igbo
// letter with its marks counts once (a textarea's maxLength counts UTF-16
// units, which only ever stops it sooner).
export function answerLength(text: string): number {
  return [...text].length;
}

// The answer box's counter, e.g. "120 words · 734 / 6,000".
export function answerCountText(words: number, text: string): string {
  const n = (v: number) => v.toLocaleString('en-GB');
  return `${n(words)} word${words === 1 ? '' : 's'} · ${n(answerLength(text))} / ${n(MAX_ANSWER)}`;
}
