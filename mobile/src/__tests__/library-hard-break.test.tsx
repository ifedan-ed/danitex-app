// A Markdown hard break in a library chapter (2026-11-28). Books set a
// title page and a question's parts line by line with a backslash at the
// end of each line ("**The Mole Concept**\" then the author); the phone's
// reader drew the backslash and ran the lines together. The break is
// markup: the reader draws a new line there, and the chapter's stored text
// and its highlights' anchors are left as they were.
import { render, screen } from "@testing-library/react-native";

import { MathText } from "@/components/MathText";
import { lay, placeOf, type Anchor } from "@/features/learn/anchors";
import { drawnReading } from "@/features/learn/marking";
import { segments } from "@/features/learn/reading";
import { drawnText, hardBreak, parseBlocks } from "@/lib/math/parse";

// As the book stores it (library chapter 0 of The Mole Concept).
const page = [
  "# Copyright",
  "",
  "**The Mole Concept**\\",
  "Ada Author",
  "",
  "First edition, 2026",
  "",
  "> 6. (a) State Avogadro's law.\\",
  ">    (b) Explain, using $V \\propto n$, why.",
].join("\n");
// What the API sends for it (internal/library/anchor, Blocks).
const blocks = ["Copyright", "The Mole Concept Ada Author", "First edition, 2026", "(a) State Avogadro's law. (b) Explain, using , why."];

test("a hard break is a backslash or two spaces at the end of a line, not an escaped backslash", () => {
  expect(hardBreak("**The Mole Concept**\\")).toBe(true);
  expect(hardBreak("two spaces  ")).toBe(true);
  expect(hardBreak("a path C:\\\\")).toBe(false);
  expect(hardBreak("three \\\\\\")).toBe(true);
  expect(hardBreak("one space ")).toBe(false);
});

test("the lines either side of a break stay in one paragraph, on two lines, with no backslash", () => {
  const b = parseBlocks("**The Mole Concept**\\\nAda Author");
  expect(b).toEqual([{ t: "para", parts: [{ t: "text", s: "The Mole Concept", bold: true }, { t: "text", s: "\nAda Author" }] }]);
  // A list item's next line after a break is still the item's.
  const item = parseBlocks("6. (a) State the law.\\\n   (b) Explain it.");
  expect(item).toEqual([{ t: "item", marker: "6.", parts: [{ t: "text", s: "(a) State the law.\n(b) Explain it." }] }]);
  // Without a break nothing changes: lines run on, and a line after an item
  // is a paragraph of its own.
  expect(drawnText(parseBlocks("one\ntwo")).text).toBe("one two");
  expect(parseBlocks("- an item\nthen text").map((x) => x.t)).toEqual(["item", "para"]);
  // A break at the very end of a paragraph has nothing after it: as on the
  // website (markdown-it), the backslash is then a character.
  expect(drawnText(parseBlocks("ends here\\")).text).toBe("ends here\\");
});

test("no backslash in the drawn chapter, and an anchor across the break is over the same words", () => {
  const drawn = drawnReading(segments(page));
  expect(drawn.text).not.toContain("\\");
  expect(drawn.text).toContain("The Mole Concept\nAda Author");
  // "Concept the owner": the last word of one line and the first of the next.
  const a: Anchor = { start_block: 1, start_word: 2, end_block: 1, end_word: 4 };
  const p = placeOf(lay(drawn.text, blocks), a)!;
  expect(drawn.text.slice(p.start, p.end)).toBe("Concept\nDaniel");
  const q: Anchor = { start_block: 3, start_word: 4, end_block: 3, end_word: 6 };
  const pq = placeOf(lay(drawn.text, blocks), q)!;
  expect(drawn.text.slice(pq.start, pq.end)).toBe("law.\n(b");
});

const marks = { base: 0, stretches: [], cuts: [] };

test("drawn as the reader draws it: no backslash, and a new line where the break is", async () => {
  // Words only: one <Text>, whose "\n" is the new line.
  await render(<MathText text={"**The Mole Concept**\\\nAda Author"} marks={marks} testID="title" />);
  expect(screen.queryByText(/\\/)).toBeNull();
  expect(screen.getByText("The Mole Concept")).toBeTruthy();
  expect(screen.getByText("\nAda Author")).toBeTruthy();
});

test("with maths, the wrapping row is ended at the break by a full-width piece", async () => {
  const view = await render(<MathText text={"(a) State the law.\\\n(b) Explain $V \\propto n$."} marks={marks} testID="parts" />);
  expect(screen.queryByText(/\\/)).toBeNull();
  const json = JSON.stringify(view.toJSON());
  // Exactly one line break piece, between "law." and "(b)".
  expect(json.match(/"width":"100%","height":0/g)?.length).toBe(1);
  expect(json.indexOf("law.")).toBeLessThan(json.indexOf('"width":"100%"'));
  expect(json.indexOf('"width":"100%"')).toBeLessThan(json.indexOf("(b)"));
});
