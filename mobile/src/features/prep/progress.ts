// Home's figures, from the same scores the website's chart uses
// (web/src/prep/progress.ts): how many finished, the average, the latest
// and its change; the weakest topics grouped by subject so "Practise these"
// is one session per subject; and what a session row says and opens. Only
// what was answered and how often it was right: no streaks, no badges.
import type { PrepRequest, ScorePoint, SessionItem, WeakTopic } from "@/api/prep";
import { greetingName } from "@/lib/names";

export interface ScoreSummary { finished: number; average: number | null; latest: number | null; change: number | null }

export function summaryOf(points: readonly ScorePoint[]): ScoreSummary {
  const last = points[points.length - 1];
  const before = points[points.length - 2];
  return {
    finished: points.length,
    average: points.length ? Math.round(points.reduce((n, p) => n + p.percent, 0) / points.length) : null,
    latest: last ? last.percent : null,
    change: last && before ? last.percent - before.percent : null,
  };
}

export interface WeakGroup { subjectId: number; topics: WeakTopic[] }

export function groupWeakest(topics: readonly WeakTopic[]): WeakGroup[] {
  const out: WeakGroup[] = [];
  for (const t of topics) {
    let g = out.find((x) => x.subjectId === t.subject_id);
    if (!g) { g = { subjectId: t.subject_id, topics: [] }; out.push(g); }
    g.topics.push(t);
  }
  return out;
}

/** Ten of a weak group's questions, seen or not: practising what was got
 * wrong is the point. */
export function practiseRequest(g: WeakGroup, count = 10): PrepRequest {
  const names = g.topics.map((t) => t.name).join(", ");
  return { mode: "practice", subject_id: g.subjectId, topic_ids: g.topics.map((t) => t.topic_id), count, title: `Practice: ${names}`.slice(0, 200) };
}

/** A session row's line: its score once finished, or how far it got. */
export function sessionScore(s: SessionItem): string {
  if (s.correct === null) return `${s.answered} of ${s.questions} answered`;
  const pct = s.questions ? Math.round((s.correct * 100) / s.questions) : 0;
  return s.finished_at ? `${s.correct} of ${s.questions} · ${pct}%` : `${s.correct} right so far · ${s.answered} of ${s.questions} answered`;
}

/** Where a session row goes: its result once finished, else the player to carry on. */
export function sessionRoute(s: Pick<SessionItem, "id" | "finished_at" | "kind">): string {
  return s.finished_at ? `/prep/result/${s.id}` : `/prep/session/${s.id}`;
}

/** "Good morning, Tolu" by the phone's own hour, past any title and never
 * an email address (lib/names.ts, as danitex School greets). */
export function greeting(hour: number, name?: string | null): string {
  const part = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const first = greetingName(name);
  return first ? `${part}, ${first}` : part;
}
