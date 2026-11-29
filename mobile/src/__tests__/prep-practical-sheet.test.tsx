// A practical's sheet step on the phone: the worksheet's cells worked out
// by the computer lab's engine (the website's prep/formula.ts line for
// line) as they are typed in the bar, a formula copied down with its
// references moving, a tap on a cell pointing into a formula, the cells
// sent as the website sends them, and the step marked in the review. The
// practical is the website's own fixture (web/src/prep/practicalWork.dom.test.tsx).
import { fireEvent, render, screen } from "@testing-library/react-native";

import type { Practical, PracticalReveal } from "@/api/prep";
import { Sheet } from "@/features/labs/computer/sheets/formula";
import { answerOf, emptyWorking, missingParts, workingFrom } from "@/features/prep/practical";
import { PracticalCard } from "@/features/prep/PracticalCard";
import { copiedDown, fillDownTo, rulesLine, shownValue } from "@/features/prep/work";
import { PracticalMarks } from "@/features/prep/PracticalMarks";

// A loaded server renders a worksheet slowly; the steps are many.
jest.setTimeout(60_000);

const bill = { columns: 4, rows: 5,
  cells: { A1: "Item", B1: "Price", C1: "Qty", D1: "Amount", A2: "Book", B2: "250", C2: "4", A3: "Biro", B3: "600", C3: "2", A4: "Total" },
  targets: [{ cell: "D2", formula: true }, { cell: "D3", formula: true }, { cell: "D4", formula: true }] };

const task = (): Practical => ({
  aim: "To work out a bill.", apparatus: [], procedure: [], table: null as never, graph: null as never, asks_precautions: false, auto_marks: 3, hand_marks: 0,
  steps: [{ prompt: "Work out the amounts and the total.", kind: "sheet", marks: 3, sheet: bill }],
});

describe("the worksheet's rules", () => {
  test("a cell shows its value as a narrow cell does", () => {
    expect(shownValue({ kind: "number", num: 1 / 3 })).toBe("0.3333333333");
    expect(shownValue({ kind: "number", num: 2200 })).toBe("2200");
    expect(shownValue({ kind: "bool", bool: true })).toBe("TRUE");
    expect(shownValue(new Sheet(4, 5, { A1: "=1/0" }).value("A1"))).toBe("#DIV/0!");
  });

  test("a copy down goes as far as the data beside it, its references moving", () => {
    // From D2, column C has given cells down to row 3 (index 2).
    expect(fillDownTo(bill.cells, 3, 1)).toBe(2);
    expect(copiedDown(bill, { D2: "=B2*$C$2" }, 3, 1, 4)).toEqual({ D2: "=B2*$C$2", D3: "=B3*$C$2", D4: "=B4*$C$2" });
    // A given cell is passed over.
    expect(copiedDown(bill, { B1: "x" }, 1, 0, 3)).toEqual({ B1: "x" });
  });

  test("the cells are sent without the given ones, and read back", () => {
    const p = task();
    const w = { ...emptyWorking(p), sheets: [{ D2: "=B2*C2", D3: " ", A1: "Item" }] };
    expect(answerOf(p, w)).toBe(JSON.stringify({ sheets: [{ D2: "=B2*C2" }] }));
    expect(missingParts(p, w)).toEqual(["2 worksheet cells are not filled in"]);
    expect(workingFrom(p, answerOf(p, w)).sheets).toEqual([{ D2: "=B2*C2" }]);
    expect(workingFrom(p, "not json").sheets).toEqual([{}]);
  });

  test("an SQL step's rules are said in a line, as on the website", () => {
    expect(rulesLine({ order: "ordered", columns: "any" })).toBe("One SELECT query. The rows must come in the order asked for. The columns in any order.");
    expect(rulesLine({ modifies: "students", order: "any", columns: "ordered" }))
      .toBe("Change the students table with INSERT, UPDATE or DELETE; what is checked is the whole table afterwards. The rows may come in any order.");
  });
});

describe("the sheet step in the practical card", () => {
  test("fills a worksheet through its bar, shows the values, copies a formula down and sends the cells", async () => {
    const onAnswer = jest.fn();
    await render(<PracticalCard practical={task()} stem="A bill." label="Practical" locked={false} submitLabel="Check my practical" onAnswer={onAnswer} />);
    // The first cell to fill is chosen to start with.
    const bar = () => screen.getByLabelText(/^Worksheet for step 1: cell /);
    expect(bar().props.accessibilityLabel).toBe("Worksheet for step 1: cell D2");
    await fireEvent.changeText(bar(), "=B2*C2");
    expect(screen.getByLabelText("D2, to fill in: 1000 (=B2*C2)")).toBeTruthy();
    // Copied down to row 3 (as far as the data beside it), the references move.
    await fireEvent.press(screen.getByText("Copy down"));
    expect(screen.getByLabelText("D3, to fill in: 1200 (=B3*C3)")).toBeTruthy();
    // A given cell cannot be typed over.
    await fireEvent.press(screen.getByLabelText("C3, given: 2"));
    expect(bar().props.accessibilityLabel).toBe("Worksheet for step 1: cell C3, given");
    expect(bar().props.editable).toBe(false);
    // While a formula is typed, a tap on a cell puts its name in.
    await fireEvent.press(screen.getByLabelText("D4, to fill in: empty"));
    await fireEvent(bar(), "focus");
    await fireEvent.changeText(bar(), "=SUM(");
    await fireEvent(bar(), "selectionChange", { nativeEvent: { selection: { start: 5, end: 5 } } });
    await fireEvent.press(screen.getByLabelText("D2, to fill in: 1000 (=B2*C2)"));
    expect(bar().props.value).toBe("=SUM(D2");
    expect(screen.getByLabelText(/^D4, to fill in: #ERROR!/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(":"));
    await fireEvent.press(screen.getByLabelText("D3, to fill in: 1200 (=B3*C3)"));
    await fireEvent.press(screen.getByLabelText(")"));
    expect(screen.getByLabelText("D4, to fill in: 2200 (=SUM(D2:D3))")).toBeTruthy();
    await fireEvent.press(screen.getByText("Show formulas"));
    expect(screen.getByLabelText(/^D4, to fill in: =SUM\(D2:D3\)$/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId("practical-submit"));
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(JSON.parse(onAnswer.mock.calls[0][0])).toEqual({ sheets: [{ D2: "=B2*C2", D3: "=B3*C3", D4: "=SUM(D2:D3)" }] });
  });

  test("an unfilled cell is said before the practical is sent", async () => {
    const onAnswer = jest.fn();
    await render(<PracticalCard practical={task()} stem="A bill." label="Practical" locked={false} submitLabel="Check my practical" onAnswer={onAnswer} />);
    await fireEvent.changeText(screen.getByLabelText("Worksheet for step 1: cell D2"), "1000");
    await fireEvent.press(screen.getByTestId("practical-submit"));
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByText(/2 worksheet cells are not filled in/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("practical-submit"));
    expect(JSON.parse(onAnswer.mock.calls[0][0])).toEqual({ sheets: [{ D2: "1000" }] });
  });

  test("in practice the cells are checked by the walk-through, each said right or not yet", async () => {
    const onWalk = jest.fn(async () => ({ right: false, checked: true, cells: [true, false, false], hint: "Use a formula." }) as never);
    await render(<PracticalCard practical={task()} stem="A bill." label="Practical" locked={false} submitLabel="Check" onAnswer={jest.fn()} onWalk={onWalk} />);
    await fireEvent.changeText(screen.getByLabelText("Worksheet for step 1: cell D2"), "=B2*C2");
    await fireEvent.press(screen.getByText("Walk me through it"));
    await fireEvent.press(screen.getByText("Check this step"));
    expect(await screen.findByText("Not yet")).toBeTruthy();
    expect(screen.getByText("Use a formula.")).toBeTruthy();
    expect(screen.getByText("D2 right; D3 not yet; D4 not yet.")).toBeTruthy();
    expect(onWalk).toHaveBeenCalledWith({ part: "step", index: 0, column: 0, value: JSON.stringify({ D2: "=B2*C2" }) });
  });
});

describe("the sheet step marked in the review", () => {
  test("shows each cell against its right value, and a value typed where a formula was asked for", async () => {
    const t = task();
    const reveal = {
      practical: { aim: t.aim, rubric: [], precautions: [], steps: [{ prompt: "Work out the amounts and the total.", kind: "sheet", marks: 3, sheet: { ...bill,
        targets: [{ cell: "D2", formula: true, value: 1000 }, { cell: "D3", formula: true, value: 1200 }, { cell: "D4", formula: true, value: 2200, tolerance: 0.5 }],
        solution: { D2: "=B2*C2", D3: "=B3*C3", D4: "=SUM(D2:D3)" } } }] },
      score: 1, max: 3, self_marks: null, check: { table: null, graph: null, score: 1, marks: 3, steps: [{ checked: true, correct: false, score: 1, marks: 3, cells: [true, false, false] }] },
    } as unknown as PracticalReveal;
    const answer = JSON.stringify({ sheets: [{ D2: "=B2*C2", D3: "1200", D4: "=D2" }] });
    await render(<PracticalMarks task={t} reveal={reveal} answer={answer} />);
    expect(screen.getByText("1 of 3 cells right (1 of 3)")).toBeTruthy();
    expect(screen.getByText("A value typed: this cell asks for a formula.")).toBeTruthy();
    expect(screen.getByLabelText("D2, to fill in, right: 1000 (=B2*C2)")).toBeTruthy();
    expect(screen.getByLabelText("D4, to fill in, not right: 1000 (=D2)")).toBeTruthy();
    expect(screen.getByText("2200 (± 0.5)")).toBeTruthy();
    expect(screen.getByText("=SUM(D2:D3)")).toBeTruthy();
    // Locked: nothing in the review can be typed.
    expect(screen.getByLabelText("Your worksheet, marked: cell D2").props.editable).toBe(false);
    expect(screen.queryByText("Copy down")).toBeNull();
  });
});
