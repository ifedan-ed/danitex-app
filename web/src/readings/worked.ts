// What a worked problem's working says about its answer, kept apart from
// the React section (WorkedProblems.tsx) so the phone app reads the same
// rules (mobile/src/app/(app)/learn/lesson/[id].tsx, through Metro's watch
// of this folder). It imports nothing at run time outside web/src/readings
// and web/src/prep, both watched by the app.
import type { WorkedProblem } from '../api/types';
import { shownAnswer } from '../prep/player';

// optionLetter is the letter an option is shown with: A, B, C…
export function optionLetter(i: number): string {
  return String.fromCharCode(65 + (i % 26));
}

// answerLine says what the answer is: the option with its letter where the
// question has options, the accepted answers of a gap, nothing for an essay
// (whose model answer is shown instead).
export function answerLine(p: Pick<WorkedProblem, 'question' | 'working'>): string {
  const correct = p.working.correct_answer ?? '';
  if (!correct) return '';
  const options = p.question.options ?? [];
  const at = options.indexOf(correct);
  return at >= 0 ? `${optionLetter(at)}. ${correct}` : shownAnswer(correct);
}
