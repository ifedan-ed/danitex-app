// Marking a library chapter on the phone: what is selected, what a tap or
// a long press does to the selection, and what is painted over the text
// (docs/library.md, "Highlights"; docs/mobile-apps.md). Pure, so the tests
// hold it; app/(app)/learn/book/[slug]/[chapter].tsx is the screen.
//
// A selection is an anchor, the chapter's own words (anchors.ts), never a
// place on the screen: what is saved is what is selected, and the website
// paints the same words.
//
// React Native tells a nested <Text> that it was pressed, not where the
// finger went next, so a selection is not dragged out as in a browser. A
// long press takes the sentence under the finger, which is what a reader
// most often wants, and a tap on any word then moves the nearer end of the
// selection to it: any range of words in two or three taps.
import type { TextStyle } from "react-native";

import { parseBlocks, drawnText } from "@/lib/math/parse";
import type { Stretch } from "@/lib/math/marks";
import { anchorOf, placeOf, sentenceAround, wordsOf, type Anchor, type Layout, type Place } from "./anchors";
import type { Scheme } from "@/lib/theme";
import { swatches, type Highlight } from "./highlights";
import type { Segment } from "./reading";

/** Where each piece of a chapter's text begins in the chapter's drawn
 * text: a number for a run of paragraphs or a quote, a number per cell for
 * a table (the head's row first), null for what has no words to mark. */
export type DrawnStart = number | number[][] | null;

/**
 * The text ReadingView draws for a chapter, as one string, with where each
 * of its pieces begins: every MathText's own text (lib/math/parse.ts,
 * drawnText) in the order they are drawn, a line break between them. Code
 * and pictures are drawn but are not the chapter's running text.
 */
export function drawnReading(parts: readonly Segment[]): { text: string; starts: DrawnStart[] } {
  let text = "";
  const add = (s: string): number => {
    const at = text.length;
    text += drawnText(parseBlocks(s)).text + "\n";
    return at;
  };
  const starts = parts.map((p): DrawnStart => {
    switch (p.t) {
      case "text":
      case "quote":
        return add(p.s);
      case "table":
        return [p.head.map(add), ...p.rows.map((row) => p.head.map((_, j) => add(row[j] ?? "")))];
      default:
        return null;
    }
  });
  return { text, starts };
}

/** Where every sentence of a drawn text starts: where its runs are cut so
 * a long press knows the sentence under it. */
export function sentenceStarts(drawn: string): number[] {
  const out: number[] = [];
  let at = 0;
  while (at < drawn.length) {
    const s = sentenceAround(drawn, at);
    if (s.end > s.start) out.push(s.start);
    // Past this sentence and the space or line break after it.
    at = Math.max(s.end, at) + 1;
  }
  return out;
}

/** Where every word starts: the cuts while a selection is being made, so
 * each word answers a tap. */
export function wordStarts(drawn: string): number[] {
  return wordsOf(drawn).map((w) => w.start);
}

/** The sentence under a press at an offset of the drawn text, as an
 * anchor; null where there are no words of the chapter (a formula, code). */
export function sentenceAt(layout: Layout, drawn: string, at: number): Anchor | null {
  const s = sentenceAround(drawn, at);
  return anchorOf(layout, s.start, s.end)?.anchor ?? null;
}

/**
 * The selection after a tap on the word drawn at an offset: a word before
 * the selection becomes its first, a word after it its last, and a word
 * inside it becomes the nearer end (the last when it is as near to both).
 * The selection itself when the tap was not on a word of the chapter.
 */
export function stretchTo(layout: Layout, sel: Anchor, at: number): Anchor {
  const word = anchorOf(layout, at, at + 1)?.anchor;
  if (!word) return sel;
  // Each word's number in the chapter, counting through the blocks.
  const before: number[] = [];
  let n = 0;
  for (const row of layout.words) { before.push(n); n += row.length; }
  const flat = (block: number, w: number) => before[block] + w;
  const tapped = flat(word.start_block, word.start_word);
  let first = flat(sel.start_block, sel.start_word);
  let last = flat(sel.end_block, sel.end_word - 1);
  if (tapped < first) first = tapped;
  else if (tapped > last) last = tapped;
  else if (tapped - first < last - tapped) first = tapped;
  else last = tapped;
  const where = (i: number) => {
    let b = before.length - 1;
    while (b > 0 && before[b] > i) b--;
    return { block: b, word: i - before[b] };
  };
  const a = where(first);
  const z = where(last);
  return { start_block: a.block, start_word: a.word, end_block: z.block, end_word: z.word + 1 };
}

/** The wash behind the words being selected, stronger than any highlight
 * so it shows over one, in each scheme (dark lifts it as it lifts the
 * highlights). */
const PICK: Record<Scheme, TextStyle> = {
  light: { backgroundColor: "rgba(47,127,200,0.34)" },
  dark: { backgroundColor: "rgba(96,165,250,0.42)" },
};

/**
 * What is painted over a chapter: the reader's highlights in their colours,
 * then the sentence being read aloud (underlined in the brand's colour, as
 * on the website, so it shows over a highlight), then the selection. Also
 * answers the highlights that have no place here, to be listed as such.
 */
export function stretchesFor(layout: Layout, marks: readonly Highlight[], said: Place | null, saidColour: string,
  pick: Anchor | null, scheme: Scheme = "light"): { stretches: Stretch[]; unplaced: Set<number> } {
  const swatch = swatches[scheme];
  const stretches: Stretch[] = [];
  const unplaced = new Set<number>();
  for (const m of marks) {
    const place = m.anchor ? placeOf(layout, m.anchor) : null;
    if (place) stretches.push({ ...place, id: m.id, name: `mark-${m.id}`, style: { backgroundColor: swatch[m.colour] } });
    else unplaced.add(m.id);
  }
  stretches.sort((a, b) => a.start - b.start);
  if (said) stretches.push({ ...said, name: "said", style: { color: saidColour, textDecorationLine: "underline" } });
  const picked = pick ? placeOf(layout, pick) : null;
  if (picked) stretches.push({ ...picked, name: "pick", style: PICK[scheme] });
  return { stretches, unplaced };
}
