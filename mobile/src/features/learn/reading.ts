// What a lesson's (reading's) Markdown is made of, for the phone's reader:
// the pieces MathText does not draw itself (tables, quotes, pictures, code)
// split out, the contents from its headings, and a subject's lessons grouped
// by topic in the topic tree's order (web/src/readings/grouping.ts and
// markdown.ts read the same way, so the phone and the site agree).
// Pure, so the tests hold it.
import type { ReadingSummary, Topic } from "@/api/learn";

export type Segment =
  | { t: "text"; s: string }
  | { t: "table"; head: string[]; rows: string[][] }
  | { t: "quote"; s: string }
  // alt: the description, for screen readers; caption: the lesson's own
  // short title for it (![alt](key "caption")), when it gives one.
  | { t: "picture"; key: string; alt: string; caption?: string }
  | { t: "code"; s: string };

/** One table row's cells, the outer pipes dropped; \| is a pipe in a cell. */
export function cells(line: string): string[] {
  const inner = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return inner.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
}

const isRule = (line: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);

/** A reading picture's key: the only pictures a reading shows (an outside
 * address is never fetched), as the website's readingKey. */
export function readingKey(src: string): boolean {
  return /^(schools\/[0-9]+\/)?readings\/[0-9a-f]{64}\.(png|jpg|webp)$/.test(src);
}

export function segments(body: string): Segment[] {
  const out: Segment[] = [];
  const lines = String(body ?? "").replace(/\r\n/g, "\n").split("\n");
  let text: string[] = [];
  const flush = () => {
    const s = text.join("\n").trim();
    if (s) out.push({ t: "text", s });
    text = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // A fenced code block, as written.
    if (/^\s{0,3}(```|~~~)/.test(line)) {
      flush();
      const fence = line.trim().slice(0, 3);
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith(fence); i++) code.push(lines[i]);
      out.push({ t: "code", s: code.join("\n") });
      continue;
    }
    // A table: a header row, the rule under it, then rows.
    if (line.trim().startsWith("|") && i + 1 < lines.length && isRule(lines[i + 1])) {
      flush();
      const head = cells(line);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].trim().startsWith("|"); i++) rows.push(cells(lines[i]));
      i--;
      out.push({ t: "table", head, rows });
      continue;
    }
    // A quote: the lines starting ">" together.
    if (/^\s*>/.test(line)) {
      flush();
      const q: string[] = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) q.push(lines[i].replace(/^\s*>\s?/, ""));
      i--;
      out.push({ t: "quote", s: q.join("\n") });
      continue;
    }
    // A picture on its own line.
    const pic = /^\s*!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$/.exec(line);
    if (pic) {
      flush();
      const caption = pic[3]?.trim();
      out.push({ t: "picture", alt: pic[1], key: pic[2], ...(caption ? { caption } : {}) });
      continue;
    }
    text.push(line);
  }
  flush();
  return out;
}

export type Heading = { level: 2 | 3; text: string };

// A ## or ### heading line; headings() and atHeadings() read it the same way,
// so the contents and the places they lead to always match.
const HEADING = /^\s{0,3}(#{2,3})\s+(.*?)\s*#*\s*$/;

/** The reading's pieces with every heading starting a text piece of its
 * own, and where each heading (in headings() order) now begins: the lesson
 * measures those pieces, so a tap on its contents scrolls to the heading. */
export function atHeadings(parts: readonly Segment[]): { parts: Segment[]; starts: number[] } {
  const out: Segment[] = [];
  const starts: number[] = [];
  for (const p of parts) {
    if (p.t !== "text") { out.push(p); continue; }
    let run: string[] = [];
    const flush = () => { const s = run.join("\n").trim(); if (s) out.push({ t: "text", s }); run = []; };
    for (const line of p.s.split("\n")) {
      const m = HEADING.exec(line);
      if (m && m[2]) { flush(); starts.push(out.length); }
      run.push(line);
    }
    flush();
  }
  return { parts: out, starts };
}

/** The ## and ### headings outside code, for the lesson's contents. */
export function headings(body: string): Heading[] {
  const out: Heading[] = [];
  let fence = false;
  for (const raw of String(body ?? "").split("\n")) {
    if (/^\s{0,3}(```|~~~)/.test(raw)) { fence = !fence; continue; }
    if (fence) continue;
    const m = HEADING.exec(raw);
    if (m && m[2]) out.push({ level: m[1] === "##" ? 2 : 3, text: m[2] });
  }
  return out;
}

export type TopicGroup = { topic: Topic; path: string; readings: ReadingSummary[] };

/** Topics depth first, each parent before its children, siblings as the API
 * orders them; a topic whose parent is missing still appears. */
export function treeOrder(topics: readonly Topic[]): Topic[] {
  const children = new Map<number | null, Topic[]>();
  for (const t of topics) {
    const k = t.parent_id ?? null;
    children.set(k, [...(children.get(k) ?? []), t]);
  }
  const out: Topic[] = [];
  const seen = new Set<number>();
  const walk = (parent: number | null) => {
    for (const t of children.get(parent) ?? []) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      out.push(t);
      walk(t.id);
    }
  };
  walk(null);
  for (const t of topics) if (!seen.has(t.id)) out.push(t);
  return out;
}

/** "Algebra › Quadratic equations" for a subtopic. */
export function topicPath(topic: Topic, topics: readonly Topic[]): string {
  const byId = new Map(topics.map((t) => [t.id, t]));
  const names = [topic.name];
  let up = topic.parent_id ? byId.get(topic.parent_id) : undefined;
  for (let guard = 0; up && guard < 50; guard++) {
    names.unshift(up.name);
    up = up.parent_id ? byId.get(up.parent_id) : undefined;
  }
  return names.join(" › ");
}

/** Only topics with lessons, in tree order; lessons as the API lists them. */
export function groupByTopic(topics: readonly Topic[], readings: readonly ReadingSummary[]): TopicGroup[] {
  const grouped = treeOrder(topics)
    .map((topic) => ({ topic, path: topicPath(topic, topics), readings: readings.filter((r) => r.topic_id === topic.id) }))
    .filter((g) => g.readings.length > 0);
  // A lesson whose topic the list does not have is still shown, never lost.
  const known = new Set(topics.map((t) => t.id));
  const lost = readings.filter((r) => !known.has(r.topic_id));
  if (lost.length) grouped.push({ topic: { id: 0, name: "Other lessons" } as Topic, path: "Other lessons", readings: lost });
  return grouped;
}

/** About how long a lesson takes to read, at 200 words a minute. */
export function readingMinutes(body: string): number {
  const words = String(body ?? "").replace(/\$[^$]*\$/g, " x ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
