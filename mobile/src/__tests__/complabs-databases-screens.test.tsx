// The database program on the phone, worked as a learner would: a field
// added and refused, a record entered, a query built in the grid with the
// sheets of choices, SQL written and its mistake put plainly, a
// relationship refused and made; then the whole mastery check done through
// the screen and checked by the website's own conditions.
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { useState } from "react";

import { labOf } from "@/features/labs/computer/catalogue";
import { DatabaseApp } from "@/features/labs/computer/databases/DatabaseApp";
import { DatabasesLab } from "@/features/labs/computer/databases/DatabasesLab";
import { tableOf, type Db } from "@/features/labs/computer/databases/db";
import { guided } from "@/features/labs/computer/databases/tasks";
import { checkTask } from "@/features/labs/computer/task";

// Whole tasks and checks are worked through the screen here: seconds alone, more
// when the suites run on a busy machine, where jest's 5 s timed them out falsely.
jest.setTimeout(60_000);

const mockRecord = jest.fn();
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: mockRecord }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
beforeEach(() => mockRecord.mockClear());

let db: Db;
function Held({ start }: { start: Db }) {
  const [d, set] = useState(start);
  return <DatabaseApp db={d} onChange={(next) => { db = next; set(next); }} />;
}
const hold = async (start: Db) => { db = start; await render(<Held start={start} />); };
const task = (id: string) => guided.find((t) => t.id === id)!;
const press = async (id: string) => { await fireEvent.press(screen.getByTestId(id)); };
const type = async (id: string, text: string) => { await fireEvent.changeText(screen.getByTestId(id), text); };
// A cell typed in and taken with the keyboard's return.
const enter = async (id: string, text: string) => { await type(id, text); await fireEvent(screen.getByTestId(id), "submitEditing"); };
const said = () => screen.getByTestId("db-said").props.children as string;
// A choice from a drop-down's sheet.
const choose = async (picker: string, value: string) => { await press(picker); await press(`${picker}-choice-${value}`); await press("dialog-confirm"); };
const create = async (what: "table" | "query", name: string) => { await press(what === "table" ? "db-new-table" : "db-new-query"); await type("db-name", name); await press("dialog-confirm"); };
async function design(fields: [string, string, string?][]) {
  for (const [name, t, size] of fields) {
    await type("db-new-field", name);
    await choose("db-new-type", t);
    await press("db-add-field");
    if (size && t === "text") await enter(`db-size-${name}`, size);
    else if (size) await choose(`db-num-${name}`, size);
  }
}
async function record(values: Record<string, string>, ticks: string[] = []) {
  for (const [k, v] of Object.entries(values)) await type(`db-new-${k}`, v);
  for (const k of ticks) await press(`db-new-${k}`);
  await press("db-add-record");
}
async function sql(name: string, text: string) { await create("query", name); await press("db-view-sql"); await type("db-sql", text); }

it("adds fields, refuses a key while two records share it, and sets it once they are put right", async () => {
  await hold(task("key").start());
  await press("db-key-StudentID");
  expect(said()).toMatch(/S004 is the StudentID of record 4 and of record 5/);
  await design([["Phone", "text", "11"]]);
  expect(tableOf(db, "Students")?.fields.at(-1)).toMatchObject({ name: "Phone", type: "text", size: 11 });
  await press("db-view-datasheet");
  await enter("db-cell-5-StudentID", "S005");
  await enter("db-cell-6-StudentID", "S006");
  // A value that does not fit stays in its cell, marked, with the reason said.
  await enter("db-cell-1-Score", "300");
  expect(said()).toMatch(/Score is a Byte, which holds 0 to 255/);
  await press("db-view-design");
  await press("db-key-StudentID");
  expect(checkTask(task("key"), db).done).toBe(true);
});

it("enters records in the form and sorts and filters the datasheet", async () => {
  await hold(task("form").start());
  expect(screen.getByTestId("db-record-at").props.children).toBe("Record 1 of 10");
  await press("db-new-record");
  for (const [k, v] of Object.entries({ StudentID: "S011", Surname: "Ogbu", FirstName: "Chika", Gender: "F", Class: "SS1", DateOfBirth: "21/10/2010", Score: "62" })) await type(`db-form-${k}`, v);
  await press("db-form-FeesPaid");
  await press("db-save-record");
  expect(tableOf(db, "Students")?.rows[10]).toEqual(["S011", "Ogbu", "Chika", "F", "SS1", "2010-10-21", 62, 1]);
  await press("db-view-datasheet");
  await press("db-filter");
  await press("db-filter-field-Class");
  await type("db-filter-value", "SS2");
  await press("dialog-confirm");
  await press("db-col-Score");
  await press("db-sort-desc");
  expect(checkTask(task("sort"), { ...db, tables: db.tables.map((t) => ({ ...t, rows: t.rows.slice(0, 10) })) }).done).toBe(true);
});

it("builds a query in the grid, reads its SQL, and puts an SQL mistake in plain words", async () => {
  await hold(task("andor").start());
  await create("query", "Needs help");
  await choose("db-qfield-1", "Students.Surname");
  await choose("db-qfield-2", "Students.Class");
  await choose("db-qfield-3", "Students.Score");
  await type("db-qcrit-1-2", "SS1");
  await type("db-qcrit-0-3", "<50");
  await press("db-view-sql");
  expect(screen.getByTestId("db-sql").props.value).toBe("SELECT Students.Surname, Students.Class, Students.Score\nFROM Students\nWHERE Students.Score < 50\n   OR Students.Class = 'SS1';");
  await press("db-run");
  expect(within(screen.getByTestId("db-result")).getByText("Danjuma")).toBeTruthy();
  await sql("Bad", "SELECT Surname FROM Students WHERE Class = SS2");
  await press("db-run");
  expect(screen.getByTestId("db-query-error").props.children).toMatch(/put it in single quotes: 'SS2'/);
});

it("refuses a relationship while a foreign key has no match, then makes it", async () => {
  await hold(task("relate").start());
  await choose("db-rel-parent", "Classes");
  await choose("db-rel-child", "Students");
  await choose("db-rel-fk", "Class");
  await press("db-rel-create");
  expect(said()).toMatch(/has Class S2, and no Classes record has that ClassCode/);
  await press("db-table-Students");
  await enter("db-cell-7-Class", "SS2");
  await press("db-rels");
  await choose("db-rel-fk", "Class");
  await press("db-rel-create");
  expect(checkTask(task("relate"), db).done).toBe(true);
  expect(screen.getByLabelText("Classes.ClassCode joined to Students.Class, one to many")).toBeTruthy();
});

it("the mastery check, done wholly through the screen, is mastered; a retake gives other tasks", async () => {
  await render(<DatabasesLab lab={labOf("databases")!} />);
  await fireEvent.press(screen.getByTestId("tab-check"));
  await press("check-start");
  // A table designed and filled.
  await create("table", "Residents");
  await design([["ResidentNo", "autonumber"], ["Surname", "text", "30"], ["Room", "text", "4"], ["DateArrived", "date"], ["FeePaid", "currency"], ["Prefect", "yesno"]]);
  await press("db-key-ResidentNo");
  await press("db-view-datasheet");
  await record({ Surname: "Adamu", Room: "B12", DateArrived: "09/09/2026", FeePaid: "45000" }, ["Prefect"]);
  await record({ Surname: "Effiong", Room: "A03", DateArrived: "11/09/2026", FeePaid: "30000" });
  await record({ Surname: "Oladele", Room: "B07", DateArrived: "14/09/2026", FeePaid: "45,000" });
  await press("task-finished");
  await press("check-next");
  // Queries on one table.
  await sql("Lagos credits", "SELECT Surname, Maths FROM Candidates WHERE State = 'Lagos' AND Maths >= 50 ORDER BY Maths DESC");
  await create("query", "North and east");
  await choose("db-qfield-1", "Candidates.ExamNo");
  await choose("db-qfield-2", "Candidates.Surname");
  await choose("db-qfield-3", "Candidates.State");
  await type("db-qcrit-0-3", "Kano");
  await type("db-qcrit-1-3", "Enugu");
  await sql("English average", "SELECT AVG(English) FROM Candidates");
  await press("task-finished");
  await press("check-next");
  // Two tables related and queried.
  await choose("db-rel-parent", "Customers");
  await choose("db-rel-child", "Orders");
  await choose("db-rel-fk", "CustomerID");
  await press("db-rel-create");
  await sql("Ikeja orders", "SELECT Customers.Name, Orders.OrderDate, Orders.Amount FROM Customers INNER JOIN Orders ON Customers.CustomerID = Orders.CustomerID WHERE Customers.Town = 'Ikeja' ORDER BY Orders.OrderDate DESC");
  await press("task-finished");
  await press("check-next");
  expect(screen.getByText("Mastered: Databases")).toBeTruthy();
  expect(screen.getByText("3 of 3")).toBeTruthy();
  expect(mockRecord).toHaveBeenCalledWith("databases", { kind: "check", passed: true });
  // A retake goes straight to the first task, the other version of it.
  await fireEvent.press(screen.getByText("Take it again"));
  expect(screen.getByText("Create a table named Members, with its primary key, and enter the three members.")).toBeTruthy();
});
