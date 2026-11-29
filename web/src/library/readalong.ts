// Following a chapter's recording in its text, without a browser
// (docs/library.md, "Listening to a chapter").
//
// The API gives each spoken sentence its written words ("plain": what the
// page shows outside the maths) and when it is said. The marker has to sit
// over those words in the chapter as this screen drew it: in the browser,
// the rendered text highlights.ts reads from the page, maths counting as
// nothing. So each sentence's words are looked for in that text, in order,
// and the sentence is placed from its first word found to its last.
//
// placeSentences and sentenceAt are pure and the app's too
// (mobile/src/features/learn/listen.ts is a copy; keep the two in step).
//
// Looking, not assuming: the narration leaves out what is not read aloud
// (code, pictures' captions), and the reader shows what Markdown made of
// the source, which is not always word for word what the narrator was
// given. A word not found close to where the last one was is passed over,
// and a sentence none of whose words are found is left unplaced — no
// marker, rather than a marker on the wrong lines.

import { wordsOf, type Place, type Word } from './anchors';
import { textRuns } from './highlights';

export { wordsOf, type Place };

export interface TimedSentence {
  plain: string;
  start_ms: number;
  end_ms: number;
}

// How far ahead the first word of a sentence is looked for: past a code
// block or a figure caption the narrator left out, not into the next page.
const FIRST_WORD_REACH = 400;
// How far ahead each later word of a sentence is looked for.
const NEXT_WORD_REACH = 6;

/**
 * Each sentence's place in the rendered text, or null where its words are
 * not found. Sentences are placed in order, each after the one before.
 */
export function placeSentences(text: string, sentences: readonly Pick<TimedSentence, 'plain'>[]): (Place | null)[] {
  const page = wordsOf(text);
  let cursor = 0;
  return sentences.map((s) => {
    const said = wordsOf(s.plain).map((x) => x.w);
    if (said.length === 0) return null;
    // The first word is taken where it is followed by the sentence's next
    // words, so a common word ("the") does not anchor a sentence on the
    // wrong line.
    const need = Math.min(said.length, 3);
    let anchor = -1;
    for (let p = cursor; p < Math.min(page.length, cursor + FIRST_WORD_REACH); p++) {
      if (page[p]!.w !== said[0]) continue;
      if (follow(page, p, said, need).matched >= need) {
        anchor = p;
        break;
      }
    }
    if (anchor < 0) return null;
    const { last } = follow(page, anchor, said, said.length);
    cursor = last + 1;
    return { start: page[anchor]!.start, end: page[last]!.end };
  });
}

// Follows the sentence's words from page[at] (which is said[0]), passing
// over words of either side that are not matched nearby.
function follow(page: Word[], at: number, said: string[], upTo: number): { matched: number; last: number } {
  let matched = 1;
  let last = at;
  let p = at + 1;
  for (let i = 1; i < said.length && matched < upTo; i++) {
    for (let k = p; k < Math.min(page.length, p + NEXT_WORD_REACH); k++) {
      if (page[k]!.w === said[i]) {
        matched++;
        last = k;
        p = k + 1;
        break;
      }
    }
  }
  return { matched, last };
}

/**
 * The sentence being said at a moment: the last one started by then. A
 * pause between sentences keeps the one before marked, so the marker does
 * not flicker off between them. -1 before the first.
 */
export function sentenceAt(sentences: readonly TimedSentence[], ms: number): number {
  let lo = 0;
  let hi = sentences.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (sentences[mid]!.start_ms <= ms) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

/** The sentence placed over an offset in the text (where a reader tapped), or -1. */
export function sentenceOver(places: readonly (Place | null)[], offset: number): number {
  for (let i = 0; i < places.length; i++) {
    const p = places[i];
    if (p && offset >= p.start && offset <= p.end) return i;
  }
  // Between sentences: the next one placed after the tap.
  for (let i = 0; i < places.length; i++) {
    const p = places[i];
    if (p && p.start > offset) return i;
  }
  return -1;
}

/** A DOM range over [start, end) of a container's rendered text, maths skipped. */
export function rangeOver(root: Node, place: Place): Range | null {
  const runs = textRuns(root);
  const first = runs.find((r) => r.end > place.start);
  const last = [...runs].reverse().find((r) => r.start < place.end);
  if (!first || !last) return null;
  const range = root.ownerDocument!.createRange();
  range.setStart(first.node, Math.max(0, place.start - first.start));
  range.setEnd(last.node, Math.min(last.node.data.length, place.end - last.start));
  return range;
}

/** The offset into a container's rendered text of a point in one of its text nodes, or null. */
export function offsetAt(root: Node, node: Node, offset: number): number | null {
  for (const r of textRuns(root)) {
    if (r.node === node) return r.start + offset;
  }
  return null;
}

/** "4:05", "1:02:07". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export const SPEEDS = [0.75, 1, 1.25, 1.5] as const;

/** The next speed after this one, round to the first. */
export function nextSpeed(rate: number): number {
  const i = SPEEDS.findIndex((s) => s === rate);
  return SPEEDS[(i + 1) % SPEEDS.length]!;
}

// Where a reader left off, per chapter, and the speed they listen at. The
// browser's own: a convenience, and nothing is lost when it is cleared.
const placeKey = (slug: string, chapter: string) => `danitex.listen.${slug}.${chapter}`;
const rateKey = 'danitex.listen.rate';

export function savedPlace(slug: string, chapter: string): number {
  try {
    const n = Number(localStorage.getItem(placeKey(slug, chapter)));
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function savePlace(slug: string, chapter: string, seconds: number) {
  try {
    if (seconds > 0) localStorage.setItem(placeKey(slug, chapter), String(Math.floor(seconds)));
    else localStorage.removeItem(placeKey(slug, chapter));
  } catch {
    // Private windows and full storage: the place is simply not kept.
  }
}

export function savedRate(): number {
  try {
    const n = Number(localStorage.getItem(rateKey));
    return (SPEEDS as readonly number[]).includes(n) ? n : 1;
  } catch {
    return 1;
  }
}

export function saveRate(rate: number) {
  try {
    localStorage.setItem(rateKey, String(rate));
  } catch {
    // As above.
  }
}
