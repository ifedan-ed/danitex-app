// A subject's topics as a tree for the builder's Topics sheet: the website's
// rules (web/src/prep/builder/tree.ts), so choosing a topic on the phone
// deals what it deals on the site. Prep matches a question by the topics it
// is tagged with, so choosing a topic chooses everything under it; a topic
// with nothing under it is left out, since it could only give an empty
// session. Pure, so the rules are tested without a screen.

type TopicIn = { id: number; name: string; parent_id?: number | null; sort_order: number };

export interface TopicNode {
  id: number;
  name: string;
  /** Questions tagged with it or one under it (a question tagged twice in a
   * branch counts twice: rare, and it only ever errs high). */
  count: number;
  children: TopicNode[];
  /** The names above it, root first. */
  trail: string[];
}

/** The tree with each topic's count. `subtree`, when given, is each topic's
 * count with every topic under it as the API counts it (POST
 * /prep/sessions/facets: what a session would deal, a question tagged twice
 * in a branch counted once); otherwise a topic's count is its own plus its
 * children's. */
export function buildTree(topics: readonly TopicIn[], own: ReadonlyMap<string, number>, subtree?: ReadonlyMap<string, number>): TopicNode[] {
  const ids = new Set(topics.map((t) => t.id));
  const byParent = new Map<number | null, TopicIn[]>();
  for (const t of topics) {
    // A parent outside the list (another subject's) makes it a root.
    const p = t.parent_id != null && ids.has(t.parent_id) ? t.parent_id : null;
    byParent.set(p, [...(byParent.get(p) ?? []), t]);
  }
  // `seen` guards against a loop in bad data, which would otherwise recurse forever.
  const grow = (parent: number | null, trail: string[], seen: ReadonlySet<number>): TopicNode[] =>
    (byParent.get(parent) ?? [])
      .filter((t) => !seen.has(t.id))
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      .map((t) => {
        const children = grow(t.id, [...trail, t.name], new Set([...seen, t.id]));
        const count = subtree ? subtree.get(String(t.id)) ?? 0 : (own.get(String(t.id)) ?? 0) + children.reduce((n, c) => n + c.count, 0);
        return { id: t.id, name: t.name, count, children, trail };
      })
      .filter((n) => n.count > 0);
  return grow(null, [], new Set());
}

export function walk(nodes: readonly TopicNode[]): TopicNode[] {
  return nodes.flatMap((n) => [n, ...walk(n.children)]);
}

const subtree = (node: TopicNode) => walk([node]).map((n) => n.id);

export type Checked = "on" | "off" | "some";

export function checkedOf(node: TopicNode, chosen: ReadonlySet<number>): Checked {
  const ids = subtree(node);
  const on = ids.filter((id) => chosen.has(id)).length;
  return on === ids.length ? "on" : on === 0 ? "off" : "some";
}

/** Ticking chooses a topic with everything under it; unticking one wholly or
 * partly chosen lets the whole branch go. */
export function toggleNode(node: TopicNode, chosen: readonly number[]): number[] {
  const ids = subtree(node);
  if (checkedOf(node, new Set(chosen)) === "off") return [...new Set([...chosen, ...ids])];
  const drop = new Set(ids);
  return chosen.filter((id) => !drop.has(id));
}

/** Taking one chosen topic off (its chip in the topics sheet), as the
 * website's removeNode: the whole branch when all of it was chosen,
 * otherwise only the topic itself (its chosen children stay chosen). */
export function removeNode(node: TopicNode, chosen: readonly number[]): number[] {
  if (checkedOf(node, new Set(chosen)) === "on") return toggleNode(node, chosen);
  return chosen.filter((id) => id !== node.id);
}

/** The fewest topics that say what is chosen (a wholly chosen branch is its
 * top topic alone): the row's summary. */
export function summarise(nodes: readonly TopicNode[], chosen: ReadonlySet<number>): TopicNode[] {
  return nodes.flatMap((n) => {
    const c = checkedOf(n, chosen);
    if (c === "on") return [n];
    if (c === "off") return [];
    return [...(chosen.has(n.id) ? [n] : []), ...summarise(n.children, chosen)];
  });
}

/** Topics whose name has every word typed, at most `limit` of them. */
export function searchTopics(nodes: readonly TopicNode[], query: string, limit = 40): TopicNode[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return walk(nodes).filter((n) => words.every((w) => n.name.toLowerCase().includes(w))).slice(0, limit);
}

type AnyTopic = TopicIn & { subject_id: number };

export type Hit =
  | { kind: "subject"; id: number; name: string; count: number }
  | { kind: "topic"; id: number; name: string; subjectId: number; subjectName: string; trail: string[]; count: number };

/** The builder's main search, as PedsHub's: subjects and topics of every
 * subject whose names have every word typed, each with how many questions a
 * session would draw from (`counts`, the API's subject and topic counts
 * with the learner's other choices), best first: subjects, then topics, the
 * fuller first. Nothing with no questions is offered. */
export function searchAll(query: string, subjects: readonly { id: number; name: string }[], topics: readonly AnyTopic[],
  counts: { subject: ReadonlyMap<string, number>; topic: ReadonlyMap<string, number> }, limit = 30): Hit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length || query.trim().length < 2) return [];
  const has = (name: string) => words.every((w) => name.toLowerCase().includes(w));
  const subjectName = new Map(subjects.map((x) => [x.id, x.name]));
  const byId = new Map(topics.map((t) => [t.id, t]));
  const trailOf = (t: AnyTopic): string[] => {
    const out: string[] = [];
    const seen = new Set<number>([t.id]);
    for (let p = t.parent_id; p != null && byId.has(p) && !seen.has(p); p = byId.get(p)!.parent_id) {
      seen.add(p);
      out.unshift(byId.get(p)!.name);
    }
    return out;
  };
  const subjectHits: Hit[] = subjects.filter((x) => has(x.name))
    .map((x) => ({ kind: "subject" as const, id: x.id, name: x.name, count: counts.subject.get(String(x.id)) ?? 0 }))
    .filter((h) => h.count > 0);
  const topicHits: Hit[] = topics.filter((t) => has(t.name) && subjectName.has(t.subject_id))
    .map((t) => ({ kind: "topic" as const, id: t.id, name: t.name, subjectId: t.subject_id, subjectName: subjectName.get(t.subject_id)!,
      trail: trailOf(t), count: counts.topic.get(String(t.id)) ?? 0 }))
    .filter((h) => h.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return [...subjectHits, ...topicHits].slice(0, limit);
}

/** A topic with every topic under it: what choosing it sends (topic_ids),
 * as ticking it in the tree does. */
export function subtreeIds(topics: readonly TopicIn[], id: number): number[] {
  const kids = new Map<number, number[]>();
  for (const t of topics) if (t.parent_id != null) kids.set(t.parent_id, [...(kids.get(t.parent_id) ?? []), t.id]);
  const out: number[] = [];
  const seen = new Set<number>();
  const go = (x: number) => { if (seen.has(x)) return; seen.add(x); out.push(x); (kids.get(x) ?? []).forEach(go); };
  go(id);
  return out;
}
