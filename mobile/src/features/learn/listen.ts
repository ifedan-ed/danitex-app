// Following a chapter as it is read aloud (docs/library.md, "Listening to
// a chapter"): the sentence being said at a moment of the recording, and
// where each sentence is in the chapter as the phone drew it, so it can be
// marked there. placeSentences and sentenceIndexAt are the website's
// (web/src/library/readalong.ts; keep the two in step). Pure.
import { wordsOf, type Place, type Word } from "./anchors";

export type Sentence = { start_ms: number; end_ms: number; plain: string };

/**
 * The sentence being said at a moment: the last one started by then.
 * Between two sentences the last one said stays, so the line and the
 * marker do not flicker empty. -1 before the first.
 */
export function sentenceIndexAt(sentences: readonly Sentence[], ms: number): number {
  let lo = 0;
  let hi = sentences.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (sentences[mid].start_ms <= ms) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return found;
}

export function sentenceAt(sentences: readonly Sentence[], ms: number): Sentence | null {
  const i = sentenceIndexAt(sentences, ms);
  return i < 0 ? null : sentences[i];
}

// How far ahead the first word of a sentence is looked for: past a code
// block or a figure caption the narrator left out, not into the next page.
const FIRST_WORD_REACH = 400;
// How far ahead each later word of a sentence is looked for.
const NEXT_WORD_REACH = 6;

/**
 * Each sentence's place in the drawn text, or null where its words are not
 * found. Sentences are placed in order, each after the one before. Looking,
 * not assuming: the narration leaves out what is not read aloud, and a
 * sentence none of whose words are found gets no marker rather than a
 * marker on the wrong lines.
 */
export function placeSentences(text: string, sentences: readonly Pick<Sentence, "plain">[]): (Place | null)[] {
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
      if (page[p].w !== said[0]) continue;
      if (follow(page, p, said, need).matched >= need) { anchor = p; break; }
    }
    if (anchor < 0) return null;
    const { last } = follow(page, anchor, said, said.length);
    cursor = last + 1;
    return { start: page[anchor].start, end: page[last].end };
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
      if (page[k].w === said[i]) { matched++; last = k; p = k + 1; break; }
    }
  }
  return { matched, last };
}

// Listening speed and where a reader left off, as the website keeps them
// (web/src/library/readalong.ts): the speeds a reading voice stays clear
// at, Speed going round them, and the place kept per chapter (on the phone,
// in AsyncStorage: a convenience, nothing lost when it is cleared). The
// speed is how the phone is used and stays through a sign-out; the places
// say what someone was reading and go with them (lib/wipe.ts).
export const LISTEN_SPEEDS = [0.75, 1, 1.25, 1.5] as const;

/** The next speed after this one, round to the first. */
export function nextSpeed(rate: number): number {
  const i = LISTEN_SPEEDS.findIndex((s) => s === rate);
  return LISTEN_SPEEDS[(i + 1) % LISTEN_SPEEDS.length];
}

/** A kept speed, or Normal when it is missing or not one offered. */
export function readRate(saved: string | null): number {
  const n = Number(saved);
  return (LISTEN_SPEEDS as readonly number[]).includes(n) ? n : 1;
}

export const rateKey = "dx:listen-rate";
export const placeKey = (slug: string, chapter: string) => `dx:listen:${slug}:${chapter}`;

/** Where to start a chapter's recording from a kept place: nowhere (0)
 * when none was kept, or when it is in the last three seconds, where
 * starting again would play only the end. */
export function resumeFrom(saved: string | null, duration: number): number {
  const at = Number(saved);
  if (!Number.isFinite(at) || at <= 0) return 0;
  return duration > 0 && at >= duration - 3 ? 0 : at;
}

/** Whether the place is worth keeping again: every five seconds of
 * listening, not every update. */
export function placeMoved(lastKept: number, now: number): boolean {
  return Math.abs(now - lastKept) >= 5;
}

/** "4:05", "1:02:07". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** Where a finger on the seek track puts the recording, in whole seconds:
 * the share of the track's width to its left, of the whole length, kept
 * inside the recording (a drag runs past either end of a narrow track). */
export function seekAt(x: number, width: number, total: number): number {
  if (!(width > 0) || !(total > 0)) return 0;
  return Math.round(Math.max(0, Math.min(1, x / width)) * total);
}
