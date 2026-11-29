// Marking a library chapter on the phone, without a screen: the text the
// reader draws, the pieces a run is cut into, what a long press and a tap
// select, what is painted, and where the read-along's sentences are.
import { lay, type Anchor } from "@/features/learn/anchors";
import type { Highlight } from "@/features/learn/highlights";
import { placeSentences, sentenceIndexAt } from "@/features/learn/listen";
import { drawnReading, sentenceAt, sentenceStarts, stretchTo, stretchesFor, wordStarts } from "@/features/learn/marking";
import { segments } from "@/features/learn/reading";
import { pieces, sameStretches, touching, type Stretch } from "@/lib/math/marks";
import { drawnText, parseBlocks } from "@/lib/math/parse";

const body = [
  "# Where it came from",
  "",
  "Nobody **invented** the mole. It was built, piece by piece, by chemists who needed $n = m/M$ to count.",
  "",
  "> One mole of carbon is 12 grams.",
  "",
  "- the mass in grams",
  "- the molar mass",
  "",
  "```",
  "print(6.02e23)",
  "```",
  "",
  "| Substance | Mass |",
  "|---|---|",
  "| Carbon | 12 |",
].join("\n");
// What the API sends for it (internal/library/anchor, Blocks).
const blocks = [
  "Where it came from",
  "Nobody invented the mole. It was built, piece by piece, by chemists who needed to count.",
  "One mole of carbon is 12 grams.",
  "the mass in grams",
  "the molar mass",
  "Substance Mass",
  "Carbon 12",
];
const at = (start_block: number, start_word: number, end_block: number, end_word: number): Anchor => ({ start_block, start_word, end_block, end_word });
const drawn = drawnReading(segments(body));
const layout = lay(drawn.text, blocks);
const mark = (id: number, anchor: Anchor | undefined, colour: Highlight["colour"] = "yellow"): Highlight =>
  ({ id, chapter_index: 0, anchor, quote: "", colour, created_at: "2026-11-12T10:00:00Z" });

test("the text MathText draws: words as written, maths and list markers as nothing", () => {
  const d = drawnText(parseBlocks("Take $n$ moles.\n\n- of **salt**\n\n$$x$$"));
  expect(d.text).toBe("Take  moles.\nof salt\n");
  expect(d.spans).toEqual([[0, 12], [13, 20], [21, 21]]);
  // The second block's parts: "of " and the bold "salt".
  expect(d.starts[1]).toEqual([13, 16]);
});

test("a chapter's drawn text has every piece the reader draws but code, in order", () => {
  expect(drawn.text).toContain("Nobody invented the mole.");
  expect(drawn.text).not.toContain("print");
  expect(drawn.text.indexOf("One mole")).toBeGreaterThan(drawn.text.indexOf("to count."));
  // A number for a run of paragraphs or a quote, one per cell for a table, nothing for code.
  expect(drawn.starts.map((s) => (s === null ? "none" : typeof s === "number" ? "text" : "table"))).toEqual(["text", "text", "text", "none", "table"]);
  const table = drawn.starts[4] as number[][];
  expect(drawn.text.slice(table[1][0], table[1][0] + 6)).toBe("Carbon");
});

test("every block of the chapter is found in what the phone draws", () => {
  expect(layout.words.every((row) => row.every(Boolean))).toBe(true);
});

test("a run is cut where a stretch begins or ends and at the cuts", () => {
  const hl: Stretch = { start: 4, end: 8, style: { backgroundColor: "y" }, id: 7, name: "mark-7" };
  const said: Stretch = { start: 6, end: 20, style: { textDecorationLine: "underline" }, name: "said" };
  const got = pieces(0, "The mole is a number", [hl, said], [12]);
  expect(got.map((p) => [p.at, p.s])).toEqual([[0, "The "], [4, "mo"], [6, "le"], [8, " is "], [12, "a number"]]);
  expect(got[1]).toMatchObject({ id: 7, name: "mark-7", style: { backgroundColor: "y" } });
  // Where two meet, both styles show and the highlight still answers a tap.
  expect(got[2]).toMatchObject({ id: 7, name: "said", style: { backgroundColor: "y", textDecorationLine: "underline" } });
  expect(got[0].style).toBeUndefined();
  // A run elsewhere is one piece, untouched.
  expect(pieces(40, "elsewhere", [hl, said], [12])).toEqual([{ at: 40, s: "elsewhere" }]);
});

test("a block is drawn again only when its own stretches differ", () => {
  const a: Stretch[] = [{ start: 4, end: 8, style: { backgroundColor: "y" }, id: 7 }, { start: 30, end: 40, style: { color: "g" }, name: "said" }];
  const moved: Stretch[] = [{ start: 4, end: 8, style: { backgroundColor: "y" }, id: 7 }, { start: 50, end: 60, style: { color: "g" }, name: "said" }];
  // The first paragraph's stretches are the same though every object is new.
  expect(sameStretches(touching(a, 0, 20), touching(moved, 0, 20))).toBe(true);
  expect(sameStretches(touching(a, 20, 45), touching(moved, 20, 45))).toBe(false);
  expect(sameStretches([{ ...a[0], style: { backgroundColor: "b" } }], [a[0]])).toBe(false);
});

test("a long press takes the sentence under it", () => {
  expect(sentenceStarts("One. Two is here. Three\nFour.")).toEqual([0, 5, 18, 24]);
  const press = drawn.text.indexOf("It was built");
  expect(sentenceAt(layout, drawn.text, press)).toEqual(at(1, 4, 1, 16));
  // Anywhere in the sentence, and at its first character after the space.
  expect(sentenceAt(layout, drawn.text, drawn.text.indexOf("chemists"))).toEqual(at(1, 4, 1, 16));
  expect(sentenceAt(layout, drawn.text, drawn.text.indexOf("Nobody"))).toEqual(at(1, 0, 1, 4));
});

test("a tap moves the nearer end of the selection to the word", () => {
  const sel = at(1, 4, 1, 16); // It was built, piece by piece, by chemists who needed to count
  const tapOn = (word: string, from = sel) => stretchTo(layout, from, drawn.text.indexOf(word));
  expect(wordStarts("It was").length).toBe(2);
  // Inside, nearer the start: the start moves.
  expect(tapOn("built")).toEqual(at(1, 6, 1, 16));
  // Inside, nearer the end: the end moves, and takes the word.
  expect(tapOn("chemists")).toEqual(at(1, 4, 1, 12));
  // Before it: the start; after it, in another block: the end.
  expect(tapOn("Nobody")).toEqual(at(1, 0, 1, 16));
  expect(tapOn("carbon")).toEqual(at(1, 4, 2, 4));
  // Down to one word and out again.
  const one = tapOn("It", at(1, 4, 1, 6));
  expect(one).toEqual(at(1, 4, 1, 6));
  expect(stretchTo(layout, at(1, 4, 1, 5), drawn.text.indexOf("was"))).toEqual(at(1, 4, 1, 6));
  // A tap that is not on a word of the chapter changes nothing.
  expect(stretchTo(layout, sel, drawn.text.length + 5)).toEqual(sel);
});

test("what is painted: highlights, then the sentence said, then the selection", () => {
  const saidPlace = placeSentences(drawn.text, [{ plain: "Where it came from" }, { plain: "Nobody invented the mole." }])[1]!;
  const { stretches, unplaced } = stretchesFor(layout, [mark(2, at(3, 1, 3, 4), "green"), mark(1, at(1, 0, 1, 2)), mark(3, undefined), mark(4, at(40, 0, 40, 1))],
    saidPlace, "#123", at(1, 4, 1, 6));
  expect(stretches.map((s) => s.name)).toEqual(["mark-1", "mark-2", "said", "pick"]);
  expect(stretches.map((s) => drawn.text.slice(s.start, s.end))).toEqual(["Nobody invented", "mass in grams", "Nobody invented the mole", "It was"]);
  // A highlight the book no longer has, and one not of this chapter's text, are listed and not painted.
  expect([...unplaced]).toEqual([3, 4]);
});

test("the read-along: each sentence in the drawn text, and the one being said", () => {
  const sentences = [
    { plain: "Where it came from", start_ms: 0, end_ms: 1500 },
    { plain: "Nobody invented the mole.", start_ms: 2000, end_ms: 4000 },
    // The formula is spoken, not written.
    { plain: "It was built, piece by piece, by chemists who needed to count.", start_ms: 4500, end_ms: 9000 },
    { plain: "This sentence is not in the chapter.", start_ms: 9500, end_ms: 10000 },
  ];
  const places = placeSentences(drawn.text, sentences);
  expect(drawn.text.slice(places[2]!.start, places[2]!.end)).toBe("It was built, piece by piece, by chemists who needed  to count");
  expect(places[3]).toBeNull();
  expect(sentenceIndexAt(sentences, 100)).toBe(0);
  expect(sentenceIndexAt(sentences, 4200)).toBe(1);
  expect(sentenceIndexAt([], 4200)).toBe(-1);
});
