// The invigilator's side of a sitting on the phone (docs/exams.md, "Live
// invigilation"): the player asks GET /attempt/live every poll_seconds for
// new messages, a pause, or an attempt an invigilator has ended. Apart from
// the screen so the rules are tested on their own. Kept in step with the
// website's player.
import type { components } from "@/api/schema";

type S = components["schemas"];
// paused is null while the attempt runs, though the schema leaves that out
// (a Go pointer without omitempty).
export type ExamLive = Omit<S["LiveOutBody"], "paused"> & { paused: AttemptPause | null };
export type ExamNotice = S["ExamNoticeOut"];
export type AttemptPause = NonNullable<S["LiveOutBody"]["paused"]>;

/** How long to wait before asking again: the server's word, held between
 * 10 seconds (a server that says 0 must not make a hall hammer it) and two
 * minutes (a message must not wait longer than that). */
export function pollDelayMs(pollSeconds: number | undefined): number {
  const s = pollSeconds && Number.isFinite(pollSeconds) ? pollSeconds : 20;
  return Math.min(120, Math.max(10, s)) * 1000;
}

/** What the player does with a reply: carry on, show the pause, or leave
 * for the result once the attempt is over (submitted elsewhere, closed at
 * the deadline, or ended by an invigilator). */
export function liveAction(live: Pick<ExamLive, "status" | "paused">): "run" | "paused" | "over" {
  if (live.status !== "in_progress") return "over";
  return live.paused ? "paused" : "run";
}

/** Messages to show, oldest first, with any already shown left out; and the
 * newest id, which the next poll sends as `after`. A reply that arrives out
 * of order never shows a message twice. */
export function addNotices(shown: readonly ExamNotice[], after: number, incoming: readonly ExamNotice[] | null | undefined): { notices: ExamNotice[]; after: number } {
  const fresh = (incoming ?? []).filter((n) => n.id > after && !shown.some((s) => s.id === n.id));
  const notices = [...shown, ...fresh].sort((a, b) => a.id - b.id);
  return { notices, after: notices.reduce((m, n) => Math.max(m, n.id), after) };
}

/** The pause's words for the overlay. */
export function pauseText(p: AttemptPause): string {
  return p.reason ? `Reason: ${p.reason}` : "Wait for the invigilator.";
}
