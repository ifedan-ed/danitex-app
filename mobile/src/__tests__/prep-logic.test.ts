// Prep's rules apart from the screens: the builder's request, the player's
// state, the review's filters, Home's figures and the offline outbox.
import { buildRequest, countRequest, defaultChoices, facetQuery, toggle } from "@/features/prep/startForm";
import { clockLabel, firstUnanswered, givenFrom, keptIndexes, markLocally, openingIndex, refusedNote, secondsLeft, shouldSend, shownAnswer, withoutRefused, withWaiting } from "@/features/prep/player";
import { flush, outbox, type Store } from "@/features/prep/outbox";
import { greeting, groupWeakest, practiseRequest, sessionRoute, sessionScore, summaryOf } from "@/features/prep/progress";
import { queryString } from "@/api/typed";
import { ApiError } from "@/api/client";

const q = (id: number, answer: string | null, correct: boolean | null = null, flagged = false) =>
  ({ id, answer, correct, flagged, bookmarked: false, group: null, reveal: null, question: {} }) as never;

describe("the builder", () => {
  it("asks for my school's questions without danitex's sets", () => {
    const b = buildRequest({ ...defaultChoices, subjectId: 2, schoolId: 8, setIds: [4], includeSetIds: [5], mode: "mock" });
    expect(b).toMatchObject({ ok: true, request: { school_id: 8 } });
    expect(b.ok && (b.request.set_ids ?? b.request.include_set_ids)).toBeFalsy();
    expect(countRequest({ ...defaultChoices, subjectId: 2, schoolId: 8 })).toMatchObject({ school_id: 8 });
  });
  test("asks for a subject first, then a sensible count", () => {
    expect(buildRequest(defaultChoices)).toMatchObject({ ok: false, field: "subjectId" });
    expect(buildRequest({ ...defaultChoices, subjectId: 2, count: 0 })).toMatchObject({ ok: false, field: "count" });
  });
  test("years need an exam", () => {
    expect(buildRequest({ ...defaultChoices, subjectId: 2, years: [2021] })).toMatchObject({ ok: false, field: "years" });
  });
  test("practice is untimed; a mock carries its time limit", () => {
    const p = buildRequest({ ...defaultChoices, subjectId: 2, topicIds: [5] });
    expect(p).toEqual({ ok: true, request: { mode: "practice", subject_id: 2, count: 20, which: "all", topic_ids: [5] } });
    const m = buildRequest({ ...defaultChoices, subjectId: 2, mode: "mock", timeLimitMinutes: 45, kinds: "both" });
    expect(m.ok && m.request).toMatchObject({ mode: "mock", time_limit_minutes: 45, types: ["mcq", "true_false", "fill_blank", "practical"] });
  });
  test("the count asks without count or clock", () => {
    expect(countRequest(defaultChoices)).toBeNull();
    expect(countRequest({ ...defaultChoices, subjectId: 3, mode: "mock" })).toEqual({ subject_id: 3, which: "all" });
  });
  test("toggle and facets", () => {
    expect(toggle([1, 2], 2)).toEqual([1]);
    expect(toggle([1], 2)).toEqual([1, 2]);
    expect(queryString(facetQuery(4, 7, ["mcq", "fill_blank"], [3, 5]))).toBe("?subject_id=4&target_id=7&type=mcq%2Cfill_blank&topic_id=3%2C5");
  });
});

describe("the player", () => {
  test("picks up where the learner was", () => {
    const given = givenFrom({ questions: [q(1, "A", true), q(2, null), q(3, null)] });
    expect([...given.keys()]).toEqual([1]);
    expect(firstUnanswered([1, 2, 3], given)).toBe(1);
    expect(openingIndex(2, 3, 1)).toBe(2);
    expect(openingIndex(null, 3, 1)).toBe(1);
    const more = withWaiting(given, [{ question_id: 2, answer: "B" }, { question_id: 1, answer: "Z" }]);
    expect(more.get(1)?.answer).toBe("A");
    expect(more.get(2)).toMatchObject({ answer: "B", waiting: true });
  });
  test("the clock and a mock's batches", () => {
    expect(secondsLeft("2026-01-01T00:01:00Z", Date.parse("2026-01-01T00:00:00Z"))).toBe(60);
    expect(secondsLeft(null, 0)).toBeNull();
    expect(shouldSend(5, 600)).toBe(true);
    expect(shouldSend(1, 600)).toBe(false);
    expect(shouldSend(1, 30)).toBe(true);
    expect(clockLabel(75)).toBe("1:15");
    expect(clockLabel(3723)).toBe("1:02:03");
  });
  test("answers and marking offline", () => {
    expect(shownAnswer("colour|color")).toBe("colour or color");
    expect(markLocally("fill_blank", " Colour ", "colour|color")).toBe(true);
    expect(markLocally("mcq", "12", "12")).toBe(true);
    expect(markLocally("mcq", "11", "12")).toBe(false);
  });
  test("the review's filters", () => {
    const qs = [q(1, "A", true), q(2, "B", false, true), q(3, null)];
    expect(keptIndexes(qs, "wrong")).toEqual([1]);
    expect(keptIndexes(qs, "unanswered")).toEqual([2]);
    expect(keptIndexes(qs, "flagged")).toEqual([1]);
    expect(keptIndexes(qs, "all")).toEqual([0, 1, 2]);
  });
});

describe("Home's figures", () => {
  const pt = (percent: number) => ({ percent }) as never;
  test("summary", () => {
    expect(summaryOf([])).toEqual({ finished: 0, average: null, latest: null, change: null });
    expect(summaryOf([pt(40), pt(70)])).toEqual({ finished: 2, average: 55, latest: 70, change: 30 });
  });
  test("weakest topics grouped per subject", () => {
    const w = (subject_id: number, topic_id: number, name: string) => ({ subject_id, topic_id, name, answered: 4, correct: 1, percent: 25 });
    const g = groupWeakest([w(1, 10, "Fractions"), w(2, 20, "Motion"), w(1, 11, "Ratio")]);
    expect(g.map((x) => x.topics.length)).toEqual([2, 1]);
    expect(practiseRequest(g[0])).toMatchObject({ subject_id: 1, topic_ids: [10, 11], count: 10, title: "Practice: Fractions, Ratio" });
  });
  test("session rows", () => {
    const s = { id: 9, answered: 5, questions: 5, correct: 3, finished_at: "x", kind: "standard" } as never;
    expect(sessionScore(s)).toBe("3 of 5 · 60%");
    expect(sessionRoute(s)).toBe("/prep/result/9");
    expect(sessionRoute({ id: 9, finished_at: null, kind: "standard" })).toBe("/prep/session/9");
    expect(greeting(8, "Tolu Adeyemi")).toBe("Good morning, Tolu");
    expect(greeting(20)).toBe("Good evening");
  });
});

describe("the outbox", () => {
  function memory(): Store {
    const m = new Map<string, string>();
    return { getItem: async (k) => m.get(k) ?? null, setItem: async (k, v) => { m.set(k, v); }, removeItem: async (k) => { m.delete(k); } };
  }
  test("the first answer counts, unless the latest stands (CBT)", async () => {
    const box = outbox(memory());
    await box.put(1, { question_id: 5, answer: "A" });
    await box.put(1, { question_id: 5, answer: "B" });
    expect(await box.list(1)).toEqual([{ question_id: 5, answer: "A" }]);
    await box.put(1, { question_id: 5, answer: "C" }, true);
    expect((await box.list(1))[0].answer).toBe("C");
  });
  test("flush sends, drops what was taken, keeps it on failure", async () => {
    const box = outbox(memory());
    await box.put(1, { question_id: 5, answer: "A" });
    const failed = await flush(box, 1, async () => { throw new Error("offline"); });
    expect(failed.left).toBe(1);
    expect(await box.list(1)).toHaveLength(1);
    const sent = await flush(box, 1, async (a) => a.map((x) => ({ question_id: x.question_id, correct: true })));
    expect(sent.replies).toEqual([{ question_id: 5, correct: true }]);
    expect(await box.list(1)).toEqual([]);
  });
  test.each(["C", ""])("a CBT choice changed to %j survives a reply for the previous choice", async (answer) => {
    const box = outbox(memory());
    await box.put(1, { question_id: 5, answer: "A" }, true);
    const first = await flush(box, 1, async ([sent]) => {
      expect(sent?.answer).toBe("A");
      await box.put(1, { question_id: 5, answer }, true);
      return [{ question_id: 5, correct: null }];
    });
    expect(await box.list(1)).toEqual([{ question_id: 5, answer }]);
    expect(first.replies).toEqual([]);
    expect(first.left).toBe(1);
    const next = await flush(box, 1, async ([sent]) => {
      expect(sent?.answer).toBe(answer);
      return [{ question_id: 5, correct: null }];
    });
    expect(next.left).toBe(0);
    expect(next.replies).toHaveLength(1);
  });
  test("a batch refused with 422 is halved until the refused answer is alone: it is dropped, the rest go", async () => {
    const box = outbox(memory());
    for (const q of [5, 6, 7, 8]) await box.put(1, { question_id: q, answer: "A" });
    const calls: number[][] = [];
    const r = await flush(box, 1, async (a) => {
      calls.push(a.map((x) => x.question_id));
      if (a.some((x) => x.question_id === 7)) throw new ApiError(422, "Question 7: an answer here is at most 2000 characters");
      return a.map((x) => ({ question_id: x.question_id, correct: null }));
    });
    expect(calls).toEqual([[5, 6, 7, 8], [5, 6], [7, 8], [7], [8]]);
    expect(r.error).toBeNull();
    expect(r.left).toBe(0);
    expect(r.replies.map((x) => x.question_id)).toEqual([5, 6, 8]);
    expect(r.rejected.map((x) => x.answer.question_id)).toEqual([7]);
    expect(await box.list(1)).toEqual([]);
  });
  test("404 drops the batch as refused; any other failure keeps what was not sent", async () => {
    const box = outbox(memory());
    await box.put(1, { question_id: 5, answer: "A" });
    await box.put(1, { question_id: 6, answer: "B" });
    const gone = await flush(box, 1, async () => { throw new ApiError(404, "Session not found"); });
    expect(gone.rejected.map((x) => x.answer.question_id)).toEqual([5, 6]);
    expect(gone.left).toBe(0);
    for (const q of [5, 6, 7]) await box.put(2, { question_id: q, answer: "A" });
    let n = 0;
    const part = await flush(box, 2, async (a) => {
      if (++n === 1) throw new ApiError(422, "Question 7 is not in this session");
      if (n === 2) return a.map((x) => ({ question_id: x.question_id, correct: null }));
      throw new ApiError(0, "offline");
    });
    expect(part.replies.map((x) => x.question_id)).toEqual([5, 6]);
    expect(part.error).toBeInstanceOf(ApiError);
    expect(part.left).toBe(1);
    expect(part.rejected).toEqual([]);
  });
  test("a refused answer is no longer shown as given, unless a newer one waits, and is named by its number", () => {
    const given = new Map([
      [5, { answer: "A", correct: null, reveal: null, waiting: true }],
      [6, { answer: "C", correct: null, reveal: null, waiting: true }],
    ]);
    const refused = [{ answer: { question_id: 5, answer: "A" }, error: new ApiError(422, "Question 5: too long") }, { answer: { question_id: 6, answer: "B" }, error: new ApiError(422, "Question 6 is not in this session") }];
    expect([...withoutRefused(given, refused).keys()]).toEqual([6]);
    expect(refusedNote(refused, [9, 5, 6])).toBe("The server did not accept your answer to question 2 (too long); question 3 (is not in this session). The rest were saved.");
  });
  test("two simultaneous writes to the same session keep both answers", async () => {
    const box = outbox(memory());
    await box.put(1, { question_id: 5, answer: "A" });
    await Promise.all([
      box.put(1, { question_id: 6, answer: "C" }),
      box.put(1, { question_id: 7, answer: "D" }),
    ]);
    expect((await box.list(1)).map((p) => p.question_id)).toEqual([5, 6, 7]);
  });
});
