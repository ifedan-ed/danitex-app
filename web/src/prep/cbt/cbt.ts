// CBT practice's rules, apart from React: the paper's subjects, the setup's
// plan (counts, time, shortages) as the API will deal it, the keys a JAMB
// candidate uses, the palette's words, the review's filters and the score's
// words. The server deals, keeps the clock and marks; nothing here decides
// what it would not (docs/prep.md#cbt-practice).

import type { CbtAttempt, CbtRequest, CbtSectionResult, CbtSetup, CbtSubjectOption, PrepSession, SessionQuestion, SetText } from '../../api/types';
import { chosenOf } from '../setTexts';
import { startLink } from '../startForm';

// ── The paper ────────────────────────────────────────────────────────────

export interface Section {
  name: string;
  subjectId: number | null;
  want: number;
  // Where its questions sit in the session's list.
  start: number;
  count: number;
}

// The paper's subjects as runs of the session's questions, in order. A
// session that is not a CBT paper is one section.
export function sectionsOf(session: PrepSession): Section[] {
  const questions = session.questions ?? [];
  const at = new Map(questions.map((q, i) => [q.id, i]));
  const out: Section[] = [];
  for (const s of session.sections ?? []) {
    const idx = (s.question_ids ?? []).map((id) => at.get(id)).filter((i): i is number => i !== undefined);
    if (idx.length === 0) continue;
    out.push({ name: s.name, subjectId: s.subject_id, want: s.want, start: Math.min(...idx), count: idx.length });
  }
  if (out.length === 0 && questions.length > 0) out.push({ name: session.title, subjectId: null, want: questions.length, start: 0, count: questions.length });
  return out;
}

export function sectionAt(sections: readonly Section[], index: number): number {
  const i = sections.findIndex((s) => index >= s.start && index < s.start + s.count);
  return Math.max(0, i);
}

export const letters = 'ABCDE';

export function isAnswered(a: string | undefined | null): boolean {
  return a !== undefined && a !== null && a.trim() !== '';
}

export function answeredIn(s: Section, questions: readonly SessionQuestion[], answers: ReadonlyMap<number, string>): number {
  let n = 0;
  for (let i = s.start; i < s.start + s.count; i++) if (isAnswered(answers.get(questions[i]?.id ?? 0))) n++;
  return n;
}

// How the palette names one question for a screen reader.
export function paletteLabel(n: number, answered: boolean, flagged: boolean): string {
  return `Question ${n}, ${answered ? 'answered' : 'not answered'}${flagged ? ', flagged for review' : ''}`;
}

// ── The keys ─────────────────────────────────────────────────────────────

// JAMB's CBT keys: A to D choose an option, N next, P previous, S submit and
// then Y to confirm or N to go back. The arrow keys move too. Escape also
// goes back from the confirmation.
export type CbtAction =
  | { type: 'choose'; index: number }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'submit' }
  | { type: 'confirm' }
  | { type: 'cancel' };

export interface KeyState {
  confirming: boolean;
  optionCount: number;
}

export function keyAction(e: { key: string; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean }, s: KeyState): CbtAction | null {
  if (e.altKey || e.ctrlKey || e.metaKey) return null;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (s.confirming) {
    if (k === 'y') return { type: 'confirm' };
    if (k === 'n' || k === 'Escape') return { type: 'cancel' };
    return null;
  }
  const letter = letters.toLowerCase().indexOf(k);
  if (k.length === 1 && letter >= 0 && letter < s.optionCount) return { type: 'choose', index: letter };
  if (k === 'n' || k === 'ArrowRight') return { type: 'next' };
  if (k === 'p' || k === 'ArrowLeft') return { type: 'prev' };
  if (k === 's') return { type: 'submit' };
  return null;
}

// What the keys do, for the tour and the player's key list.
export const keyList: { keys: string[]; does: string }[] = [
  { keys: ['A', 'B', 'C', 'D'], does: 'Choose that option' },
  { keys: ['N'], does: 'Next question' },
  { keys: ['P'], does: 'Previous question' },
  { keys: ['S'], does: 'Submit (then Y to confirm, N to go back)' },
];

// ── The setup ────────────────────────────────────────────────────────────

export interface Choice {
  mode: 'full' | 'single';
  // The three subjects with Use of English, in the order chosen.
  subjects: number[];
  // A single-subject paper's subject (Use of English allowed).
  single: number | null;
  length: 'full' | 'short';
  year: number | null;
  // pause (the default): practice, the clock stops while away; real: the
  // real exam's clock, which keeps running (docs/prep.md#pause-and-exit).
  clock?: 'pause' | 'real';
}

export const noChoice: Choice = { mode: 'full', subjects: [], single: null, length: 'full', year: null, clock: 'pause' };

export interface PlannedSection {
  option: CbtSubjectOption;
  want: number;
  have: number;
}

export interface Plan {
  sections: PlannedSection[];
  // What will be dealt: each section's want, or what the bank has.
  questions: number;
  minutes: number;
  short: PlannedSection[];
  // Every section can be dealt in full, or with what there is.
  ready: boolean;
  missing: string | null;
}

// The paper's time, as the API works it out (prep.CBTMinutes): the full
// paper's minutes in proportion to the questions, rounded up.
export function minutesFor(setup: CbtSetup, questions: number): number {
  const { minutes, full_questions: full } = setup.shape;
  if (full <= 0 || questions <= 0) return 1;
  if (questions >= full) return minutes;
  return Math.max(1, Math.ceil((minutes * questions) / full));
}

export function planOf(setup: CbtSetup, c: Choice): Plan {
  const byId = new Map<number, CbtSubjectOption>();
  if (setup.english) byId.set(setup.english.id, setup.english);
  for (const s of setup.subjects ?? []) byId.set(s.id, s);
  const ids = c.mode === 'full' ? (setup.english ? [setup.english.id, ...c.subjects] : c.subjects) : c.single === null ? [] : [c.single];
  const sections: PlannedSection[] = [];
  for (const id of ids) {
    const option = byId.get(id);
    if (!option) continue;
    sections.push({ option, want: c.length === 'short' ? option.short : option.full, have: option.available });
  }
  const short = sections.filter((s) => s.have < s.want);
  const asked = sections.reduce((n, s) => n + Math.min(s.want, s.have), 0);
  let missing: string | null = null;
  if (c.mode === 'full' && !setup.english) missing = 'The bank has no Use of English yet, so a full paper cannot be sat. Try one subject.';
  else if (c.mode === 'full' && c.subjects.length < 3) missing = `Choose ${3 - c.subjects.length} more subject${c.subjects.length === 2 ? '' : 's'} to go with Use of English.`;
  else if (c.mode === 'single' && c.single === null) missing = 'Choose a subject.';
  const empty = sections.find((s) => s.have === 0);
  if (!missing && empty) missing = `The bank has no JAMB ${empty.option.name} questions${c.year ? ` from ${c.year}` : ''} yet.`;
  return { sections, questions: asked, minutes: minutesFor(setup, asked), short, ready: missing === null, missing };
}

// The set texts (a novel, a play) of the subjects on the paper, in its
// order: what the setup offers to add.
export function setTextsOn(plan: Plan): SetText[] {
  return plan.sections.flatMap((s) => s.option.set_texts ?? []);
}

// include: the set texts chosen; only those of subjects on the paper are sent.
export function requestOf(c: Choice, allowFewer: boolean, include: readonly number[] = [], offered: readonly SetText[] = []): CbtRequest {
  const r: CbtRequest = { subject_ids: c.mode === 'full' ? c.subjects : c.single === null ? [] : [c.single] };
  const sets = chosenOf(include, offered);
  if (sets.length) r.include_set_ids = sets;
  if (c.length === 'short') r.length = 'short';
  if (c.year) r.year = c.year;
  if (allowFewer) r.allow_fewer = true;
  if (c.clock === 'real') r.pause_on_leave = false;
  return r;
}

// Choosing a subject for the full paper: three at most, in the order picked.
export function toggleSubject(chosen: readonly number[], id: number): number[] {
  if (chosen.includes(id)) return chosen.filter((x) => x !== id);
  if (chosen.length >= 3) return [...chosen];
  return [...chosen, id];
}

// The last full paper's subjects, as far as the bank still has them.
export function lastChoice(setup: CbtSetup): number[] {
  const have = new Set((setup.subjects ?? []).map((s) => s.id));
  return (setup.last ?? []).filter((id) => have.has(id)).slice(0, 3);
}

// ── After ────────────────────────────────────────────────────────────────

export type ReviewFilter = 'all' | 'wrong' | 'unanswered' | 'flagged';

export function reviewMatches(q: SessionQuestion, f: ReviewFilter): boolean {
  if (f === 'wrong') return isAnswered(q.answer) && q.correct === false;
  if (f === 'unanswered') return !isAnswered(q.answer);
  if (f === 'flagged') return q.flagged;
  return true;
}

export function reviewCounts(questions: readonly SessionQuestion[]): Record<ReviewFilter, number> {
  const out: Record<ReviewFilter, number> = { all: 0, wrong: 0, unanswered: 0, flagged: 0 };
  for (const q of questions) for (const f of ['all', 'wrong', 'unanswered', 'flagged'] as const) if (reviewMatches(q, f)) out[f]++;
  return out;
}

// "Practise my weak topics": the normal builder, filled in with the
// subject's weakest topics from this paper.
export function weakLink(s: CbtSectionResult): string | null {
  if (s.subject_id === null) return null;
  const weak = s.weak ?? [];
  return startLink({ subjectId: s.subject_id, topicIds: weak.map((t) => t.topic_id), exam: 'jamb' });
}

export type Tone = 'good' | 'fair' | 'weak';

export function toneOf(score: number, max: number): Tone {
  const share = max > 0 ? score / max : 0;
  return share >= 0.7 ? 'good' : share >= 0.5 ? 'fair' : 'weak';
}

// The finished full papers (out of 400), oldest first, for the trend.
export function trendOf(attempts: readonly CbtAttempt[]): CbtAttempt[] {
  return attempts.filter((a) => a.finished_at && a.score !== null && a.max === 400).reverse();
}

export function describeTrend(points: readonly CbtAttempt[]): string {
  if (points.length === 0) return 'No full papers finished yet.';
  const last = points[points.length - 1]!;
  if (points.length === 1) return `One full paper so far: ${last.score} of 400.`;
  const first = points[0]!;
  const best = Math.max(...points.map((p) => p.score ?? 0));
  const d = (last.score ?? 0) - (first.score ?? 0);
  const change = d === 0 ? 'the same as your first' : `${d > 0 ? 'up' : 'down'} ${Math.abs(d)} from your first (${first.score})`;
  return `Your last ${points.length} full papers: latest ${last.score} of 400, ${change}; best ${best}.`;
}

// ── The tour ─────────────────────────────────────────────────────────────

// What the tour's "One clock" step says happens when the candidate leaves,
// for the clock chosen on the setup page. The default pauses (practice);
// only the real exam's clock runs on, so the tour must not say it always
// does (it used to). The tour is opened from the setup page, where the
// choice is known, and changes if the choice does.
export function tourClockLine(clock: Choice['clock']): string {
  return clock === 'real'
    ? 'Every answer is saved as you give it. You chose the real exam\'s clock: close the page and it keeps running, as at a JAMB centre; come back to carry on. At zero your paper is submitted for you.'
    : 'Every answer is saved as you give it. Close the page or lose the connection and the clock stops until you come back, then you carry on where you left off. At zero your paper is submitted for you.';
}

const tourKey = 'danitex.cbt-tour-seen';

export function tourSeen(): boolean {
  try {
    return localStorage.getItem(tourKey) === '1';
  } catch {
    return false;
  }
}

export function rememberTour(seen: boolean): void {
  try {
    if (seen) localStorage.setItem(tourKey, '1');
    else localStorage.removeItem(tourKey);
  } catch {
    // A browser that keeps nothing shows the tour each time; it can be skipped.
  }
}
