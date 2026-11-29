// A school exam's sitting rules, apart from the screens. Copied from
// web/src/exams/sitting.ts; keep the two in step. The server is the clock
// and the judge; nothing here decides anything the server would not.
//
// What differs on a phone: an exam that needs Safe Exam Browser or the
// camera cannot be sat here at all (notInApp), flags for review are kept in
// AsyncStorage (flags.ts), and `saved_at` is stamped on the server's clock
// worked out from the paper (serverClock), since a phone's own date is
// whatever its owner set it to.
import type { components } from "@/api/schema";
import { applyChange, fromRows, type LocalDrawing } from "@/features/drawing/local";
import { readDrawing } from "@/features/drawing/model";
import type { WaitingDrawing } from "./drawingOutbox";

type S = components["schemas"];
export type MyExam = S["MyExamOut"];
export type ExamPaper = S["ExamPaper"];
export type PaperQuestion = S["ExamPaperQuestion"];
export type ExamResult = S["ExamResultOut"];
export type ExamEventIn = S["ExamEventIn"];
export type ExamAnswerIn = S["ExamAnswerIn"];

/** Which boxes the start form shows for an exam's pin_mode. The one PIN for
 * the whole hall is the "hall PIN" everywhere, as the teacher issues it. */
export function pinFields(mode: string): { pin: string | null; examPin: string | null } {
  if (mode === "exam") return { pin: "Hall PIN (on the board)", examPin: null };
  if (mode === "both") return { pin: "Your PIN (on your slip)", examPin: "Hall PIN (on the board)" };
  return { pin: "Your PIN (on your slip)", examPin: null };
}

/** Which box is empty and what to type there, or null when both are filled. */
export function pinsProblem(mode: string, pin: string, examPin: string): { box: "pin" | "examPin"; message: string } | null {
  if (!pin.trim()) {
    return { box: "pin", message: mode === "exam" ? "Type the hall PIN from the board." : "Type your own PIN from your slip." };
  }
  if (mode === "both" && !examPin.trim()) return { box: "examPin", message: "Type the hall PIN from the board as well." };
  return null;
}

// The countdown is set from the server's seconds_left and runs on the
// phone's monotonic clock (performance.now), never on its date. Each answer
// the server sends resets it. A phone's monotonic clock may stand still
// while the phone sleeps, so the player also asks the server again each
// time the app comes back to the front (ExamPlayer).
export interface ClockAnchor {
  secondsLeft: number;
  at: number; // performance.now() when it arrived
}

export function anchor(secondsLeft: number, at: number): ClockAnchor {
  return { secondsLeft: Math.max(0, secondsLeft), at };
}

export function leftNow(a: ClockAnchor, now: number): number {
  return Math.max(0, Math.ceil(a.secondsLeft - (now - a.at) / 1000));
}

/** What the player says when the server kept a batch but refused some of
 * its answers (one it cannot read, an objective answer too long): which
 * questions, as the candidate numbers them, and why; the rest were saved.
 * null when nothing was refused (the website's refusedNote). */
export function refusedNote(refused: readonly { question_id: number; reason: string }[], questions: readonly PaperQuestion[],
  sections: readonly { title: string }[] = []): string | null {
  if (refused.length === 0) return null;
  const named = refused.map((r) => {
    const q = questions.find((x) => x.question_id === r.question_id);
    const sec = q?.section !== undefined && q?.section !== null ? sections[q.section] : undefined;
    const where = q ? `Question ${q.number}${sec ? ` of ${sec.title}` : ""}` : "An answer";
    return `${where} was not saved: ${r.reason.replace(/\.$/, "")}.`;
  });
  return `${named.join(" ")} Your other answers are saved.`;
}

/** How the question grid names one question for a screen reader. */
export function navLabel(number: number, answered: boolean, flagged: boolean): string {
  return `Question ${number}, ${answered ? "answered" : "not answered"}${flagged ? ", flagged for review" : ""}`;
}

export type ClockTone = "calm" | "warning" | "danger";

/** The countdown's colour: calm, a warning at ten minutes, danger at two. */
export function clockTone(left: number): ClockTone {
  if (left <= 120) return "danger";
  return left <= 600 ? "warning" : "calm";
}

/** The next question after `from` (wrapping round) that `wanted` picks. */
export function nextWhere(count: number, from: number, wanted: (i: number) => boolean): number | null {
  for (let step = 1; step <= count; step++) {
    const i = (from + step) % count;
    if (wanted(i)) return i;
  }
  return null;
}

export function wordCount(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

/** An answer counts as given when it has more than spaces in it, as the
 * server counts it. */
export function isAnswered(answer: string | null | undefined): boolean {
  return Boolean(answer && answer.trim());
}

export function answersFrom(questions: readonly PaperQuestion[]): Map<number, string> {
  const out = new Map<number, string>();
  for (const q of questions) if (q.answer !== null) out.set(q.question_id, q.answer);
  return out;
}

/** Each question's drawings as the paper sent them, by question. */
export function drawingsFrom(questions: readonly PaperQuestion[]): Map<number, LocalDrawing[]> {
  const out = new Map<number, LocalDrawing[]>();
  for (const q of questions) if (q.drawings?.length) out.set(q.question_id, fromRows(q.drawings));
  return out;
}

/** The paper's drawings with what still waits on the phone laid over them:
 * those changes never reached the server, so they are newer. */
export function withWaiting(drawn: ReadonlyMap<number, LocalDrawing[]>, waiting: readonly WaitingDrawing[]): Map<number, LocalDrawing[]> {
  const out = new Map(drawn);
  for (const w of waiting) {
    const next = applyChange(out.get(w.question_id) ?? [], w.key, w.op === "put" ? readDrawing(w.strokes) : null);
    out.set(w.question_id, next);
  }
  return out;
}

/** A written answer is answered by its words or a drawing (as the server
 * counts it). */
export function answeredWith(answer: string | null | undefined, drawings: readonly unknown[] | undefined): boolean {
  return isAnswered(answer) || (drawings?.length ?? 0) > 0;
}

/** Whether the start form should be offered: open, and an attempt left. */
export function mayStart(e: Pick<MyExam, "phase" | "attempts_left">): boolean {
  return e.phase === "open" && e.attempts_left > 0;
}

export type MyExamAction = { label: string; to: "sit" | "result" | null; tone: "go" | "wait" | "done" };

/** What a student's list offers for one exam (the website's myExamAction). */
export function myExamAction(e: MyExam): MyExamAction {
  const sat = e.attempt_status === "submitted" || e.attempt_status === "auto_submitted";
  if (e.attempt_status === "in_progress") return { label: "Continue", to: "sit", tone: "go" };
  if (sat) {
    if (mayStart(e)) return { label: "Sit again", to: "sit", tone: "go" };
    if (e.result_policy === "never") return { label: "Submitted", to: null, tone: "done" };
    return { label: "See result", to: "result", tone: "done" };
  }
  if (e.phase === "open") return { label: "Start", to: "sit", tone: "go" };
  if (e.phase === "scheduled") return { label: "Not open yet", to: null, tone: "wait" };
  return { label: "Closed", to: null, tone: "done" };
}

export type MyExamGroup = "now" | "soon" | "done";

/** The list in three groups: what can be done now, what is to come, what is over. */
export function myExamGroup(e: MyExam): MyExamGroup {
  const act = myExamAction(e);
  if (act.tone === "go") return "now";
  return act.tone === "wait" ? "soon" : "done";
}

/** Why an exam cannot be sat in the app, or null when it can. Safe Exam
 * Browser is a program for Windows, macOS and iPad that locks the whole
 * computer to the exam (docs/exams.md, "Safe Exam Browser"); the server
 * refuses every call that does not come from it, so the app says so on the
 * exam's card instead of offering a Start that could only fail. */
export function sebReason(e: Pick<MyExam, "seb_required">): string | null {
  return e.seb_required
    ? "This exam must be sat in Safe Exam Browser, on a computer. It cannot be opened in this app."
    : null;
}

/** Why an exam that uses the camera cannot be sat in the app, or null when
 * it uses none. A remotely proctored exam is sat only in a web browser on a
 * computer (the owner, 2026-11-12): there the camera is watched as well as
 * photographed (faces and movement, docs/exams.md "Remote proctoring"),
 * which a phone app cannot do, and a school should not have two strengths
 * of the same exam. The app takes no photos and asks for no camera here. */
export function cameraReason(e: Pick<MyExam, "proctoring">): string | null {
  return e.proctoring === "remote"
    ? "This exam uses your camera, so it has to be sat in a web browser on a computer. Sign in to your school's danitex there to sit it."
    : null;
}

/** An exam the app does not run, with the heading and the reason its card
 * and its page show, or null for one it does. Safe Exam Browser first: that
 * exam needs the school's own computer, which is the more exact thing to
 * be told. */
export function notInApp(e: Pick<MyExam, "seb_required" | "proctoring">): { why: "seb" | "camera"; title: string; reason: string } | null {
  const seb = sebReason(e);
  if (seb) return { why: "seb", title: "Not in this app: Safe Exam Browser only", reason: seb };
  const camera = cameraReason(e);
  if (camera) return { why: "camera", title: "Not in this app: sit it on a computer", reason: camera };
  return null;
}

/** The server's time, from the paper's `server_now` when it arrived: what an
 * answer's saved_at is stamped with, so a phone whose date is wrong never
 * has its newest answer taken for an old one. */
export function serverClock(serverNow: string, deviceNow: number): (deviceNow: number) => string {
  const t = Date.parse(serverNow);
  const offset = Number.isFinite(t) ? t - deviceNow : 0;
  return (now) => new Date(now + offset).toISOString();
}

/** The exam's window as the list shows it, in the school's time (Lagos):
 * "Thu 12 Nov, 10:00 am – 1:00 pm" on one day, both dates otherwise. */
export function windowText(opens: string, closes: string): string {
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString("en-GB", { timeZone: "Africa/Lagos", ...o });
  const full: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true };
  const day: Intl.DateTimeFormatOptions = { year: "numeric", month: "numeric", day: "numeric" };
  if (fmt(opens, day) !== fmt(closes, day)) return `${fmt(opens, full)} – ${fmt(closes, full)}`;
  return `${fmt(opens, full)} – ${fmt(closes, { hour: "numeric", minute: "2-digit", hour12: true })}`;
}

export function whenText(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
}

/** A paper's sections as the player shows them (docs/exams.md, "Sections";
 * as web/src/exams/sitting.ts sectionRuns): each section's tab, where its
 * questions start and how many there are. The server deals a section's
 * questions together, so a section is one run; empty without sections. */
export interface SectionRun {
  index: number;
  title: string;
  instructions: string;
  start: number;
  count: number;
  /** The calculator in this section ("" when the paper does not say). */
  calculator: string;
}

export function sectionRuns(
  sections: readonly { title: string; instructions: string; calculator?: string }[] | null | undefined,
  questions: readonly { section?: number | null }[],
): SectionRun[] {
  if (!sections?.length) return [];
  const runs: SectionRun[] = sections.map((s, index) => ({ index, title: s.title, instructions: s.instructions, start: -1, count: 0, calculator: s.calculator ?? "" }));
  questions.forEach((q, i) => {
    const run = q.section === undefined || q.section === null ? undefined : runs[q.section];
    if (!run) return;
    if (run.start < 0) run.start = i;
    run.count++;
  });
  // A section none of this candidate's questions are in has no tab.
  return runs.filter((r) => r.count > 0);
}

/** The run a paper position is in; undefined without sections. */
export function runAt(runs: readonly SectionRun[], i: number): SectionRun | undefined {
  return runs.find((r) => i >= r.start && i < r.start + r.count);
}

/** How many of a run's questions are answered. */
export function answeredIn(run: SectionRun, answeredAt: (i: number) => boolean): number {
  let n = 0;
  for (let i = run.start; i < run.start + run.count; i++) if (answeredAt(i)) n++;
  return n;
}

/** A paper of timed sections (docs/exams.md, "Sections"): the running
 * section is the paper's last, so its time is the attempt's. */
export function isLastSection(p: Pick<ExamPaper, "section_clock" | "sections">): boolean {
  const c = p.section_clock;
  return !c || c.index >= (p.sections?.length ?? 1) - 1;
}

/** On the break after a timed section (docs/exams.md, "Breaks"): the paper
 * is put away and the break screen shows instead. */
export function onBreak(p: Pick<ExamPaper, "section_clock">): boolean {
  return Boolean(p.section_clock?.break);
}

/** Whether the server's clock (the light poll's) has moved past where the
 * open paper stands: another section, or into or out of its break. The
 * player then reads the paper again. */
export function clockMoved(
  shown: { index: number; break?: boolean } | null | undefined,
  live: { index: number; break?: boolean } | null | undefined,
): boolean {
  if (!shown || !live) return false;
  return live.index !== shown.index || Boolean(live.break) !== Boolean(shown.break);
}

/** The title of the section after a break, from the paper's sections. */
export function nextSectionTitle(p: Pick<ExamPaper, "section_clock" | "sections">): string {
  const i = (p.section_clock?.index ?? -1) + 1;
  return p.sections?.[i]?.title ?? "The next section";
}

/** "10:42 am": when the break ends, in the school's time (Lagos) as every
 * other time in the exam screens is. */
export function startsAtText(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true });
}
