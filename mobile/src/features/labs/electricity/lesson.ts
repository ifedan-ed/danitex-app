// A lesson's rules apart from its screen, as web/src/electricity/
// LessonPage.tsx has them: how many questions a round and a check ask, and
// which jobs on the board each lesson has (the energy lesson has none).
import type { LessonInfo } from "./lessons";
import { tasks, type TaskSet } from "./tasks";

/** Questions in a practice round, and in a mastery check with and without a job on the board. */
export const PRACTICE = 5;
export const CHECK_WITH_BOARD = 6;
export const CHECK_ALONE = 8;

const none: TaskSet = { practice: [], check: [] };
export const tasksOf = (lesson: LessonInfo): TaskSet => (lesson.id === "energy" ? none : tasks[lesson.id]);
export const checkQuestions = (lesson: LessonInfo) => (tasksOf(lesson).check.length > 0 ? CHECK_WITH_BOARD : CHECK_ALONE);
