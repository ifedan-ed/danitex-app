// The starting points offered in an empty conversation, read by the website
// (ChatPanel.tsx) and the phone app (mobile/src/features/learn/TutorChat.tsx,
// through Metro's watch of this folder), so the two offer the same four.
// A trailing "…" means the learner finishes the sentence: it becomes a space
// in the box (starterText), with the cursor after it.
export const starters = ['Explain a topic I find hard', 'Quiz me on…', 'Check my working on…', 'How do I answer essay questions in…'] as const;

export const starterText = (s: string): string => s.replace('…', ' ');

// The character counter shows only near the limit (past 80%): a number on
// every keystroke would be noise for the short questions most people ask.
export const nearLimit = (length: number, max: number): boolean => max > 0 && length > max * 0.8;
