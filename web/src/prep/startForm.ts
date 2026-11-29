// The start form's choices turned into the API's request, with the same
// rules the API applies (prep.Request.Normalise), so a mistake is explained
// next to the field before anything is sent.

import type { PrepRequest, Site } from '../api/types';

export interface StartChoices {
  mode: 'practice' | 'mock';
  subjectId: number | null;
  topicIds: number[];
  // The exams chosen (slugs: jamb, waec, bece), any of which a question may
  // be aimed at, and the years of them.
  targets: string[];
  years: number[];
  // A class level (a target of kind level: jss1, jss2, jss3), or '' for
  // any. Junior questions carry BECE and their class (docs/question-bank.md,
  // "Junior questions"). The API ORs every target it is sent, so a class
  // and an exam together would deal the whole exam: the builder keeps one
  // or the other, and a class is sent as the session's only target.
  level: string;
  count: number;
  timeLimitMinutes: number | null;
  which: 'all' | 'unseen' | 'missed';
  // Objective questions (the API's default), practicals, or both.
  kinds: 'objective' | 'practical' | 'both';
  // Any difficulty, or only easy, medium or hard questions.
  difficulty: '' | 'easy' | 'medium' | 'hard';
  // A timed mock's clock: stops while away (the default) or runs on, as in
  // the real exam (docs/prep.md#pause-and-exit).
  realClock?: boolean;
  // Practice only: the named sets of the subject's questions to practise
  // from (set novels, one year's paper), the union of them; none for the
  // subject's general practice. A mock ignores them.
  setIds: number[];
  // A mock only: set texts (novels, plays kept out of general practice)
  // whose questions are added to it, so its score is not tilted by books
  // the learner is not reading. None by default; practice ignores them.
  // Kept apart from setIds because they mean different things (only these
  // books, or these books as well), so switching between practice and a
  // mock never turns one into the other.
  includeSetIds: number[];
  // My school's questions: the school whose shared questions to practise
  // (GET /prep/schools), or null for danitex's own bank. Its questions have
  // no sets: a set belongs to danitex's bank.
  schoolId?: number | null;
}

export const objectiveTypes = ['mcq', 'true_false', 'fill_blank'] as const;

export const defaultChoices: StartChoices = {
  mode: 'practice', subjectId: null, topicIds: [], targets: [], years: [], level: '', count: 20, timeLimitMinutes: 30, which: 'all', kinds: 'objective', difficulty: '', setIds: [], includeSetIds: [],
};

export const maxQuestions = 200;
// set_ids and include_set_ids take at most this many (prep.MaxSets).
export const maxSetIds = 20;

// The form as this deployment starts it (GET /site): its own question count
// and mock time limit.
export function startDefaults(site: Site): StartChoices {
  return { ...defaultChoices, count: site.limits.prep_default_questions, timeLimitMinutes: site.limits.prep_default_mock_minutes };
}

export type Built = { ok: true; request: PrepRequest } | { ok: false; field: keyof StartChoices; message: string };

export function buildRequest(c: StartChoices): Built {
  if (c.subjectId === null) return { ok: false, field: 'subjectId', message: 'Choose a subject.' };
  if (!Number.isInteger(c.count) || c.count < 1 || c.count > maxQuestions) {
    return { ok: false, field: 'count', message: `Ask for 1 to ${maxQuestions} questions.` };
  }
  if (c.years.length > 0 && c.targets.length === 0) {
    return { ok: false, field: 'years', message: 'Choose an exam (JAMB, WAEC, NECO…) for the years to apply to.' };
  }
  const request: PrepRequest = { mode: c.mode, subject_id: c.subjectId, count: c.count, which: c.which };
  if (c.topicIds.length) request.topic_ids = c.topicIds;
  if (c.level) request.targets = [c.level];
  else if (c.targets.length) request.targets = c.targets;
  if (c.years.length && !c.level) request.years = c.years;
  if (c.kinds === 'practical') request.types = ['practical'];
  if (c.kinds === 'both') request.types = [...objectiveTypes, 'practical'];
  if (c.difficulty) request.difficulty = c.difficulty;
  if (c.schoolId) request.school_id = c.schoolId;
  else if (c.mode === 'practice' && c.setIds.length) request.set_ids = c.setIds;
  else if (c.mode === 'mock' && c.includeSetIds.length) request.include_set_ids = c.includeSetIds;
  // Practice is untimed; the API refuses a time limit on it.
  if (c.mode === 'mock' && c.timeLimitMinutes !== null) {
    const t = c.timeLimitMinutes;
    if (!Number.isInteger(t) || t < 1 || t > 300) {
      return { ok: false, field: 'timeLimitMinutes', message: 'A time limit is 1 to 300 minutes.' };
    }
    request.time_limit_minutes = t;
    if (c.realClock) request.pause_on_leave = false;
  }
  return { ok: true, request };
}

// What the builder asks the API to count as the learner chooses: the same
// filters a session would be dealt from, without the count or the clock.
// Nothing is asked until there is a subject, nor while the years have no
// exam to apply to (the API would refuse it). A mock's set texts are
// counted in, and then the mode goes too, since only a mock takes them.
export function countRequest(c: StartChoices): PrepRequest | null {
  if (c.subjectId === null || (c.years.length > 0 && c.targets.length === 0)) return null;
  const built = buildRequest({ ...c, count: 1, timeLimitMinutes: null });
  if (!built.ok) return null;
  const { count: _count, mode, time_limit_minutes: _t, pause_on_leave: _p, ...filters } = built.request;
  return filters.include_set_ids ? { ...filters, mode } : filters;
}

// What the builder asks POST /prep/sessions/facets: the filters a session
// would be dealt from, as countRequest, but also with no subject yet (every
// subject's count, and every subject's topics for the search), topics only
// with their subject, and years only once there is an exam for them. Each
// count it answers is what POST /prep/sessions/available would say with
// that one value chosen and the rest as sent.
export function facetsRequest(c: StartChoices): PrepRequest {
  const types = c.kinds === 'practical' ? ['practical' as const] : c.kinds === 'both' ? [...objectiveTypes, 'practical' as const] : undefined;
  const subject = c.subjectId !== null;
  return {
    ...(subject ? { subject_id: c.subjectId! } : {}),
    ...(subject && c.topicIds.length ? { topic_ids: c.topicIds } : {}),
    ...(c.level ? { targets: [c.level] }
      : c.targets.length ? { targets: c.targets, ...(c.years.length ? { years: c.years } : {}) } : {}),
    ...(types ? { types } : {}),
    ...(c.difficulty ? { difficulty: c.difficulty } : {}),
    ...(c.which !== 'all' ? { which: c.which } : {}),
    // A school's shared questions have no sets (the API refuses them).
    ...(c.schoolId ? { school_id: c.schoolId }
      : subject && c.mode === 'practice' && c.setIds.length ? { set_ids: c.setIds }
      : subject && c.mode === 'mock' && c.includeSetIds.length ? { include_set_ids: c.includeSetIds, mode: 'mock' as const } : {}),
  };
}

// How many questions Start deals: the number asked for, never more than
// there are (the API would deal fewer anyway, and the button says so).
export function questionsToDeal(count: number, available: number | null): number {
  return available !== null && available > 0 && Number.isInteger(count) ? Math.min(count, available) : count;
}

// The start button's words: what starts, how many questions it deals once
// that is known, and for a mock its time ("Start mock · 20 questions ·
// 45 min").
export function startLabel(c: Pick<StartChoices, 'mode' | 'timeLimitMinutes'>, take: number | null): string {
  const what = c.mode === 'mock' ? 'Start mock' : 'Start practice';
  if (take === null || !Number.isInteger(take) || take < 1) return what;
  const qs = `${take.toLocaleString('en-GB')} question${take === 1 ? '' : 's'}`;
  const time = c.mode === 'mock' ? (c.timeLimitMinutes ? `${c.timeLimitMinutes} min` : 'untimed') : null;
  return [what, qs, time].filter(Boolean).join(' · ');
}

export function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

// The form filled in from a link (the browse pages: "practise this topic",
// "this exam's 2019 paper"): ?mode=, subject=, topic= (repeatable), exam=
// (repeatable, a slug), year= (repeatable) and level= (a class: jss1; it
// takes the place of any exam, as the builder keeps one or the other). Anything malformed is
// ignored, not trusted; the form and the API check the rest as usual.
export function choicesFromQuery(q: URLSearchParams, base: StartChoices = defaultChoices): StartChoices {
  const ids = (k: string) => q.getAll(k).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const subject = ids('subject')[0] ?? null;
  const level = /^[a-z0-9-]{1,60}$/.test(q.get('level') ?? '') ? q.get('level')! : '';
  const exams = level ? [] : q.getAll('exam').filter((s) => /^[a-z0-9-]{1,60}$/.test(s));
  return {
    ...base,
    mode: q.get('mode') === 'mock' ? 'mock' : 'practice',
    subjectId: subject,
    topicIds: subject === null ? [] : ids('topic'),
    targets: exams,
    level,
    years: exams.length ? ids('year').filter((y) => y >= 1950 && y <= 2100) : [],
    // ?set= (repeatable): practise those sets, as many as the API takes.
    setIds: subject === null ? [] : [...new Set(ids('set'))].slice(0, maxSetIds),
    // A link from the Practicals page asks for practicals, and for as many
    // as there are, since a suite of six is a short session by nature.
    kinds: q.get('kinds') === 'practical' ? 'practical' : q.get('kinds') === 'both' ? 'both' : base.kinds,
    count: howMany(q.get('count'), base.count),
    // ?school= opens My school's questions; the page keeps it only if the
    // person may practise that school's questions.
    schoolId: ids('school')[0] ?? null,
  };
}

// A count from a link, trusted only within the form's own limits.
function howMany(given: string | null, fallback: number): number {
  const n = Number(given);
  return Number.isInteger(n) && n >= 1 && n <= maxQuestions ? n : fallback;
}

// The link that fills the form so.
export function startLink(f: { mode?: 'practice' | 'mock'; subjectId: number; topicIds?: number[]; exam?: string;
  years?: number[]; level?: string; kinds?: StartChoices['kinds']; count?: number }): string {
  const q = new URLSearchParams();
  if (f.mode === 'mock') q.set('mode', 'mock');
  q.set('subject', String(f.subjectId));
  for (const t of f.topicIds ?? []) q.append('topic', String(t));
  if (f.exam) q.set('exam', f.exam);
  for (const y of f.years ?? []) q.append('year', String(y));
  if (f.level) q.set('level', f.level);
  if (f.kinds && f.kinds !== 'objective') q.set('kinds', f.kinds);
  if (f.count !== undefined) q.set('count', String(f.count));
  return `/prep/start?${q.toString()}`;
}
