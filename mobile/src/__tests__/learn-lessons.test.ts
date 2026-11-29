// A subject's lessons as the website lays them out (sections by topic, a
// level's scheme of work term by term in week order), a lesson's place in
// them (previous and next, its level), the practice it offers, where its
// headings begin for the contents to scroll to, and the Lessons link.
import type { ReadingSummary, Topic } from "@/api/learn";
import { inOrder, lessonLabel, lessonLevel, neighbours, practiseOffer, practiseRequest, sectionsByScheme, sectionsByTopic } from "@/features/learn/lessons";
import { atHeadings, headings, segments } from "@/features/learn/reading";
import { appRouteForLink } from "@/lib/links";

const topics = [
  { id: 1, name: "Motion", parent_id: null }, { id: 2, name: "Kinematics", parent_id: 1 }, { id: 3, name: "Graphs", parent_id: 2 },
  { id: 4, name: "Waves", parent_id: null },
] as Topic[];
const r = (id: number, topic_id: number, term = 0, week = 0, sort_order = 0) => ({ id, topic_id, term, week, sort_order, title: `L${id}` }) as ReadingSummary;

test("sections by major topic, subtopics named from below it, none lost", () => {
  const s = sectionsByTopic(topics, [r(1, 3), r(2, 1), r(3, 4), r(4, 2), r(5, 99)]);
  expect(s.map((x) => x.title)).toEqual(["Motion", "Waves", "Other lessons"]);
  expect(s[0].parts.map((p) => [p.title, p.readings.map((x) => x.id)])).toEqual([[null, [2]], ["Kinematics", [4]], ["Kinematics › Graphs", [1]]]);
  expect(inOrder(s).map((x) => x.id)).toEqual([2, 4, 1, 3, 5]);
});

test("a scheme of work reads term by term in week order, the unscheduled last", () => {
  const s = sectionsByScheme(topics, [r(1, 4, 2, 1), r(2, 1, 1, 3), r(3, 1, 1, 1), r(4, 2), r(5, 1, 1, 3, -1)]);
  expect(s.map((x) => x.title)).toEqual(["Term 1", "Term 2", "Other lessons"]);
  expect(s[0].parts[0].readings.map((x) => x.id)).toEqual([3, 5, 2]);
  expect(s[2].parts[0].title).toBe("Motion › Kinematics");
  expect(lessonLabel(r(2, 1, 1, 3))).toBe("Week 3: L2");
  expect(lessonLabel(r(4, 2))).toBe("L4");
});

test("previous and next follow the order drawn", () => {
  const s = sectionsByScheme(topics, [r(1, 1, 1, 2), r(2, 1, 1, 1), r(3, 1, 2, 1)]);
  expect(neighbours(s, 1)).toEqual({ prev: expect.objectContaining({ id: 2 }), next: expect.objectContaining({ id: 3 }) });
  expect(neighbours(s, 2).prev).toBeNull();
  expect(neighbours(s, 3).next).toBeNull();
  expect(neighbours(s, 42)).toEqual({ prev: null, next: null });
});

test("a lesson's level is its class level, only when it is in a scheme", () => {
  const targets = [{ id: 7, kind: "exam", name: "WAEC", slug: "waec" }, { id: 8, kind: "level", name: "JSS1", slug: "jss1" }];
  expect(lessonLevel({ term: 1, target_ids: [7, 8] }, targets)?.name).toBe("JSS1");
  expect(lessonLevel({ term: 0, target_ids: [8] }, targets)).toBeUndefined();
  expect(lessonLevel({ term: 2, target_ids: null }, targets)).toBeUndefined();
});

test("the practice never offers more than the topic has", () => {
  expect(practiseRequest({ subject_id: 3, topic_id: 9 })).toEqual({ mode: "practice", subject_id: 3, topic_ids: [9], which: "all" });
  expect(practiseOffer(undefined)).toBeUndefined();
  expect(practiseOffer(2)).toBe(2);
  expect(practiseOffer(400)).toBe(10);
  expect(practiseOffer(0)).toBe(0);
});

test("every heading starts a piece of its own, in headings() order", () => {
  const body = "Intro line.\n\n## First\n\nSome text.\n\n### Sub\nMore.\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n## Second\nEnd.\n\n```\n## not one\n```";
  const { parts, starts } = atHeadings(segments(body));
  expect(starts).toHaveLength(headings(body).length);
  expect(starts.map((i) => (parts[i] as { s: string }).s.split("\n")[0])).toEqual(["## First", "### Sub", "## Second"]);
  expect(parts[0]).toEqual({ t: "text", s: "Intro line." });
  expect(parts.some((p) => p.t === "code")).toBe(true);
});

test("the website's Lessons page opens the Learn tab, where lessons are searched", () => {
  expect(appRouteForLink("/learn/lessons", "https://app.danitex.org", "prep")).toEqual({ kind: "app", route: "/learn" });
});
