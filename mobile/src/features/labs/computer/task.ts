// Copied from web/src/complabs/task.ts; keep the two in step.
// A task at one of the labs' simulated programs (the BIOS setup screen, the
// desktop, the word processor, the worksheet, the slides, a Python
// program). It is an instruction and the conditions the program's state
// must meet when the work is done: work is checked from what was made,
// never from which buttons were pressed, so any correct way passes.

export interface Cond<S> {
  // The condition in the learner's words, for the checklist and the result.
  says: string;
  met: (state: S) => boolean;
}

export interface LabTask<S> {
  id: string;
  title: string;
  // The instruction, as a teacher would give it.
  ask: string;
  // More of the instruction: text to be typed, figures to be entered.
  given?: readonly string[];
  start: () => S;
  conditions: readonly Cond<S>[];
  // How it is done, shown when the learner asks (never in a mastery check).
  how: readonly string[];
}

export interface TaskResult { conditions: { says: string; met: boolean }[]; done: boolean }

export function checkTask<S>(task: LabTask<S>, state: S): TaskResult {
  const conditions = task.conditions.map((c) => ({ says: c.says, met: c.met(state) }));
  return { conditions, done: conditions.every((c) => c.met) };
}

// What was not as asked when the work was handed in.
export function missedOf<S>(task: LabTask<S>, state: S): string[] {
  return checkTask(task, state).conditions.filter((c) => !c.met).map((c) => c.says);
}
