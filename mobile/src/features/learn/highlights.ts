// A reader's highlights in a library book on the phone (docs/library.md,
// "Highlights"; the website's web/src/library/highlights.ts and
// ReadPage.tsx "My highlights"). Pure, so tests hold it.
//
// A highlight is a range of the chapter's own words (anchors.ts), the same
// on the phone and on the website, so one made here is painted there and
// the other way round. marking.ts is how one is made on the phone. One
// with no anchor could not be placed: its words are no longer in the book.
// It is still listed, with its colour and note.
import type { components } from "@/api/schema";
import type { Scheme } from "@/lib/theme";

export type Highlight = components["schemas"]["HighlightOut"];
export type Colour = Highlight["colour"];

export const COLOURS: readonly Colour[] = ["yellow", "green", "blue", "pink"];

/** The highlighter's colour as the website paints it (library.css), by
 * scheme: a translucent wash, so the ink stays the strongest thing on the
 * line. On a dark card the light washes would all but vanish, so dark uses
 * the website's lifted ones; the light text reads on each at over 6:1. */
export const swatches: Record<Scheme, Record<Colour, string>> = {
  light: { yellow: "rgba(250,204,21,0.36)", green: "rgba(52,191,125,0.30)", blue: "rgba(56,152,236,0.26)", pink: "rgba(236,97,158,0.26)" },
  dark: { yellow: "rgba(250,204,21,0.30)", green: "rgba(52,211,153,0.28)", blue: "rgba(96,165,250,0.30)", pink: "rgba(244,114,182,0.28)" },
};

/** The colour's edge, strong enough to see on white, and on the dark card
 * too (3:1 or more there), so one set serves both schemes. */
export const edge: Record<Colour, string> = { yellow: "#d4a90a", green: "#2a9d68", blue: "#2f7fc8", pink: "#c9457f" };

export const colourName: Record<Colour, string> = { yellow: "Yellow", green: "Green", blue: "Blue", pink: "Pink" };

/** A book's highlights by chapter, in reading order: each chapter's heading
 * from the book's contents, the marks in the order the API lists them (as
 * they come in the text, the ones that could not be placed last). */
export function byChapter(marks: readonly Highlight[], contents: readonly { index: number; heading: string; slug: string }[]):
  { index: number; heading: string; slug: string | null; marks: Highlight[] }[] {
  const out = new Map<number, { index: number; heading: string; slug: string | null; marks: Highlight[] }>();
  for (const m of marks) {
    const c = contents.find((x) => x.index === m.chapter_index);
    const g = out.get(m.chapter_index) ?? { index: m.chapter_index, heading: c?.heading || `Chapter ${m.chapter_index}`, slug: c?.slug ?? null, marks: [] };
    g.marks.push(m);
    out.set(m.chapter_index, g);
  }
  return [...out.values()].sort((a, b) => a.index - b.index);
}
