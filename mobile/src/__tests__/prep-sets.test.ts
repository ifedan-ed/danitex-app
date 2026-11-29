// Named sets and set texts in the builder (features/prep/startForm.ts), as
// the website's rules (web/src/prep/setTexts.ts, startForm.ts).
import { addedBy, buildRequest, chosenOf, defaultChoices, maxSetTexts, toggleSetText } from "@/features/prep/startForm";
import { halves, marksText, practicalsToDeal, selfMarkState } from "@/features/prep/practical";

const base = { ...defaultChoices, subjectId: 3 };

test("practice deals from the sets chosen (set_ids), a mock never does", () => {
  const r = buildRequest({ ...base, setIds: [9, 12], includeSetIds: [4] });
  expect(r.ok && r.request.set_ids).toEqual([9, 12]);
  expect(r.ok && r.request.set_id).toBeUndefined();
  expect(r.ok && r.request.include_set_ids).toBeUndefined();
  const mock = buildRequest({ ...base, mode: "mock", setIds: [9], includeSetIds: [4] });
  expect(mock.ok && mock.request.set_ids).toBeUndefined();
  expect(mock.ok && mock.request.include_set_ids).toEqual([4]);
});

test("set texts go with a mock only", () => {
  const mock = buildRequest({ ...base, mode: "mock", includeSetIds: [4, 5] });
  expect(mock.ok && mock.request.include_set_ids).toEqual([4, 5]);
  const practice = buildRequest({ ...base, mode: "practice", includeSetIds: [4] });
  expect(practice.ok && practice.request.include_set_ids).toBeUndefined();
});

test("choosing set texts: on, off, never past the API's limit", () => {
  expect(toggleSetText([1], 2)).toEqual([1, 2]);
  expect(toggleSetText([1, 2], 1)).toEqual([2]);
  const full = Array.from({ length: maxSetTexts }, (_, i) => i);
  expect(toggleSetText(full, 99)).toEqual(full);
  const offered = [{ id: 2, questions: 10 }, { id: 5, questions: 4 }];
  // A text no longer offered (another subject's) drops out of what is sent.
  expect(chosenOf([7, 5, 2], offered)).toEqual([2, 5]);
  expect(addedBy([5], offered)).toBe(4);
});

test("a practical's own marking: halves, and where it stands", () => {
  expect(halves(2)).toEqual([0, 0.5, 1, 1.5, 2]);
  expect(marksText(1.5)).toBe("1.5");
  const r = { score: 2, max: 4, check: { score: 2, marks: 2 }, practical: { rubric: [{ marks: 1 }, { marks: 1 }] } };
  const pending = selfMarkState({ ...r, self_marks: null });
  expect(pending.pending).toBe(true);
  expect(pending.headline).toBe("danitex marked 2 of 2");
  expect(pending.line).toMatch(/^The other 2 marks are for you/);
  const done = selfMarkState({ ...r, score: 3, self_marks: [1, 0] });
  expect(done).toMatchObject({ pending: false, right: true, headline: "3 of 4 marks" });
  expect(done.line).toBe("danitex marked 2 of 2; you gave yourself 1 of 2.");
  // Nothing for danitex to check: all the marks are hers.
  expect(selfMarkState({ score: 0, max: 2, self_marks: null, check: { score: 0, marks: 0 }, practical: { rubric: [{ marks: 2 }] } }).headline).toBe("Mark it yourself");
});

test("a question's picture is asked for at the phone's size", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { configure } = require("@/api/client");
  configure({ origin: "https://app.danitex.org", tokens: { access: "", refresh: "" }, save: () => {}, signedOut: () => {} });
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { questionImageUrl } = require("@/features/prep/QuestionImage");
  expect(questionImageUrl("qbank/ab cd.png")).toBe("https://app.danitex.org/api/v1/qbank/images/qbank/ab%20cd.png?size=phone");
});

test("Practise all deals the subject's own count of practicals, not the topics' sum", () => {
  // One practical filed under no topic: the topics list nothing, the subject says 1.
  expect(practicalsToDeal(1, [])).toBe(1);
  // One practical under two topics: the sum says 2, the subject 1.
  expect(practicalsToDeal(1, [{ practicals: 1 }, { practicals: 1 }])).toBe(1);
  // Opened without the subject's count: the topics' sum, as before.
  expect(practicalsToDeal(0, [{ practicals: 3 }, { practicals: 2 }])).toBe(5);
  expect(practicalsToDeal(500, [])).toBe(200);
  expect(practicalsToDeal(0, [])).toBe(0);
});
