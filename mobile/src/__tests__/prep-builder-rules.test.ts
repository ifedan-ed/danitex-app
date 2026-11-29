// The builder's rules that the website shares (web/src/prep/startForm.ts,
// builder/tree.ts): a mock with no limit or a real clock, set texts counted
// in a mock, links that fill the builder in, and the topic tree.
import { buildRequest, choicesFromParams, countRequest, defaultChoices, startDefaults } from "@/features/prep/startForm";
import { buildTree, checkedOf, searchTopics, summarise, toggleNode } from "@/features/prep/topicTree";

const mock = { ...defaultChoices, subjectId: 2, mode: "mock" as const };

test("a mock may have no time limit, and only a limited clock runs on while away", () => {
  expect(buildRequest({ ...mock, timeLimitMinutes: null, realClock: true })).toEqual({ ok: true, request: { mode: "mock", subject_id: 2, count: 20, which: "all" } });
  const real = buildRequest({ ...mock, timeLimitMinutes: 60, realClock: true });
  expect(real.ok && real.request).toMatchObject({ time_limit_minutes: 60, pause_on_leave: false });
  expect(buildRequest({ ...mock, timeLimitMinutes: 301 })).toMatchObject({ ok: false, field: "timeLimitMinutes" });
});

test("a mock's set texts are counted in, with the mode that takes them", () => {
  expect(countRequest({ ...mock, includeSetIds: [4] })).toEqual({ subject_id: 2, which: "all", include_set_ids: [4], mode: "mock" });
  expect(countRequest({ ...mock, realClock: true })).toEqual({ subject_id: 2, which: "all" });
});

test("the deployment's defaults start the builder", () => {
  expect(startDefaults({ prep_default_questions: 30, prep_default_mock_minutes: 50 })).toMatchObject({ count: 30, timeLimitMinutes: 50 });
});

test("a link fills the builder in, and anything malformed is ignored", () => {
  const c = choicesFromParams({ mode: "mock", subject: "2", topic: ["5", "6"], exam: "waec", year: ["2019", "1800"], kinds: "both", count: "35", set: "9" });
  expect(c).toMatchObject({ mode: "mock", subjectId: 2, topicIds: [5, 6], targets: ["waec"], years: [2019], kinds: "both", count: 35, setIds: [9] });
  const bad = choicesFromParams({ subject: "x", topic: "5", exam: "WAEC!", year: "2019", count: "900", kinds: "essay" });
  expect(bad).toMatchObject({ subjectId: null, topicIds: [], targets: [], years: [], count: 20, kinds: "objective", setIds: [] });
});

describe("the topic tree", () => {
  const topics = [
    { id: 1, name: "Mechanics", parent_id: null, sort_order: 1 },
    { id: 2, name: "Motion graphs", parent_id: 1, sort_order: 1 },
    { id: 3, name: "Forces", parent_id: 1, sort_order: 2 },
    { id: 4, name: "Empty", parent_id: null, sort_order: 3 },
  ];
  const tree = buildTree(topics, new Map([["2", 5], ["3", 7]]));

  test("a branch counts what is under it; an empty topic is left out", () => {
    expect(tree.map((t) => [t.name, t.count])).toEqual([["Mechanics", 12]]);
  });
  test("ticking a topic brings its branch; unticking a part-chosen one lets it go", () => {
    expect(toggleNode(tree[0], [])).toEqual([1, 2, 3]);
    expect(checkedOf(tree[0], new Set([2]))).toBe("some");
    expect(toggleNode(tree[0], [2])).toEqual([]);
  });
  test("the summary is the fewest names; search finds by words with the path", () => {
    expect(summarise(tree, new Set([1, 2, 3])).map((t) => t.name)).toEqual(["Mechanics"]);
    expect(summarise(tree, new Set([3])).map((t) => t.name)).toEqual(["Forces"]);
    expect(searchTopics(tree, "graphs mot").map((t) => [t.name, t.trail])).toEqual([["Motion graphs", ["Mechanics"]]]);
  });
});

// A class (a level target) goes as the session's only target, without
// years: the API deals any of the targets sent, so a class beside an exam
// would mean the whole exam. A link's class takes the place of its exams.
test("a class is sent alone, and a link's class replaces its exams", () => {
  const c = { ...defaultChoices, subjectId: 2 };
  const both = buildRequest({ ...c, level: "jss2", targets: ["bece"], years: [2019] });
  expect(both.ok && both.request).toEqual({ mode: "practice", subject_id: 2, count: 20, which: "all", targets: ["jss2"] });
  expect(countRequest({ ...c, level: "jss1" })).toEqual({ subject_id: 2, which: "all", targets: ["jss1"] });
  expect(choicesFromParams({ subject: "2", level: "jss3", exam: "bece", year: "2019" })).toMatchObject({ level: "jss3", targets: [], years: [] });
  expect(choicesFromParams({ subject: "2", level: "JSS 3" }).level).toBe("");
});
