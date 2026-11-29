// The JAMB CBT paper's choices (web/src/prep/cbt/cbt.ts): Use of English
// and three subjects (in the order chosen), or one subject alone; full or
// short; any year or one; the practice clock or the real one. planOf says
// what the bank can deal before anything starts, so a learner is told a
// subject is short of questions instead of meeting a half-empty paper.
// The paper's rules are the website's own file (web/src/prep/cbt/cbt.ts,
// read by Metro from a watched folder; it imports nothing at run time
// outside web/src/prep), so the plan, the request, the set texts offered
// and the last paper's subjects cannot drift from what the website deals.
// The app used to keep a copy whose minutes rounded where the API's round
// up, and whose plan let a subject with no questions look startable.
import type { ScorePoint } from "@/api/prep";
import type { components } from "@/api/schema";
export {
  answeredIn, isAnswered, lastChoice, minutesFor, noChoice as noCbtChoice, paletteLabel, planOf as cbtPlan, requestOf as cbtRequest,
  sectionAt, sectionsOf, setTextsOn, toggleSubject, type Choice as CbtChoice, type Plan as CbtPlan, type Section,
} from "../../../../web/src/prep/cbt/cbt";

/** A subject's line on the setup, as the website's card says it: none yet,
 * short of what the paper asks, or how many the bank has. */
export function subjectLine(o: { available: number; full: number; short: number }, length: "full" | "short"): { text: string; short: boolean } {
  const want = length === "short" ? o.short : o.full;
  if (o.available === 0) return { text: "No questions yet", short: true };
  if (o.available < want) return { text: `${o.available} of ${want} in the bank`, short: true };
  return { text: `${o.available.toLocaleString("en-GB")} questions`, short: false };
}

/** "3 hours", "2 hours 15 min", "45 minutes": the paper's time as the
 * website's setup says it. */
export function hours(min: number): string {
  if (min < 60) return `${min} minute${min === 1 ? "" : "s"}`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h} hour${h === 1 ? "" : "s"}${m ? ` ${m} min` : ""}`;
}

// ── Full papers over time (web/src/prep/cbt/cbt.ts, trendOf and describeTrend) ──
type CbtAttempt = components["schemas"]["CbtAttempt"];
export { describeTrend, trendOf } from "../../../../web/src/prep/cbt/cbt";

/** The papers as the score chart's points, placed on the whole 400. */
export function trendPoints(points: readonly CbtAttempt[]): ScorePoint[] {
  return points.map((a) => ({
    session_id: a.id, title: a.title, mode: "mock", subject_id: null, finished_at: a.finished_at ?? a.created_at, questions: a.questions,
    correct: a.score ?? 0, percent: ((a.score ?? 0) * 100) / 400,
  }) as ScorePoint);
}
