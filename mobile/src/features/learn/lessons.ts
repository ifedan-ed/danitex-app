// A subject's lessons as sections, and a lesson's place among them: the
// phone's reading of the website's web/src/readings/grouping.ts (sections by
// topic and by a level's scheme of work), lessonMenu.ts (the subject's menu
// beside a lesson, the lesson being read marked) and ReadingPage.tsx
// ("Practise this topic", never offering more questions than the topic has).
// The subject's screen and the lesson's menu are made from the very same
// sections, so the two never disagree. Pure, so the tests hold it.
import type { PrepRequest } from "@/api/prep";
import type { Reading, ReadingSummary, Topic } from "@/api/learn";
import { headings, topicPath, treeOrder } from "./reading";
import { slug } from "../../../../web/src/readings/markdown";

export type LessonPart = {
  key: string;
  /** The subtopic, named from below its major topic ("Kinematics ›
   * Graphs"); null for lessons on the major topic itself or a term. */
  title: string | null;
  readings: ReadingSummary[];
};

export type LessonSection = { key: string; title: string; parts: LessonPart[] };

// The topic at the top of t's branch.
function majorOf(t: Topic, byId: Map<number, Topic>): Topic {
  let top = t;
  for (let guard = 0; top.parent_id && byId.has(top.parent_id) && guard < 50; guard++) top = byId.get(top.parent_id)!;
  return top;
}

/** One section per major (top-level) topic, its subtopics as parts under it,
 * in the topic tree's order; lessons as the API listed them (the editors'
 * order). A lesson on a topic the list does not have still appears, last. */
export function sectionsByTopic(topics: readonly Topic[], readings: readonly ReadingSummary[]): LessonSection[] {
  const byId = new Map(topics.map((t) => [t.id, t]));
  const sections = new Map<number, LessonSection>();
  for (const topic of treeOrder(topics)) {
    const mine = readings.filter((r) => r.topic_id === topic.id);
    if (!mine.length) continue;
    const major = majorOf(topic, byId);
    let s = sections.get(major.id);
    if (!s) {
      s = { key: `topic-${major.id}`, title: major.name, parts: [] };
      sections.set(major.id, s);
    }
    const title = topic.id === major.id ? null : topicPath(topic, topics).split(" › ").slice(1).join(" › ");
    s.parts.push({ key: `topic-${topic.id}`, title, readings: mine });
  }
  const placed = new Set(topics.map((t) => t.id));
  const rest = readings.filter((r) => !placed.has(r.topic_id));
  const out = [...sections.values()];
  if (rest.length) out.push({ key: "topic-other", title: "Other lessons", parts: [{ key: "other", title: null, readings: rest }] });
  return out;
}

/** A level's lessons term by term, in week order; any with no place in the
 * scheme come last, under their topics. */
export function sectionsByScheme(topics: readonly Topic[], readings: readonly ReadingSummary[]): LessonSection[] {
  const terms = new Map<number, ReadingSummary[]>();
  for (const r of readings) if (r.term) terms.set(r.term, [...(terms.get(r.term) ?? []), r]);
  const out: LessonSection[] = [...terms.keys()].sort((a, b) => a - b).map((term) => ({
    key: `term-${term}`, title: `Term ${term}`,
    parts: [{ key: `term-${term}`, title: null, readings: [...terms.get(term)!].sort((a, b) => a.week - b.week || a.sort_order - b.sort_order) }],
  }));
  const unscheduled = readings.filter((r) => !r.term);
  if (unscheduled.length) {
    out.push({ key: "term-none", title: "Other lessons",
      parts: sectionsByTopic(topics, unscheduled).flatMap((s) => s.parts.map((p) => ({ ...p, title: p.title ? `${s.title} › ${p.title}` : s.title }))) });
  }
  return out;
}

/** "Week 4", for a lesson in a scheme of work; null for any other. */
export function weekLabel(r: Pick<ReadingSummary, "term" | "week">): string | null {
  return r.term && r.week ? `Week ${r.week}` : null;
}

/** A lesson's line in a list or menu: its week first when it has one. */
export function lessonLabel(r: Pick<ReadingSummary, "term" | "week" | "title">): string {
  const week = weekLabel(r);
  return week ? `${week}: ${r.title}` : r.title;
}

/** Every lesson of the sections, in the order they are drawn. */
export function inOrder(sections: readonly LessonSection[]): ReadingSummary[] {
  return sections.flatMap((s) => s.parts.flatMap((p) => p.readings));
}

/** The lessons before and after this one, in the subject's (or its level's)
 * order, for Previous and Next under a lesson. */
export function neighbours(sections: readonly LessonSection[], id: number): { prev: ReadingSummary | null; next: ReadingSummary | null } {
  const all = inOrder(sections);
  const i = all.findIndex((r) => r.id === id);
  if (i < 0) return { prev: null, next: null };
  return { prev: all[i - 1] ?? null, next: all[i + 1] ?? null };
}

type Target = { id: number; kind: string; name: string; slug: string };

/** The class level whose scheme of work a lesson belongs to (JSS1, term 1
 * week 4), as the website's useLessonMenu finds it; none for a lesson in no
 * scheme, whose menu is then the subject's topics. */
export function lessonLevel<T extends Target>(r: Pick<Reading, "term" | "target_ids">, targets: readonly T[]): T | undefined {
  if (!r.term) return undefined;
  const ids = r.target_ids ?? [];
  return targets.find((t) => t.kind === "level" && ids.includes(t.id));
}

/** How many questions "Practise this topic" asks for: a short practice, as
 * after reading a section of a textbook. */
export const PRACTISE_COUNT = 10;

/** The practice a lesson offers: its topic's questions, any of them. */
export function practiseRequest(r: Pick<Reading, "subject_id" | "topic_id">): PrepRequest {
  return { mode: "practice", subject_id: r.subject_id, topic_ids: [r.topic_id], which: "all" };
}

/** How many questions to offer: never more than the topic has ("10
 * questions on Waves" when Waves had 2); undefined while still counting. */
export function practiseOffer(available: number | undefined): number | undefined {
  return available === undefined ? undefined : Math.max(0, Math.min(PRACTISE_COUNT, available));
}

/** The heading a link opens a lesson at, by the website's anchor for it
 * ("practical-work" for "## Practical work"), as its place among all the
 * lesson's headings (how ReadingView reports where each is drawn); -1 when
 * the lesson has no such heading, and then it opens at its top. */
export function headingIndex(body: string, anchor: string | undefined): number {
  if (!anchor) return -1;
  return headings(body).findIndex((h) => slug(h.text) === anchor);
}

/** Where a reader is in a lesson's text, kept across a change of text
 * size: the section (k, the heading it is under, -1 before the first) and
 * how far through it (share, 0 to 1). The same pixel offset after the text
 * grows is an earlier part of the lesson, so A+ used to jump the reader
 * back a section or two (iPhone test, 2026-11-21). */
export type ReadingPlace = { k: number; share: number };

/** The section of a reading whose headings start at `heads` (down from the
 * reading's top, in order) and that is `height` tall, and the share of it,
 * at `y`. Pure. */
export function placeAt(y: number, heads: readonly number[], height: number): ReadingPlace {
  let k = -1;
  while (k + 1 < heads.length && heads[k + 1]! <= y) k++;
  const from = k < 0 ? 0 : heads[k]!;
  const to = heads[k + 1] ?? height;
  return { k, share: to > from ? Math.min(1, Math.max(0, (y - from) / (to - from))) : 0 };
}

/** Where `place` is now that the reading is laid out again. Pure. */
export function yOfPlace(place: ReadingPlace, heads: readonly number[], height: number): number {
  const from = place.k < 0 ? 0 : heads[place.k] ?? 0;
  const to = heads[place.k + 1] ?? height;
  return from + place.share * Math.max(0, to - from);
}
