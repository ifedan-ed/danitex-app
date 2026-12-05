// Selecting reading text (components/ReadingText.tsx): the owner, 2026-12-04,
// "can't copy well" in the apps. On the phones a selectable block is
// danitex's own native text view (modules/rich-text); jest.setup.js stands
// it in with a Text holding its words, its props (paragraph, selectable,
// onLinkPress) kept, which is what the phone would be given.
// - a selectable paragraph, heading, list item and code block are each one
//   text view, their bold, code and links runs of it; a link keeps its tap;
// - a paragraph with formulas is one text view too: each formula a picture
//   run with its copy text, drawn from MathJax's own outlines;
// - display maths, tables and text not asked to be selectable stay as they
//   were drawn;
// - under an exam (NoTextSelection) nothing is selectable, code included;
// - every run has a font size; a code block takes its words' width;
// - a practised question's stem is selectable, a mock's or a CBT's is not;
// - Android is drawn the same way; the web build keeps React Native's Text;
// - on the web build an exam's screen is a box saying user-select: none;
// - Copy under a tutor answer copies its words (plainText) and the worked
//   parts drawn under it.
import { fireEvent, render, screen } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { Platform, StyleSheet, Text, View } from "react-native";
import type { TestInstance } from "test-renderer";

import { configure } from "@/api/client";
import type { TutorPart } from "@/api/learn";
import type { Question } from "@/api/prep";
import { MathText } from "@/components/MathText";
import { blockStyle, NoTextSelection, ReadingText, readingRole, runsOf } from "@/components/ReadingText";
import { CopyAnswer } from "@/features/learn/CopyAnswer";
import { QuestionView } from "@/features/prep/QuestionView";
import { plainText } from "@/features/shared/plainMath";
import { openLink } from "@/lib/links";

import type { NativeParagraph } from "../../modules/rich-text";

jest.setTimeout(30000);
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
jest.mock("@/lib/links", () => ({ openLink: jest.fn() }));

beforeEach(() => configure({ origin: "https://app.danitex.org", tokens: { access: "", refresh: "" }, save: () => {}, signedOut: () => {} }));
afterEach(() => jest.restoreAllMocks());

/** Every native text view in the rendered tree (the stand-in's host Text,
 * which carries the paragraph). */
const views = () => screen.container.queryAll((n) => typeof n.type === "string" && n.props.paragraph !== undefined);
const para = (v: TestInstance) => v.props.paragraph as NativeParagraph;
/** A view's text as Copy gives it: words, and each formula's copy text. */
const words = (v: TestInstance) => para(v).runs.map((r) => r.text).join("");

const LESSON = "## Refraction\n\nLight **bends** at a boundary; see [the lab](https://app.danitex.org/learn/labs).\n\n- slower in glass\n\n```\nn = c / v\n```";

test.each(["ios", "android"] as const)("%s: each selectable block is one text view, its runs inside it, a link keeping its tap", async (os) => {
  jest.replaceProperty(Platform, "OS", os);
  await render(<MathText text={LESSON} selectable />);
  expect(views().map(words)).toEqual(["Refraction", "Light bends at a boundary; see the lab.", "slower in glass", "n = c / v"]);
  for (const v of views()) {
    expect(v.props.selectable).toBe(true);
    for (const r of para(v).runs) expect(r.size).toBeGreaterThan(0);
  }
  // The heading's text view carries the heading trait itself; no other does.
  expect(views().map((v) => v.props.header)).toEqual([true, false, false, false]);
  const light = para(views()[1]);
  expect(light.runs.find((r) => r.text === "bends")).toMatchObject({ weight: 700 });
  const link = light.runs.find((r) => r.text === "the lab")!;
  expect(link).toMatchObject({ underline: true });
  expect(link.link).not.toBe("");
  views()[1].props.onLinkPress({ nativeEvent: { id: link.link } });
  expect(openLink).toHaveBeenCalledWith("https://app.danitex.org/learn/labs");
});

test("a paragraph with formulas is one selectable text view: words and formula pictures, copied as text", async () => {
  await render(<MathText text={"Speed is $v = \\frac{d}{t}$ and area is $x^2$, see [notes](https://app.danitex.org/x)."} style={{ fontSize: 16, lineHeight: 23 }} selectable />);
  const [v] = views();
  expect(v.props.selectable).toBe(true);
  expect(words(v)).toBe("Speed is v = d/t and area is x², see notes.");
  const pics = para(v).runs.filter((r) => r.kind === 1);
  expect(pics.map((p) => p.pictureId)).toEqual(["Iv = \\frac{d}{t}", "Ix^2"]);
  for (const p of pics) {
    // MathJax's outlines, sized by the words: a fraction hangs below the line.
    expect(p.ops).toMatch(/^K \. M /);
    expect(p.width).toBeGreaterThan(0);
    expect(p.height).toBeGreaterThan(0);
  }
  expect(pics[0].descent).toBeGreaterThan(pics[1].descent);
  // The link is in the same text, opened from it.
  const link = para(v).runs.find((r) => r.text === "notes")!;
  v.props.onLinkPress({ nativeEvent: { id: link.link } });
  expect(openLink).toHaveBeenCalledWith("https://app.danitex.org/x");
});

test("display maths, tables and text not asked to be selectable stay as they were drawn", async () => {
  await render(<MathText text={"Before $x$\n\n$$\\frac{a}{b}$$\n\n| a | b |\n|---|---|\n| $1$ | 2 |"} selectable />);
  expect(views().map(words)).toEqual(["Before x"]);
  expect(screen.getByTestId("display-maths")).toBeTruthy();
  // The table's cell keeps its drawn formula.
  expect(screen.getAllByTestId("formula").length).toBeGreaterThan(0);
  await render(<MathText text={"Speed is $v$ here.\n\n" + LESSON} />);
  // Unasked, only the code block (always selectable, as before) is a text view.
  expect(views().map(words)).toEqual(["n = c / v"]);
  expect(screen.getByText("Speed")).toBeTruthy();
});

test("under an exam nothing is selectable, code and formulas included, whatever is asked", async () => {
  await render(<NoTextSelection><MathText text={LESSON} selectable /><MathText text="Plain." selectable /><MathText text="So $x^2$." selectable /></NoTextSelection>);
  // The formula's paragraph is still one text view, not selectable.
  expect(views().map((v) => [words(v), v.props.selectable])).toEqual([["So x².", false]]);
  for (const t of ["Plain.", "n = c / v"]) {
    let node = screen.getByText(t);
    while (node.parent && node.parent.type === node.type) node = node.parent;
    expect(node.props.selectable).toBe(false);
  }
  // A lock can't be lifted from inside it.
  await render(<NoTextSelection><NoTextSelection on={false}><MathText text="Still locked." selectable /></NoTextSelection></NoTextSelection>);
  expect(views()).toEqual([]);
});

test("a code block takes its words' width (it scrolls sideways); a paragraph its parent's", async () => {
  await render(<MathText text={LESSON} selectable />);
  const boxes = screen.container.queryAll((n) => n.props.importantForAccessibility === "no-hide-descendants" && n.type === "View");
  // One hidden copy of the words, for the code block alone.
  expect(boxes).toHaveLength(1);
  // The copy's box has no height and scrolls; the Text in it has no height of
  // its own, so it is measured at its lines' full width. A height on the Text
  // measured it near zero wide, and a bubble or code block drew empty.
  expect(StyleSheet.flatten(boxes[0].props.style)).toMatchObject({ height: 0, overflow: "scroll", opacity: 0 });
  const copy = boxes[0].queryAll((n) => n.type === "Text")[0];
  expect(StyleSheet.flatten(copy.props.style).height).toBeUndefined();
  expect(copy.props.children).toHaveLength(1);
});

test("a heading is a heading to screen readers: the text view's trait on a phone, Text's role elsewhere", async () => {
  await render(<MathText text={"## Speed $v$\n\nBody."} selectable />);
  expect(views().map((v) => [words(v), v.props.header])).toEqual([["Speed v", true], ["Body.", false]]);
  // Not selectable (a label): React Native's Text, with the header role.
  await render(<MathText text={"## Refraction\n\nBody."} />);
  let node = screen.getByText("Refraction");
  while (node.parent && node.parent.type === node.type) node = node.parent;
  expect(node.props.accessibilityRole).toBe("header");
});

test("a block's runs: nested styles add up, a press makes a link, anything else is refused", () => {
  const presses: (() => void)[] = [];
  const press = jest.fn();
  const runs = runsOf(["A ", <ReadingText key="b" style={{ fontWeight: "700" }}>bold <Text style={{ fontStyle: "italic" }} onPress={press}>link</Text></ReadingText>, 3], presses);
  expect(runs).toEqual([
    { text: "A " },
    { text: "bold ", fontWeight: "700" },
    { text: "link", fontWeight: "700", fontStyle: "italic", link: "0" },
    { text: "3" },
  ]);
  presses[0]();
  expect(press).toHaveBeenCalled();
  expect(() => runsOf(<View />, [])).toThrow(/only words/);
});

const question = { id: 1, type: "mcq", stem: "Which bends light?", options: ["A lens", "A wire"], stem_image_key: null, stem_image_size: null } as unknown as Question;

test("a question: the stem selectable in practice, never in a mock or a CBT; options never", async () => {
  await render(<QuestionView question={question} label="Question 1" given={null} locked={false} />);
  expect(views().map(words)).toEqual(["Which bends light?"]);
  for (const mode of [{ mock: true }, { mock: true, changeable: true }]) {
    await render(<QuestionView question={question} label="Question 1" given={null} locked={false} {...mode} />);
    expect(views()).toEqual([]);
  }
});

test("where a ReadingText draws", () => {
  expect(readingRole("ios", true)).toBe("block");
  expect(readingRole("android", true)).toBe("block");
  expect(readingRole("ios", undefined)).toBe("plain");
  expect(readingRole("ios", false)).toBe("plain");
  expect(readingRole("web", true)).toBe("plain");
});

test("every run has a font size and a colour, a soft line break and a block given no style included", async () => {
  await render(<>
    <MathText text={"One line\nnext **bold** `code` [a link](https://app.danitex.org/x) and $x^2$\n\n```\nn = c / v\n```"} selectable />
    <ReadingText selectable>No style</ReadingText>
    <ReadingText selectable style={{ color: "red" }}>Colour only <ReadingText style={{ fontWeight: "700" }}>bold</ReadingText></ReadingText>
  </>);
  const runs = views().flatMap((v) => para(v).runs);
  expect(runs.map((r) => r.text)).toEqual(expect.arrayContaining(["\n", "No style", "n = c / v", "bold", "x²"]));
  for (const r of runs) expect([r.text, r.size > 0, r.color > 0]).toEqual([r.text, true, true]);
  // A block's style: a size and a colour always; the box's keys apart.
  expect(blockStyle({ color: "red" }, "black")).toEqual({ text: { color: "red", fontSize: 14 }, box: undefined });
  expect(blockStyle([{ fontSize: 16, lineHeight: 23, marginTop: 4 }, undefined], "#111"))
    .toEqual({ text: { fontSize: 16, lineHeight: 23, color: "#111" }, box: { marginTop: 4 } });
});

test("web build: an exam's screen is a box with user-select none, answer boxes still typed in", async () => {
  jest.replaceProperty(Platform, "OS", "web");
  const added: { id: string; textContent: string }[] = [];
  const doc = { getElementById: (id: string) => added.find((e) => e.id === id) ?? null, createElement: () => ({ id: "", textContent: "" }),
    head: { appendChild: (e: { id: string; textContent: string }) => added.push(e) } };
  Object.defineProperty(globalThis, "document", { value: doc, configurable: true });
  try {
    await render(<NoTextSelection><Text>Question one</Text></NoTextSelection>);
    let box = screen.getByText("Question one").parent!;
    while (box.type !== "View") box = box.parent!;
    expect(StyleSheet.flatten(box.props.style)).toEqual({ display: "contents", userSelect: "none" });
    expect(box.props.dataSet).toEqual({ textLocked: "1" });
    expect(added.map((e) => e.textContent)).toEqual([expect.stringContaining("textarea")]);
    // Practice (on={false}): the same box, no lock.
    await render(<NoTextSelection on={false}><Text>Practice</Text></NoTextSelection>);
    box = screen.getByText("Practice").parent!;
    while (box.type !== "View") box = box.parent!;
    expect(StyleSheet.flatten(box.props.style)).toEqual({ display: "contents" });
  } finally {
    delete (globalThis as { document?: unknown }).document;
  }
});

test("on the phones the lock adds no box", async () => {
  await render(<NoTextSelection><Text>Question one</Text></NoTextSelection>);
  expect(screen.getByText("Question one").parent?.type).not.toBe("View");
});

test("plainText: an answer's words, without Markdown marks, maths in Unicode", () => {
  expect(plainText("## Steps\n\nSo $x^2 = 4$, **x = 2**.\n\n1. one\n2. two\n\n- a\n- b\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```\ncode\n```"))
    .toBe("Steps\n\nSo x² = 4, x = 2.\n\n1. one\n2. two\n\n• a\n• b\n\na · b\n1 · 2\n\ncode");
});

test("Copy under a tutor answer copies its words and shows a tick", async () => {
  await render(<CopyAnswer text={"The **slope** is $\\frac{1}{2}$."} />);
  await fireEvent.press(screen.getByTestId("tutor-copy"));
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith("The slope is 1/2.");
  expect(await screen.findByLabelText("Answer copied")).toBeTruthy();
});

test("Copy takes the worked maths and the practice question drawn under the answer", async () => {
  const parts = [
    { type: "maths", latex: "x = \\boxed{3}", steps: [{ text: "Take $1$ away", latex: "2x = 6" }] },
    { type: "practice_question", written: { stem: "Solve $x - 1 = 0$", options: ["$1$", "$-1$"], correct_answer: "A", explanation: "Add $1$." } },
  ] as TutorPart[];
  await render(<CopyAnswer text="So $x = 3$." parts={parts} />);
  await fireEvent.press(screen.getByTestId("tutor-copy"));
  expect(Clipboard.setStringAsync).toHaveBeenLastCalledWith("So x = 3.\n\nx = 3\n1. Take 1 away\n   2x = 6\n\n"
    + "Practice question written by the tutor · not a past paper\nSolve x - 1 = 0\nA. 1\nB. -1\nAnswer: A\nAdd 1.");
});
