// The Practice builder's choices turned into the API's request, with the
// rules the API applies (prep.Request.Normalise), so a mistake is said next
// to the choice before anything is sent. The website's own rules
// (web/src/prep/startForm.ts), kept the same so a session built on the
// phone is the session the site would build. A named set (a set of the
// bank's questions, practised on its own) and set texts (novels and plays a
// mock adds) are chosen as on the website.
import type { PrepRequest } from "@/api/prep";

export type Mode = "practice" | "mock";
export type Kinds = "objective" | "practical" | "both";

export interface StartChoices {
  mode: Mode;
  subjectId: number | null;
  topicIds: number[];
  targets: string[];
  years: number[];
  /** A class level (a target of kind level: jss1, jss2, jss3), or "" for
   * any, as on the website. Junior questions carry BECE and their class
   * (docs/question-bank.md, "Junior questions"); the API deals any of the
   * targets it is sent, so a class and an exam together would be the whole
   * exam: the builder keeps one or the other, and a class goes alone. */
  level: string;
  count: number;
  /** A mock's limit in minutes; null is a mock with no limit (the website's
   * empty box). Practice is never timed. */
  timeLimitMinutes: number | null;
  which: "all" | "unseen" | "missed";
  kinds: Kinds;
  difficulty: "" | "easy" | "medium" | "hard";
  /** A timed mock's clock keeps running while the learner is away, as in the
   * real exam (docs/prep.md#pause-and-exit); off, it stops. */
  realClock?: boolean;
  /** Practice only: the named sets to practise from, the union of them,
   * instead of the subject's general practice (none). A mock ignores them. */
  setIds: number[];
  /** A mock only: set texts it adds (docs/prep.md#sets); none by default.
   * Kept apart from setIds, as on the website: "only these books" and
   * "these books as well" are different choices, so switching between
   * practice and a mock never turns one into the other. */
  includeSetIds: number[];
  /** My school's questions: the school whose shared questions to practise
   * (GET /prep/schools), or null for danitex's own bank. They have no sets. */
  schoolId?: number | null;
}

export const objectiveTypes = ["mcq", "true_false", "fill_blank"] as const;
export const maxQuestions = 200;
/** set_ids and include_set_ids take at most this many (prep.MaxSets). */
export const maxSetIds = 20;

/** The phone's starting choices: 20 questions, a 30-minute mock (the
 * website's deployment defaults; GET /site can say otherwise). */
export const defaultChoices: StartChoices = {
  mode: "practice", subjectId: null, topicIds: [], targets: [], years: [], level: "", count: 20, timeLimitMinutes: 30, which: "all", kinds: "objective", difficulty: "", setIds: [], includeSetIds: [],
};

/** The builder as this deployment starts it (GET /site): its own question
 * count and mock time, as the website's startDefaults. */
export function startDefaults(limits: { prep_default_questions: number; prep_default_mock_minutes: number }): StartChoices {
  return { ...defaultChoices, count: limits.prep_default_questions, timeLimitMinutes: limits.prep_default_mock_minutes };
}

export function typesOf(kinds: Kinds): readonly string[] {
  return kinds === "practical" ? ["practical"] : kinds === "both" ? [...objectiveTypes, "practical"] : objectiveTypes;
}

export type Built = { ok: true; request: PrepRequest } | { ok: false; field: keyof StartChoices; message: string };

export function buildRequest(c: StartChoices): Built {
  if (c.subjectId === null) return { ok: false, field: "subjectId", message: "Choose a subject." };
  if (!Number.isInteger(c.count) || c.count < 1 || c.count > maxQuestions) {
    return { ok: false, field: "count", message: `Ask for 1 to ${maxQuestions} questions.` };
  }
  if (c.years.length > 0 && c.targets.length === 0) {
    return { ok: false, field: "years", message: "Choose an exam (JAMB, WAEC, NECO…) for the years to apply to." };
  }
  const request: PrepRequest = { mode: c.mode, subject_id: c.subjectId, count: c.count, which: c.which };
  if (c.topicIds.length) request.topic_ids = c.topicIds;
  if (c.level) request.targets = [c.level];
  else if (c.targets.length) request.targets = c.targets;
  if (c.years.length && !c.level) request.years = c.years;
  if (c.kinds === "practical") request.types = ["practical"];
  if (c.kinds === "both") request.types = [...objectiveTypes, "practical"];
  if (c.difficulty) request.difficulty = c.difficulty;
  // A named set deals from that set alone; otherwise a mock may add the set
  // texts chosen (never practice: they are kept out of general practice).
  if (c.schoolId) request.school_id = c.schoolId;
  else if (c.mode === "practice" && c.setIds.length) request.set_ids = c.setIds;
  else if (c.mode === "mock" && c.includeSetIds.length) request.include_set_ids = c.includeSetIds;
  // Practice is untimed (the API refuses a limit on it); a mock with no
  // limit sends none, and only a limited clock can run on while away.
  if (c.mode === "mock" && c.timeLimitMinutes !== null) {
    const t = c.timeLimitMinutes;
    if (!Number.isInteger(t) || t < 1 || t > 300) return { ok: false, field: "timeLimitMinutes", message: "A time limit is 1 to 300 minutes." };
    request.time_limit_minutes = t;
    if (c.realClock) request.pause_on_leave = false;
  }
  return { ok: true, request };
}

/** What the builder asks the API to count as the learner chooses: the
 * filters a session would be dealt from, without the count or the clock.
 * Nothing until there is a subject, nor while years have no exam. */
export function countRequest(c: StartChoices): PrepRequest | null {
  if (c.subjectId === null || (c.years.length > 0 && c.targets.length === 0)) return null;
  const built = buildRequest({ ...c, count: 1, timeLimitMinutes: null });
  if (!built.ok) return null;
  const { count: _count, mode, time_limit_minutes: _t, pause_on_leave: _p, ...filters } = built.request;
  // A mock's set texts are counted in, as on the website; then the mode goes
  // too, since only a mock takes them.
  return filters.include_set_ids ? { ...filters, mode } : filters;
}

/** What the builder asks POST /prep/sessions/facets: the filters a session
 * would be dealt from, as countRequest, but also with no subject yet (the
 * subjects' own counts, and every topic's for the search) and with years
 * only once there is an exam for them. Each count it answers is what
 * POST /prep/sessions/available would say with that one value chosen. */
export function facetsRequest(c: StartChoices): PrepRequest {
  const types = c.kinds === "practical" ? ["practical" as const] : c.kinds === "both" ? [...objectiveTypes, "practical" as const] : undefined;
  return {
    ...(c.subjectId !== null ? { subject_id: c.subjectId } : {}),
    ...(c.topicIds.length && c.subjectId !== null ? { topic_ids: c.topicIds } : {}),
    ...(c.level ? { targets: [c.level] }
      : c.targets.length ? { targets: c.targets, ...(c.years.length ? { years: c.years } : {}) } : {}),
    ...(types ? { types } : {}),
    ...(c.difficulty ? { difficulty: c.difficulty } : {}),
    ...(c.which !== "all" ? { which: c.which } : {}),
    ...(c.schoolId ? { school_id: c.schoolId }
      : c.subjectId !== null && c.mode === "practice" && c.setIds.length ? { set_ids: c.setIds }
      : c.subjectId !== null && c.mode === "mock" && c.includeSetIds.length ? { include_set_ids: c.includeSetIds, mode: "mock" as const } : {}),
  };
}

/** The start button's words, as PedsHub's "Create test · 20 questions": what
 * starts and how many questions it deals (never more than there are), and
 * for a mock its time. */
export function startLabel(c: Pick<StartChoices, "mode" | "timeLimitMinutes">, take: number | null): string {
  const what = c.mode === "mock" ? "Start mock" : "Start practice";
  if (take === null || take < 1) return what;
  const qs = `${take.toLocaleString("en-GB")} question${take === 1 ? "" : "s"}`;
  const time = c.mode === "mock" ? (c.timeLimitMinutes ? `${c.timeLimitMinutes} min` : "untimed") : null;
  return [what, qs, time].filter(Boolean).join(" · ");
}

export function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

type Param = string | string[] | undefined;

/** The builder filled in from a link (Practice, Mocks, a lesson, a browse
 * page): mode, subject, topic (repeatable), exam (repeatable, a slug), year
 * (repeatable), level (a class, in place of any exam), set, kinds, count
 * and school, as the website's
 * choicesFromQuery. Anything malformed is ignored, not trusted; the builder
 * and the API check the rest. */
export function choicesFromParams(p: Record<string, Param>, base: StartChoices = defaultChoices): StartChoices {
  const all = (k: string) => { const v = p[k]; return v === undefined ? [] : Array.isArray(v) ? v : v.split(","); };
  const ids = (k: string) => all(k).map(Number).filter((x) => Number.isInteger(x) && x > 0);
  const one = (k: string) => all(k)[0];
  const subject = ids("subject")[0] ?? null;
  const level = /^[a-z0-9-]{1,60}$/.test(one("level") ?? "") ? one("level")! : "";
  const exams = level ? [] : all("exam").filter((s) => /^[a-z0-9-]{1,60}$/.test(s));
  const count = Number(one("count"));
  const kinds = one("kinds");
  return {
    ...base,
    mode: one("mode") === "mock" ? "mock" : "practice",
    subjectId: subject,
    topicIds: subject === null ? [] : ids("topic"),
    targets: exams,
    level,
    years: exams.length ? ids("year").filter((y) => y >= 1950 && y <= 2100) : [],
    // ?set= (repeatable, or comma-joined): practise those sets.
    setIds: subject === null ? [] : [...new Set(ids("set"))].slice(0, maxSetIds),
    kinds: kinds === "practical" || kinds === "both" ? kinds : base.kinds,
    count: Number.isInteger(count) && count >= 1 && count <= maxQuestions ? count : base.count,
    schoolId: ids("school")[0] ?? null,
  };
}

/** The builder's address for a link into it (Browse, a lesson), as the
 * website's startLink: lists comma-joined, which choicesFromParams reads. */
export function startHref(f: {
  mode?: Mode; subjectId: number; topicIds?: readonly number[]; exam?: string; years?: readonly number[]; level?: string; kinds?: "practical" | "both"; count?: number;
}) {
  const params: Record<string, string> = { subject: String(f.subjectId) };
  if (f.mode === "mock") params.mode = "mock";
  if (f.topicIds?.length) params.topic = f.topicIds.join(",");
  if (f.exam) params.exam = f.exam;
  if (f.years?.length) params.year = f.years.join(",");
  if (f.level) params.level = f.level;
  // A practicals page opens the builder on practicals alone, with as many
  // as there are (choicesFromParams keeps the count within a session's).
  if (f.kinds) params.kinds = f.kinds;
  if (f.count && f.count > 0) params.count = String(Math.min(maxQuestions, f.count));
  return { pathname: "/prep/start" as const, params };
}

/** A facet list as a lookup (value → count). */
export function counts(list: { value: string; count: number }[] | null | undefined): Map<string, number> {
  return new Map((list ?? []).map((f) => [f.value, f.count]));
}

type FacetType = "mcq" | "true_false" | "fill_blank" | "essay" | "practical";

/** The query for the bank's facets (GET /qbank/questions/facets), as the
 * website asks it (web/src/api/endpoints.ts facets): for a subject, one
 * exam, the kinds chosen and the topics (a learner sees published
 * questions only; the API decides that, not the query). */
export function facetQuery(subjectId: number | null, targetId: number | undefined, types: readonly string[], topicIds: readonly number[] = []) {
  return {
    ...(subjectId ? { subject_id: subjectId } : {}),
    ...(targetId ? { target_id: targetId } : {}),
    ...(types.length ? { type: [...types] as FacetType[] } : {}),
    ...(topicIds.length ? { topic_id: [...topicIds] } : {}),
  };
}

// ── Set texts (web/src/prep/setTexts.ts) ────────────────────────────────
// The novels and plays kept out of general practice that a candidate adds
// to a mock or a paper, so a score is not tilted by books they are not
// reading. None chosen by default.

/** The API takes at most this many. */
export const maxSetTexts = 20;

/** Choosing or dropping one, never more than the API takes. */
export function toggleSetText(chosen: readonly number[], id: number): number[] {
  if (chosen.includes(id)) return chosen.filter((x) => x !== id);
  if (chosen.length >= maxSetTexts) return [...chosen];
  return [...chosen, id];
}

/** The chosen ones still offered, in the order offered: what is sent. A
 * text of a subject no longer on the paper drops out. */
export function chosenOf(chosen: readonly number[], offered: readonly { id: number }[]): number[] {
  return offered.filter((t) => chosen.includes(t.id)).map((t) => t.id);
}

/** How many questions the chosen ones add. */
export function addedBy(chosen: readonly number[], offered: readonly { id: number; questions: number }[]): number {
  return offered.filter((t) => chosen.includes(t.id)).reduce((n, t) => n + t.questions, 0);
}
