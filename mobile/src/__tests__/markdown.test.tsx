// The phone's Markdown (lib/math/markdown.ts, components/Markdown.tsx): every
// element the tutor and the bank write, read into the tree and drawn, with
// maths inside each of them, against real tutor answers. The "reserved"
// answer is the one whose table came out as raw pipes in the app
// (2026-11-14).
import { fireEvent, render, screen, within } from "@testing-library/react-native";

import { configure } from "@/api/client";
import { columnNeeds, columnShares, columnWidths, pinsFirstColumn, tableFits } from "@/components/Markdown";
import { MathText } from "@/components/MathText";
import { KITCHEN_SINK, RESERVED, TEETH } from "@/lib/math/fixtures/tutor-replies";
import { parseMarkdown, runsText, type MdBlock, type MdInline } from "@/lib/math/markdown";
import { isPlain } from "@/lib/math/parse";

jest.setTimeout(30000);
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

const blocks = (src: string, breaks = true) => parseMarkdown(src, { breaks }).map((t) => t.block);
const find = <T extends MdBlock["t"]>(bs: MdBlock[], t: T) => bs.filter((b): b is Extract<MdBlock, { t: T }> => b.t === t);
const text = (parts: MdInline[]) => runsText(parts);

beforeEach(() => configure({ origin: "https://app.danitex.org", tokens: { access: "", refresh: "" }, save: () => {}, signedOut: () => {} }));

describe("underlined words in exam questions", () => {
  test("the JAMB stem shows just the target phrase underlined", async () => {
    const stem = "I <u>would rather not attend</u> the meeting.";
    expect(isPlain(stem)).toBe(false);
    await render(<MathText text={stem} selectable={false} />);
    expect(screen.getByText("would rather not attend")).toHaveStyle({ textDecorationLine: "underline" });
    expect(screen.queryByText(/<\/?u>/)).toBeNull();
  });

  test("a SAT sentence keeps its emphasis and maths without leaking the underline", () => {
    const parts = find(blocks("A <u>**ring** of $10^6$ pieces</u> or <u>two</u>."), "para")[0].parts;
    expect(parts).toEqual([
      { t: "text", s: "A " }, { t: "text", s: "ring", bold: true, underline: true },
      { t: "text", s: " of ", underline: true }, { t: "math", tex: "10^6" },
      { t: "text", s: " pieces", underline: true }, { t: "text", s: " or " },
      { t: "text", s: "two", underline: true }, { t: "text", s: "." },
    ]);
  });

  test("code, escapes, attributes and unmatched markers stay literal", () => {
    for (const s of ['<u class="x">words</u>', "<u>unclosed", "extra</u>"]) {
      expect(find(blocks(s), "para")[0].parts).toEqual([{ t: "text", s }]);
    }
    expect(find(blocks("\\<u>literal</u>"), "para")[0].parts).toEqual([{ t: "text", s: "<u>literal</u>" }]);
    expect(find(blocks("<u>word `</u>`"), "para")[0].parts).toEqual([{ t: "text", s: "<u>word " }, { t: "code", s: "</u>" }]);
  });
});

describe("reading real tutor answers", () => {
  test("the 'Why the other three fail' table is a table, its cells bold and plain", () => {
    const bs = blocks(RESERVED);
    const [table] = find(bs, "table");
    expect(table.head.map(text)).toEqual(["Option", "Why it's wrong"]);
    expect(table.rows.map((r) => text(r[0]))).toEqual(["Booked", "Set aside", "Suspicious"]);
    expect(table.rows[0][0][0]).toMatchObject({ t: "text", s: "Booked", bold: true });
    // Italic inside a cell: "nobody has *put him aside*".
    expect(table.rows[1][1].some((p) => p.t === "text" && p.italic && p.s === "put him aside")).toBe(true);
    // Nothing of the table is left as words in a paragraph.
    for (const p of find(bs, "para")) expect(text(p.parts)).not.toMatch(/\|---/);
  });

  test("its headings, quote and lists", () => {
    const bs = blocks(RESERVED);
    expect(find(bs, "heading").map((h) => [h.level, text(h.parts)])).toContainEqual([1, "Question 88164 — \"reserved\""]);
    expect(find(bs, "heading").filter((h) => h.level === 2)).toHaveLength(6);
    expect(find(bs, "quote")).toHaveLength(1);
    const lists = find(bs, "list");
    expect(lists.map((l) => [l.ordered, l.items.length])).toEqual([[false, 3], [true, 2]]);
  });

  test("a three-column table and display maths", () => {
    const bs = blocks(TEETH);
    const [table] = find(bs, "table");
    expect(table.head.map(text)).toEqual(["Tooth", "Shape", "Job"]);
    expect(table.rows).toHaveLength(4);
    expect(find(bs, "math")[0].tex).toContain("\\rightarrow");
  });
});

describe("every element", () => {
  const bs = blocks(KITCHEN_SINK);

  test("headings at all six levels", () => {
    expect(find(bs, "heading").map((h) => h.level)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  test("bold, italic, both, struck out, code and inline maths", () => {
    const para = find(bs, "para")[0].parts;
    expect(para).toContainEqual({ t: "text", s: "bold", bold: true });
    expect(para).toContainEqual({ t: "text", s: "italic", italic: true });
    expect(para).toContainEqual({ t: "text", s: "both", bold: true, italic: true });
    expect(para).toContainEqual({ t: "text", s: "struck out", strike: true });
    expect(para).toContainEqual({ t: "code", s: "code" });
    expect(para).toContainEqual({ t: "math", tex: "x^2 + 1" });
  });

  test("a single line break is kept in a chat message and a space in a lesson", () => {
    // "…inline.⏎A line broken⏎here, …": two breaks.
    expect(find(bs, "para")[0].parts.filter((p) => p.t === "break")).toHaveLength(2);
    expect(find(blocks(KITCHEN_SINK, false), "para")[0].parts.some((p) => p.t === "break")).toBe(false);
  });

  test("links, written and bare", () => {
    const para = find(bs, "para")[0].parts;
    expect(para).toContainEqual({ t: "text", s: "link", href: "https://danitex.org/learn" });
    expect(para).toContainEqual({ t: "text", s: "https://example.com/page", href: "https://example.com/page" });
  });

  test("ordered, nested and task lists, maths in an item", () => {
    const [ordered, tasks] = find(bs, "list");
    expect(ordered.ordered).toBe(true);
    expect((ordered.items[0].blocks[0] as Extract<MdBlock, { t: "para" }>).parts).toContainEqual({ t: "math", tex: "\\frac{1}{2}" });
    const inner = ordered.items[1].blocks.find((b) => b.t === "list") as Extract<MdBlock, { t: "list" }>;
    expect(inner.ordered).toBe(false);
    expect(inner.items[0].blocks.some((b) => b.t === "list")).toBe(true);
    expect(tasks.items.map((i) => i.checked)).toEqual([false, true]);
    expect(text((tasks.items[1].blocks[0] as Extract<MdBlock, { t: "para" }>).parts)).toBe("done");
  });

  test("a table with alignments and maths in its cells", () => {
    const [table] = find(bs, "table");
    expect(table.align).toEqual(["left", "center", "right"]);
    expect(table.rows[0][1]).toEqual([{ t: "math", tex: "v = \\frac{d}{t}" }]);
  });

  test("a quote with maths, a rule, code that is never maths, display maths", () => {
    const [quote] = find(bs, "quote");
    expect((quote.blocks[0] as Extract<MdBlock, { t: "para" }>).parts).toContainEqual({ t: "math", tex: "E = mc^2" });
    expect(find(bs, "rule")).toHaveLength(1);
    expect(find(bs, "code")[0]).toEqual({ t: "code", s: "print('$5 is not maths')", lang: "python" });
    expect(find(bs, "math").map((m) => m.tex)).toEqual(["a^2 + b^2 = c^2"]);
  });

  test("prices stay prices, \\$ is a dollar, and raw HTML is words", () => {
    const last = find(bs, "para").find((p) => text(p.parts).startsWith("It costs"))!;
    expect(last.parts.some((p) => p.t === "math")).toBe(false);
    expect(text(last.parts)).toBe("It costs $5 and $10, and $ is a dollar. <b>raw html</b>");
  });

  test("a picture keeps its address for the component to decide", () => {
    const pic = find(bs, "para").flatMap((p) => p.parts).find((p) => p.t === "image");
    expect(pic).toEqual({ t: "image", src: "https://tracker.example/pixel.png", alt: "A diagram" });
  });

  test("maths mid-paragraph and in \\( \\) and \\[ \\]", () => {
    const [p] = find(blocks("So $$x = 2$$ and \\(y\\) then \\[z\\]."), "para");
    expect(p.parts.filter((x) => x.t !== "text")).toEqual([{ t: "display", tex: "x = 2" }, { t: "math", tex: "y" }, { t: "display", tex: "z" }]);
  });

  test("text that needs Markdown is not taken for plain", () => {
    for (const s of ["a\n| b |", "~~x~~", "> q", "a\n> q", "a\n---", "a\n+ b", "x &amp; y"]) expect(isPlain(s)).toBe(false);
    expect(isPlain("Lagos")).toBe(true);
  });
});

describe("tables on a phone", () => {
  test("side by side when every column has room for its longest word, otherwise scrolled", () => {
    const [reserved] = find(blocks(RESERVED), "table");
    const needs = columnNeeds(reserved.head, reserved.rows, 15);
    // "Suspicious" is never broken: its column holds ten letters.
    expect(needs[0]).toBeGreaterThanOrEqual(10 * 15 * 0.6);
    expect(tableFits(needs, 300)).toBe(true);
    expect(tableFits(needs, 150)).toBe(false);
    const [teeth] = find(blocks(TEETH), "table");
    expect(tableFits(columnNeeds(teeth.head, teeth.rows, 15), 300)).toBe(true);
  });

  test("a short column gives its width to a long one", () => {
    const [table] = find(blocks(RESERVED), "table");
    const [option, why] = columnShares(table.head, table.rows);
    expect(why).toBeGreaterThan(option * 2);
  });

  test("drawn as a table in a wide bubble and still a table in a narrow one, scrolled sideways, never as pipes", async () => {
    await render(<MathText text={RESERVED} />);
    expect(screen.queryByText(/\|---\|/)).toBeNull();
    const grid = screen.getByTestId("md-table");
    expect(screen.getByText("Booked")).toBeTruthy();
    await fireEvent(grid, "layout", { nativeEvent: { layout: { width: 150, height: 300 } } });
    expect(await screen.findByTestId("md-table-wide")).toBeTruthy();
    expect(screen.getByTestId("md-table-scroll")).toBeTruthy();
    // Each column's name once, at the top, as a table: no card per row.
    expect(screen.getAllByText("Why it's wrong").length).toBe(1);
    expect(screen.getByText("Booked")).toBeTruthy();
  });

  test("a table of values scrolls sideways with its row names kept in place", async () => {
    const values = "| x | −2.0 | −1.5 | −1.0 | −0.5 | 0 | 0.5 | 1.0 | 1.5 | 2.0 |\n| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |\n| y | 4.00 | 2.25 | 1.00 | 0.25 | 0 | 0.25 | 1.00 | 2.25 | 4.00 |";
    const [table] = find(blocks(values), "table");
    const widths = columnWidths(table.head, table.rows, 15);
    // Every value on one line, at least as wide as its longest word needs.
    const needs = columnNeeds(table.head, table.rows, 15);
    widths.forEach((w, j) => expect(w).toBeGreaterThanOrEqual(needs[j]!));
    expect(tableFits(needs, 330)).toBe(false);
    expect(pinsFirstColumn(widths, 330)).toBe(true);
    expect(pinsFirstColumn([200, 60], 330)).toBe(false);
    expect(pinsFirstColumn([60], 330)).toBe(false);

    await render(<MathText text={values} />);
    await fireEvent(screen.getByTestId("md-table"), "layout", { nativeEvent: { layout: { width: 330, height: 300 } } });
    const pinned = await screen.findByTestId("md-table-pinned");
    expect(within(pinned).getByText("x")).toBeTruthy();
    expect(within(pinned).getByText("y")).toBeTruthy();
    const scroll = screen.getByTestId("md-table-scroll");
    expect(within(scroll).getByText("−2.0")).toBeTruthy();
    expect(within(scroll).queryByText("x")).toBeNull();
    // The two halves of a row take the taller one's height, so rows stay level.
    await fireEvent(screen.getByTestId("md-pinned-row-1"), "layout", { nativeEvent: { layout: { width: 40, height: 30 } } });
    await fireEvent(screen.getByTestId("md-row-1"), "layout", { nativeEvent: { layout: { width: 500, height: 52 } } });
    expect(screen.getByTestId("md-pinned-row-1")).toHaveStyle({ minHeight: 52 });
    expect(screen.getByTestId("md-row-1")).toHaveStyle({ minHeight: 52 });
  });

  test("the kitchen sink draws without raw markers, HTML or a stranger's picture", async () => {
    await render(<MathText text={KITCHEN_SINK} />);
    expect(screen.getByText("Heading six")).toBeTruthy();
    // A paragraph with maths is drawn a word at a time.
    expect(screen.getByText("struck")).toHaveStyle({ textDecorationLine: "line-through" });
    expect(screen.getByText("<b>raw html</b>", { exact: false })).toBeTruthy();
    expect(screen.getByText("Picture: A diagram")).toBeTruthy();
    expect(screen.getByLabelText("Done")).toBeTruthy();
    expect(screen.queryByText(/^\s*(```|\$\$|---|\|)/)).toBeNull();
  });

  test("a long answer is parsed and drawn quickly", async () => {
    const long = Array.from({ length: 12 }, () => RESERVED).join("\n\n");
    const t0 = Date.now();
    parseMarkdown(long);
    expect(Date.now() - t0).toBeLessThan(250);
  });
});
