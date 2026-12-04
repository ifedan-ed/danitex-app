// Selecting reading text (components/ReadingText.tsx): the owner, 2026-12-04,
// "can't copy well" in the apps. On the iPhone React Native's selectable
// Text offers only Copy of a whole block, so a selectable block is a
// UITextView there (@bsky.app/react-native-uitextview, as Soloclef's app).
//
// These tests run the library's own JavaScript (jest.setup.js stands it in
// with plain Text for every other test) and look at the native views it
// asks for, which is what the phone would mount:
// - a selectable paragraph, heading, list item and code block are
//   RNUITextView, their words and runs RNUITextViewChild, a link's run
//   keeping its tap;
// - a paragraph with a formula, a table and text not asked to be selectable
//   stay as they were drawn (no text view);
// - under an exam (NoTextSelection) nothing is a text view and every Text
//   says selectable={false}, code included, whatever its caller asked;
// - a practised question's stem is selectable, a mock's or a CBT's is not,
//   and its options never are;
// - Android keeps React Native's Text, selectable;
// - while VoiceOver is on, every paragraph is React Native's Text again
//   (readingRole here; drawn, in screen-reader.test.tsx);
// - every string in a text view, a soft line break included, has a font
//   size, a line height and a colour (the native side reads a missing size
//   as 0, a missing colour as black);
// - on the web build an exam's screen is a box saying user-select: none;
// - Copy under a tutor answer copies its words (plainText) and the worked
//   parts drawn under it.
import { fireEvent, render, screen } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { Platform, StyleSheet, Text } from "react-native";
import type { TestInstance } from "test-renderer";

import { configure } from "@/api/client";
import type { TutorPart } from "@/api/learn";
import type { Question } from "@/api/prep";
import { MathText } from "@/components/MathText";
import { blockStyle, NoTextSelection, ReadingText, readingRole } from "@/components/ReadingText";
import { CopyAnswer } from "@/features/learn/CopyAnswer";
import { QuestionView } from "@/features/prep/QuestionView";
import { plainText } from "@/features/shared/plainMath";
import { openLink } from "@/lib/links";

jest.setTimeout(30000);
jest.unmock("@bsky.app/react-native-uitextview");
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
jest.mock("@/lib/links", () => ({ openLink: jest.fn() }));

beforeEach(() => configure({ origin: "https://app.danitex.org", tokens: { access: "", refresh: "" }, save: () => {}, signedOut: () => {} }));
afterEach(() => jest.restoreAllMocks());

/** Every host element of a type in the rendered tree. */
const hosts = (type: string) => screen.container.queryAll((n) => n.type === type);
/** A text view's words: its runs' words in order. */
const words = (view: TestInstance) => view.queryAll((n) => n.type === "RNUITextViewChild").map((n) => n.props.text as string).join("");

const LESSON = "## Refraction\n\nLight **bends** at a boundary; see [the lab](https://app.danitex.org/learn/labs).\n\n- slower in glass\n\n```\nn = c / v\n```";

test("iPhone: each selectable block is a text view, its words and runs part of it, a link keeping its tap", async () => {
  expect(Platform.OS).toBe("ios");
  await render(<MathText text={LESSON} selectable />);
  const blocks = hosts("RNUITextView");
  expect(blocks.map(words)).toEqual(["Refraction", "Light bends at a boundary; see the lab.", "slower in glass", "n = c / v"]);
  for (const b of blocks) {
    expect(b.props.selectable).toBe(true);
    // No React Native Text inside a block: it would be a box in the line.
    expect(b.queryAll((n) => n.type === "Text")).toEqual([]);
  }
  const link = hosts("RNUITextViewChild").find((r) => r.props.text === "the lab")!;
  expect(link.props.style).toMatchObject({ textDecorationLine: "underline" });
  link.props.onPress({ nativeEvent: { target: 1 } });
  expect(openLink).toHaveBeenCalledWith("https://app.danitex.org/learn/labs");
});

test("plain words (no Markdown) are one selectable text view too", async () => {
  await render(<MathText text="Just a sentence." selectable />);
  expect(hosts("RNUITextView").map(words)).toEqual(["Just a sentence."]);
});

test("formulas, tables and text not asked for stay as they were drawn", async () => {
  await render(<MathText text={"Speed is $v = d/t$ here.\n\n| a | b |\n|---|---|\n| 1 | 2 |"} selectable />);
  // The formula's paragraph is its row of words and drawings; the table's cells plain Text.
  expect(hosts("RNUITextView")).toEqual([]);
  expect(screen.getByText("Speed")).toBeTruthy();
  await render(<MathText text={LESSON} />);
  // Unasked, only the code block (always selectable, as before) is a text view.
  expect(hosts("RNUITextView").map(words)).toEqual(["n = c / v"]);
});

test("under an exam nothing is selectable, code included, whatever is asked", async () => {
  await render(<NoTextSelection><MathText text={LESSON} selectable /><MathText text="Plain." selectable /></NoTextSelection>);
  expect(hosts("RNUITextView")).toEqual([]);
  for (const t of ["Plain.", "n = c / v"]) {
    let node = screen.getByText(t);
    while (node.parent && node.parent.type === node.type) node = node.parent;
    expect(node.props.selectable).toBe(false);
  }
  // A lock can't be lifted from inside it.
  await render(<NoTextSelection><NoTextSelection on={false}><MathText text="Still locked." selectable /></NoTextSelection></NoTextSelection>);
  expect(hosts("RNUITextView")).toEqual([]);
});

const question = { id: 1, type: "mcq", stem: "Which bends light?", options: ["A lens", "A wire"], stem_image_key: null, stem_image_size: null } as unknown as Question;

test("a question: the stem selectable in practice, never in a mock or a CBT; options never", async () => {
  await render(<QuestionView question={question} label="Question 1" given={null} locked={false} />);
  expect(hosts("RNUITextView").map(words)).toEqual(["Which bends light?"]);
  for (const mode of [{ mock: true }, { mock: true, changeable: true }]) {
    await render(<QuestionView question={question} label="Question 1" given={null} locked={false} {...mode} />);
    expect(hosts("RNUITextView")).toEqual([]);
  }
});

test("Android: React Native's Text, selectable (its TextView has handles already)", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await render(<MathText text={LESSON} selectable />);
  expect(hosts("RNUITextView")).toEqual([]);
  let node = screen.getByText(/Light/);
  while (node.parent && node.parent.type === node.type) node = node.parent;
  expect(node.props.selectable).toBe(true);
});

test("where a ReadingText draws", () => {
  expect(readingRole("ios", false, true)).toBe("block");
  expect(readingRole("ios", true, undefined)).toBe("run");
  expect(readingRole("ios", false, undefined)).toBe("plain");
  expect(readingRole("android", false, true)).toBe("plain");
  expect(readingRole("web", true, true)).toBe("plain");
  // A screen reader on: React Native's Text, block or run.
  expect(readingRole("ios", false, true, true)).toBe("plain");
  expect(readingRole("ios", true, undefined, true)).toBe("plain");
});

/** Every string the text views draw, with the style it is drawn in. */
const strings = () => hosts("RNUITextViewChild").map((n) => ({ text: n.props.text as string, style: StyleSheet.flatten(n.props.style) }));

test("every string in a text view has a font size, a line height and a colour", async () => {
  // A soft line break ("\n" as a bare string), a link, bold, code; a code
  // block (given no line height); and a block given no style at all.
  await render(<>
    <MathText text={"One line\nnext **bold** `code` [a link](https://app.danitex.org/x)\n\n```\nn = c / v\n```"} selectable />
    <ReadingText selectable>No style</ReadingText>
    <ReadingText selectable style={{ color: "red" }}>Colour only <ReadingText style={{ fontWeight: "700" }}>bold</ReadingText></ReadingText>
  </>);
  const all = strings();
  expect(all.map((x) => x.text)).toEqual(expect.arrayContaining(["\n", "No style", "n = c / v", "bold"]));
  for (const { text, style } of all) {
    expect([text, style.fontSize! > 0, style.lineHeight! > 0, typeof style.color]).toEqual([text, true, true, "string"]);
  }
  expect(blockStyle({ color: "red" }, "black")).toEqual({ color: "red", fontSize: 14, lineHeight: 20 });
  expect(blockStyle([{ fontSize: 16, lineHeight: 23 }, undefined], "#111")).toEqual({ fontSize: 16, lineHeight: 23, color: "#111" });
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
