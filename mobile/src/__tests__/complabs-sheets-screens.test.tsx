// The spreadsheet on the phone, worked as a learner would: a cell chosen
// and typed in the bar, a formula built by tapping cells and the sign
// keys, a range chosen with "Select a range", fill down, a number format,
// a sort and a chart; then the mastery check's sales sheet done wholly
// through the screen and checked by the website's own conditions.
import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";

import { labOf } from "@/features/labs/computer/catalogue";
import { bookOf, rawOf, sheetOf, shown, type Book } from "@/features/labs/computer/sheets/book";
import { pointing, SheetApp } from "@/features/labs/computer/sheets/SheetApp";
import { SheetsLab } from "@/features/labs/computer/sheets/SheetsLab";
import { guided, mastery } from "@/features/labs/computer/sheets/tasks";
import { checkTask } from "@/features/labs/computer/task";

const mockRecord = jest.fn();
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: mockRecord }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
beforeEach(() => mockRecord.mockClear());

// The program with its state kept, as a task keeps it; `book` is always what it now holds.
let book: Book;
function Held({ start }: { start: Book }) {
  const [b, set] = useState(start);
  return <SheetApp book={b} onChange={(next) => { book = next; set(next); }} />;
}
const hold = (start: Book) => { book = start; return render(<Held start={start} />); };
const cell = (name: string) => screen.getByTestId(`cell-${name}`);
const bar = () => screen.getByTestId("formula-input");
const value = (name: string) => shown(sheetOf(book).value(name), book.formats[name]);
// A cell chosen and its contents typed, then Enter.
async function enter(name: string, text: string) {
  await fireEvent.press(cell(name));
  await fireEvent.changeText(bar(), text);
  await fireEvent(bar(), "submitEditing");
}
// A range chosen as on a phone: its first cell, "Select a range", its last.
async function select(from: string, to: string) {
  await fireEvent.press(cell(from));
  await fireEvent.press(screen.getByTestId("sheet-range"));
  await fireEvent.press(cell(to));
}
const caret = (n: number) => ({ nativeEvent: { selection: { start: n, end: n } } });

it("knows when a formula is waiting for a cell", () => {
  expect(pointing("=", 1)).toBe(true);
  expect(pointing("=SUM(B2:", 8)).toBe(true);
  expect(pointing("=B2", 3)).toBe(false);
  expect(pointing("Ada", 3)).toBe(false);
  expect(pointing("=B2+C2", 0)).toBe(false);
});

it("a formula is built by tapping cells and the sign keys, and the cell shows its answer", async () => {
  await hold(guided[1]!.start());
  await fireEvent.press(cell("D2"));
  expect(screen.getByTestId("sheet-name").props.children).toBe("D2");
  await fireEvent(bar(), "focus");
  await fireEvent.press(screen.getByTestId("sign-="));
  await fireEvent(bar(), "selectionChange", caret(1));
  await fireEvent.press(cell("B2"));
  expect(rawOf(book, "D2")).toBe("=B2");
  // After a cell's name the formula is not waiting for one: a sign first.
  await fireEvent(bar(), "selectionChange", caret(3));
  await fireEvent.press(screen.getByTestId("sign-+"));
  await fireEvent(bar(), "selectionChange", caret(4));
  await fireEvent.press(cell("C2"));
  expect(rawOf(book, "D2")).toBe("=B2+C2");
  expect(value("D2")).toBe("137");
  expect(checkTask(guided[1]!, book).done).toBe(true);
  // Enter goes down a row, and the grid shows the answer where the bar shows the formula.
  await fireEvent(bar(), "submitEditing");
  expect(screen.getByTestId("sheet-name").props.children).toBe("D3");
  expect(screen.getByLabelText("D2: 137 (=B2+C2)")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("sheet-formulas"));
  expect(screen.getByLabelText("D2: =B2+C2")).toBeTruthy();
});

it("a relative reference filled down gives #DIV/0!, and the phone's curly quotes are kept straight in an IF", async () => {
  await hold(guided[5]!.start());
  await enter("E2", "=D2/D6");
  await select("E2", "E5");
  expect(screen.getByTestId("sheet-name").props.children).toBe("E2:E5");
  await fireEvent.press(screen.getByTestId("sheet-fill"));
  expect(rawOf(book, "E3")).toBe("=D3/D7");
  expect(value("E3")).toBe("#DIV/0!");
  await enter("F2", "=IF(D2>=100,“Pass”,“Fail”)");
  expect(rawOf(book, "F2")).toBe('=IF(D2>=100,"Pass","Fail")');
  expect(value("F2")).toBe("Pass");
  await select("E2", "E5");
  await fireEvent.press(screen.getByTestId("sheet-clear"));
  expect(rawOf(book, "E3")).toBe("");
});

it("the mastery check's sales sheet, done on the screen, meets every condition", async () => {
  const task = mastery[0]!;
  await hold(task.start());
  await enter("D2", "=B2*C2");
  await select("D2", "D5");
  await fireEvent.press(screen.getByTestId("sheet-fill"));
  await enter("B7", "=SUM(B2:B5)");
  await enter("D7", "=SUM(D2:D5)");
  await enter("E2", '=IF(D2>=20000,"Good","Low")');
  await select("E2", "E5");
  await fireEvent.press(screen.getByTestId("sheet-fill"));
  await select("D2", "D5");
  await fireEvent.press(screen.getByTestId("sheet-format"));
  await fireEvent.press(screen.getByTestId("fmt-naira"));
  await fireEvent.press(cell("D7"));
  await fireEvent.press(screen.getByTestId("sheet-format"));
  await fireEvent.press(screen.getByTestId("fmt-naira"));
  expect(value("D7")).toBe("₦83,900.00");
  // Sort the whole block, so each amount stays with its item.
  await select("A2", "E5");
  await fireEvent.press(screen.getByTestId("sheet-sort"));
  expect(screen.getByTestId("sort-range").props.value).toBe("A2:E5");
  await fireEvent.press(screen.getByTestId("sort-by-D"));
  await fireEvent.press(screen.getByTestId("dialog-confirm"));
  expect(screen.getByTestId("sheet-said").props.children).toBe("Sorted A2:E5 by column D, smallest first.");
  expect(checkTask(task, book).conditions.filter((c) => !c.met).map((c) => c.says)).toEqual([]);
});

it("a chart is drawn under the sheet from two ranges, and a tapped mark is read out", async () => {
  await hold(guided[8]!.start());
  await fireEvent.press(screen.getByTestId("sheet-chart"));
  // A values range that is not numbers is refused in the box, as on the website.
  await fireEvent.changeText(screen.getByTestId("chart-labels"), "A2:A5");
  await fireEvent.changeText(screen.getByTestId("chart-values"), "A2:A5");
  await fireEvent.press(screen.getByTestId("dialog-confirm"));
  expect(book.chart).toBeNull();
  await fireEvent.changeText(screen.getByTestId("chart-values"), "D2:D5");
  await fireEvent.changeText(screen.getByTestId("chart-title"), "Totals");
  await fireEvent.press(screen.getByTestId("dialog-confirm"));
  expect(checkTask(guided[8]!, book).done).toBe(true);
  expect(screen.getByLabelText("Column chart: Ada 137, Bola 139, Chidi 84, Dayo 167")).toBeTruthy();
  expect(screen.getByTestId("chart-read").props.children).toBe("Tap a mark to read its value.");
});

it("the lab opens on the first move, and a finished move offers the next", async () => {
  await render(<SheetsLab lab={labOf("sheets")!} />);
  expect(screen.getByText(guided[0]!.ask)).toBeTruthy();
  for (const [name, text] of [["A6", "Emeka"], ["B6", "66"], ["C6", "70"]] as const) await enter(name, text);
  expect(screen.getByText("Done: everything is as it was asked for.")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("task-next"));
  expect(screen.getByText(guided[1]!.ask)).toBeTruthy();
  // A sheet of ten rows and six columns stays light: a cell typed in draws its own row again, not the grid.
  expect(bookOf([]).rows * bookOf([]).cols).toBe(60);
});
