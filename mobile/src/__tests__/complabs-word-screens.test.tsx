// The word processor on the phone: typing kept in the document with each
// character's format (edit.ts), and the mastery check's notice and formal
// letter laid out wholly through the screen, as a learner would, and
// marked by the website's own conditions.
import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";

import { labOf } from "@/features/labs/computer/catalogue";
import { caret, docOf, format, para, textOf, type Doc, type Para, type Table } from "@/features/labs/computer/word/doc";
import { joinBack, retype, selectionOf, setTableCell, typedInPara } from "@/features/labs/computer/word/edit";
import { guided, mastery } from "@/features/labs/computer/word/tasks";
import { pieces, WordApp } from "@/features/labs/computer/word/WordApp";
import { WordLab } from "@/features/labs/computer/word/WordLab";
import { checkTask } from "@/features/labs/computer/task";

const mockRecord = jest.fn();
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: mockRecord }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
beforeEach(() => mockRecord.mockClear());

const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);
const box = () => screen.getByTestId("word-input");
const select = (start: number, end: number) => fireEvent(box(), "selectionChange", { nativeEvent: { selection: { start, end } } });
const p = (d: Doc, i: number) => d.blocks[i] as Para;

describe("typing into the document", () => {
  const bold = (d: Doc, a: number, z: number) => format(d, { from: { block: 0, offset: a }, to: { block: 0, offset: z } }, { bold: true });

  it("keeps each character's format, and what is typed takes the format before it", () => {
    const d = bold(docOf("Our scool will close"), 0, 3);
    const fixed = retype(d, 0, "Our school will close");
    expect(p(fixed, 0).runs.map((r) => [r.text, r.bold])).toEqual([["Our", true], [" school will close", false]]);
    // Typed at the end of the bold word, it is bold; at the very start, it takes the format after it.
    expect(p(retype(d, 0, "Ours scool will close"), 0).runs[0]).toMatchObject({ text: "Ours", bold: true });
    expect(p(retype(d, 0, "XOur scool will close"), 0).runs[0]).toMatchObject({ text: "XOur", bold: true });
    expect(retype(d, 0, "Our scool will close")).toBe(d);
    expect(fixed.dirty).toBe(true);
  });

  it("Enter splits the paragraph where it was typed, and the new one keeps the layout", () => {
    const d = docOf(para("Abia State.", { align: "right" }), "The Principal,");
    const r = typedInPara(d, 0, "Abia State.\n");
    expect(r.doc.blocks).toHaveLength(3);
    expect(r.sel).toEqual(caret(1, 0));
    expect(p(r.doc, 1)).toMatchObject({ runs: [], align: "right" });
    const mid = typedInPara(d, 0, "Abia \nState.");
    expect([textOf(p(mid.doc, 0)), textOf(p(mid.doc, 1))]).toEqual(["Abia ", "State."]);
  });

  it("Backspace at the start joins the paragraph above; a table's cell takes what is typed", () => {
    const d = docOf(para("One", { align: "centre" }), "two");
    const r = joinBack(d, 1)!;
    expect(textOf(p(r.doc, 0))).toBe("Onetwo");
    expect(p(r.doc, 0).align).toBe("centre");
    expect(r.sel).toEqual(caret(0, 3));
    expect(joinBack(d, 0)).toBeNull();
    const t = docOf("Heading", { kind: "table", cells: [["", ""], ["", ""]] });
    expect((setTableCell(t, 1, 1, 0, "Monday").blocks[1] as Table).cells).toEqual([["", ""], ["Monday", ""]]);
    expect(joinBack(docOf("a", { kind: "table", cells: [[""]] }, "b"), 2)).toBeNull();
  });

  it("several paragraphs chosen are all of each, from the first to the last, whichever was tapped first", () => {
    const d = docOf("one", "two", "three");
    expect(selectionOf(d, 0, { start: 1, end: 2 }, null)).toEqual({ from: { block: 0, offset: 1 }, to: { block: 0, offset: 2 } });
    expect(selectionOf(d, 2, { start: 0, end: 0 }, 0)).toEqual({ from: { block: 0, offset: 0 }, to: { block: 2, offset: 5 } });
  });

  it("cuts a paragraph's runs where the marked stretch begins and ends", () => {
    const d = bold(docOf("NOTICE today"), 0, 6);
    expect(pieces(p(d, 0), 4, 9).map((x) => [x.text, x.f.bold, x.on])).toEqual([["NOTI", true, false], ["CE", true, true], [" to", false, true], ["day", false, false]]);
  });
});

// The program with its state kept, as a task keeps it; `doc` is always what it now holds.
let doc: Doc;
function Held({ start }: { start: Doc }) {
  const [d, set] = useState(start);
  return <WordApp doc={d} onChange={(next) => { doc = next; set(next); }} />;
}
const hold = (start: Doc) => { doc = start; return render(<Held start={start} />); };

it("a format with nothing selected takes the word the cursor is in, and the same button takes it off", async () => {
  await hold(guided[1]!.start());
  await press("para-1");
  const text = textOf(p(doc, 1));
  const at = text.indexOf("Saturday") + 3;
  await select(at, at);
  await press("word-underline");
  expect(p(doc, 1).runs.find((r) => r.underline)?.text).toBe("Saturday");
  expect(screen.getByTestId("word-underline").props.accessibilityState.selected).toBe(true);
  await press("word-underline");
  expect(p(doc, 1).runs.some((r) => r.underline)).toBe(false);
  // In an empty stretch there is no word: the program says what to do.
  await press("word-table");
  await press("dialog-confirm");
  expect(doc.blocks[2]?.kind).toBe("table");
  await type("cell-2-1-1", "Day");
  expect((doc.blocks[2] as Table).cells[0]).toEqual(["Day", "", ""]);
});

it("the first move: a word corrected and a second paragraph typed after Enter", async () => {
  const task = guided[0]!;
  await hold(task.start());
  await press("para-0");
  await type("word-input", "Our school will close on Friday.");
  await type("word-input", "Our school will close on Friday.\n");
  expect(doc.blocks).toHaveLength(2);
  await type("word-input", "Lessons resume on Monday.");
  expect(checkTask(task, doc).done).toBe(true);
  // Backspace before the first character joins it back.
  await select(0, 0);
  await fireEvent(box(), "keyPress", { nativeEvent: { key: "Backspace" } });
  expect(doc.blocks).toHaveLength(1);
  expect(textOf(p(doc, 0))).toBe("Our school will close on Friday.Lessons resume on Monday.");
});

it("Print preview shows the paper with its header and page number, and Save as refuses a name no file can have", async () => {
  await hold(guided[7]!.start());
  await press("word-header");
  await type("header-text", "Unity College, Ibadan");
  await press("page-numbers-bottom");
  await press("dialog-confirm");
  await press("word-preview");
  expect(screen.getByTestId("paper-header").props.children).toBe("Unity College, Ibadan");
  expect(screen.getByTestId("paper-number")).toBeTruthy();
  expect(screen.getByLabelText("The page as it will print: A4 portrait, normal: 2.54 cm all round")).toBeTruthy();
  await type("print-copies", "2");
  await press("dialog-confirm");
  expect(doc.printed).toEqual({ copies: 2 });
  await press("word-save");
  await type("save-name", "Sports/notice");
  await press("dialog-confirm");
  expect(doc.saved).toBeNull();
  await type("save-name", "Sports notice");
  await press("dialog-confirm");
  expect(screen.getByTestId("word-title").props.children).toBe("Sports notice.docx");
  expect(checkTask(guided[7]!, doc).done).toBe(true);
});

it("the mastery check: the notice and the formal letter, laid out on the screen, are mastery", async () => {
  await render(<WordLab lab={labOf("word")!} />);
  await press("tab-check");
  await press("check-start");

  // The notice. The heading selected whole, then its font, size, bold and centre.
  await press("para-0");
  await select(0, "INTER-HOUSE SPORTS".length);
  await press("word-font");
  await press("font-times");
  await press("word-size");
  await press("size-20");
  await press("word-bold");
  await press("word-align-centre");
  // The three items, chosen from the first to the last, bulleted.
  await press("para-2");
  await press("word-more");
  await press("para-4");
  await press("word-bullets");
  // The table goes in at the empty line under them.
  await press("para-5");
  await press("word-table");
  await type("table-cols", "2");
  await type("table-rows", "3");
  await press("dialog-confirm");
  for (const [r, row] of [["Event", "Time"], ["March past", "9.00 a.m."], ["Relay races", "11.00 a.m."]].entries()) {
    for (const [c, text] of row.entries()) await type(`cell-5-${r + 1}-${c + 1}`, text);
  }
  await press("word-page");
  await press("page-margins-wide");
  await press("dialog-confirm");
  await press("word-header");
  await type("header-text", "Unity College");
  await press("page-numbers-bottom");
  await press("dialog-confirm");
  await press("word-preview");
  await press("dialog-confirm");
  await press("task-finished");
  await press("check-next");

  // The letter. The writer's address to the right, and the date on a new line under it.
  await press("para-0");
  await press("word-more");
  await press("para-2");
  await press("word-align-right");
  await press("para-2");
  await type("word-input", "Abia State.\n");
  await type("word-input", "12th March, 2026");
  // The heading (now the ninth block): bold, underlined, centred.
  await press("para-8");
  await select(0, "APPLICATION FOR THE POST OF LIBRARY PREFECT".length);
  await press("word-bold");
  await press("word-underline");
  await press("word-align-centre");
  // The body's two paragraphs: justified, at 1.5 lines.
  await press("para-9");
  await press("word-more");
  await press("para-10");
  await press("word-align-justify");
  await press("word-spacing");
  await press("spacing-1.5");
  // The misspelt word.
  await press("para-9");
  await type("word-input", String(box().props.value).replace("recieve", "receive"));
  await press("word-save");
  await type("save-name", "Application letter");
  await press("dialog-confirm");
  expect(screen.getByTestId("word-saved").props.children).toBe("Saved: Documents\\Application letter.docx");
  await press("task-finished");
  await press("check-next");

  expect(mockRecord).toHaveBeenCalledWith("word", { kind: "check", passed: true });
  expect(screen.getByText("Mastered: Word processing")).toBeTruthy();
  expect(mastery).toHaveLength(2);
});
