// The book picker's rules, the Prep app's copy of the website's
// (web/src/prep/books.ts), which it must keep saying the same: both are
// tested alike (src/__tests__/books.test.ts, web/src/prep/books.test.ts).
// How a subject's
// sets are named, grouped, ordered, folded and searched. Practice chooses
// the sets it is dealt from (set_ids); a mock or a CBT paper chooses the set
// texts it adds (include_set_ids). docs/prep.md#sets.
//
// Literature has 183 books. Shown as they come that is an A-Z wall of
// "Literature: …", so the picker:
// - drops the prefix a subject's own sets share ("Literature: ") inside
//   that subject's list;
// - groups them by the top-level topic their questions are filed under (the
//   API's `group`, PrepSetGroups): "Drama: African set texts" reads as
//   Drama, then African, as WAEC's paper is laid out;
// - puts the most-asked books first, and folds the ones with few questions
//   under "Older and smaller sets". Nothing in the bank says which texts are
//   on this year's syllabus (no flag, no year range but on three JAMB poem
//   lists), so the question count stands in for it: the current books are
//   the ones the bank has most questions on.

import type { components } from "@/api/schema";
import { maxSetTexts, toggleSetText } from "./startForm";

export type Book = components["schemas"]["SetTextOut"];

// The API takes at most this many, in set_ids and include_set_ids alike.
export const maxBooks = maxSetTexts;
export const toggleBook = toggleSetText;

// A book with fewer questions than this is folded away (it can still be
// searched for and chosen). Five: fewer is not a session's worth.
export const smallBook = 5;

// A subject with this many sets or fewer is one plain list: grouping and
// folding a handful only hides them.
export const groupFrom = 12;

export const foldTitle = "Older and smaller sets";

// "Literature: Things Fall Apart" inside Literature in English is "Things
// Fall Apart". The prefix goes only when it names the subject (each of its
// words is in the subject's name), so "SAT Math: Algebra" keeps the part
// that tells two sections apart.
export function bookTitle(name: string, subjectName?: string): string {
  const at = name.indexOf(": ");
  if (at <= 0 || !subjectName) return name;
  const subject = new Set(words(subjectName));
  const prefix = words(name.slice(0, at));
  return prefix.length > 0 && prefix.every((w) => subject.has(w)) ? name.slice(at + 2) : name;
}

function words(s: string): string[] {
  return fold(s).split(/[^a-z0-9]+/).filter(Boolean);
}

// Lower case without accents, so "Senghor" finds "Léopold Sédar Senghor".
function fold(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

// A top-level topic as a heading and a subheading: "Drama: African set
// texts" is Drama, African; "Poetry: non-African set poems" is Poetry,
// Non-African. One without a colon ("Shakespearean texts") is a heading
// alone.
export function groupTitle(group: string): { head: string; sub: string | null } {
  const at = group.indexOf(": ");
  if (at <= 0) return { head: group, sub: null };
  const sub = group.slice(at + 2).replace(/\s+set\s+\w+$/i, "").trim();
  return { head: group.slice(0, at), sub: sub ? sub[0]!.toUpperCase() + sub.slice(1) : null };
}

// One run of books under a heading (and a subheading), as drawn.
export interface Shelf {
  key: string;
  // The subject, on a paper of several subjects (CBT); null with one.
  subject: string | null;
  head: string | null;
  sub: string | null;
  books: Book[];
}

export interface Shelves {
  shown: Shelf[];
  // Folded under "Older and smaller sets", in the same shelves.
  folded: Shelf[];
  foldedCount: number;
}

const byCount = (a: Book, b: Book) => b.questions - a.questions || a.name.localeCompare(b.name);

// The books laid out: by subject (in the order given), then by group in the
// topic tree's order (ungrouped last), each run most questions first; a
// subject's small books folded when it has many.
export function shelve(books: readonly Book[], subjects: ReadonlyMap<number, string>, subjectOrder?: readonly number[]): Shelves {
  const order = subjectOrder ?? [...new Set(books.map((b) => b.subject_id))];
  const several = new Set(books.map((b) => b.subject_id)).size > 1;
  const shown: Shelf[] = [];
  const folded: Shelf[] = [];
  let foldedCount = 0;
  for (const sid of order) {
    const mine = books.filter((b) => b.subject_id === sid);
    if (mine.length === 0) continue;
    const subject = several ? (subjects.get(sid) ?? null) : null;
    const many = mine.length > groupFrom;
    const groups = new Set(mine.map((b) => b.group));
    const runs = many && groups.size > 1 ? runsOf(mine) : [{ group: "", books: mine }];
    for (const run of runs) {
      const { head, sub } = run.group ? groupTitle(run.group) : { head: runs.length > 1 ? "Other" : null, sub: null };
      const sorted = [...run.books].sort(byCount);
      const big = many ? sorted.filter((b) => b.questions >= smallBook) : sorted;
      const small = many ? sorted.filter((b) => b.questions < smallBook) : [];
      const key = `${sid}:${run.group}`;
      if (big.length) shown.push({ key, subject, head, sub, books: big });
      if (small.length) folded.push({ key, subject, head, sub, books: small });
      foldedCount += small.length;
    }
  }
  return { shown, folded, foldedCount };
}

// A group needs this many books to be a heading of its own. A set whose
// questions carry only general topics lands under one ("Figures of speech",
// first in Literature's tree), and a heading over one book at the top of
// the list is noise: such books go under Other, at the end.
export const minGroup = 3;

// A subject's books by group, the groups in the topic tree's order and the
// ungrouped last.
function runsOf(books: readonly Book[]): { group: string; books: Book[] }[] {
  const size = new Map<string, number>();
  for (const b of books) size.set(b.group, (size.get(b.group) ?? 0) + 1);
  const by = new Map<string, Book[]>();
  for (const b of books) {
    const g = (size.get(b.group) ?? 0) >= minGroup ? b.group : "";
    by.set(g, [...(by.get(g) ?? []), b]);
  }
  const sortOf = (g: string) => (g ? Math.min(...by.get(g)!.map((b) => b.group_sort)) : Infinity);
  return [...by.keys()]
    .sort((a, b) => sortOf(a) - sortOf(b) || a.localeCompare(b))
    .map((group) => ({ group, books: by.get(group)! }));
}

// A search: books whose title or description (which names the author) has
// every word typed, most questions first. Two letters at least, as the
// builder's other searches.
export function findBooks(books: readonly Book[], query: string): Book[] {
  const want = words(query);
  if (want.length === 0 || fold(query).trim().length < 2) return [];
  return books.filter((b) => {
    const hay = words(`${b.name} ${b.description}`);
    return want.every((w) => hay.some((h) => h.startsWith(w)));
  }).sort(byCount);
}

// Where a found book sits, said under it in the results: "Drama · African".
export function placeOf(b: Book): string {
  if (!b.group) return "";
  const { head, sub } = groupTitle(b.group);
  return sub ? `${head} · ${sub}` : head;
}

// The chosen books in the order chosen, those still offered only.
export function chosenBooks(chosen: readonly number[], offered: readonly Book[]): Book[] {
  const by = new Map(offered.map((b) => [b.id, b]));
  return chosen.flatMap((id) => (by.has(id) ? [by.get(id)!] : []));
}
