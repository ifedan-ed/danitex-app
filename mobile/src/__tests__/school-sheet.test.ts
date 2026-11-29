// The mark sheet's rules on the phone: what a mark may be, what the number
// pad lets through, the save queue that sends only changed marks and keeps
// what was typed while a save was on its way, and the cached sheet kept in
// step with what the school took.
import type { Sheet } from "@/api/school";
import {
  applyPending, changeCount, changes, completeCount, editRule, gridFrom, markSent, maxTotal, nextBox, nextGap, padKey, parseMark, rowTotal, setCell,
  sheetAfterSave, withUnsent,
} from "@/features/school/sheet";

const sheet = {
  class_subject: { id: 7, arm_id: 1, session_id: 1, subject_code: "MTH", subject_id: 1, subject_name: "Mathematics", teacher_id: 9 },
  components: [{ name: "CA1", weight: 20 }, { name: "CA2", weight: 20 }, { name: "Exam", weight: 60 }],
  rows: [
    { student_id: 1, name: "Okafor Adaeze", admission_no: "DSS/1", scores: { CA1: 15, CA2: null, Exam: null } },
    { student_id: 2, name: "Bello Musa", admission_no: "DSS/2", scores: { CA1: 18, CA2: 17, Exam: 50 } },
  ],
  status: "draft", term_id: 1,
} as unknown as Sheet;

test("a mark is blank or 0 to the weight, two decimals at most; a comma is a point", () => {
  expect(parseMark("", 20)).toEqual({ ok: true, value: null });
  expect(parseMark("12,5", 20)).toEqual({ ok: true, value: 12.5 });
  expect(parseMark("21", 20)).toMatchObject({ ok: false, message: "At most 20" });
  expect(parseMark("1.255", 20)).toMatchObject({ ok: false });
  expect(parseMark("abc", 20)).toMatchObject({ ok: false });
});

test("the pad cannot type a mark the API would refuse", () => {
  expect(padKey("2", "5", 20)).toBe("2");
  expect(padKey("1", "5", 20)).toBe("15");
  expect(padKey("", ".", 20)).toBe("0.");
  expect(padKey("7.25", "1", 20)).toBe("7.25");
  expect(padKey("7.", ".", 20)).toBe("7.");
  expect(padKey("0", "8", 20)).toBe("8");
  expect(padKey("15", "back", 20)).toBe("1");
});

test("the pad types half marks: nothing moves on after the 7 of 7.5", () => {
  let t = padKey("", "7", 10);
  t = padKey(t, ".", 10);
  t = padKey(t, "5", 10);
  expect(t).toBe("7.5");
});

test("a save sends only changed marks, and a cleared mark as null", () => {
  let g = gridFrom(sheet);
  expect(changes(g)).toEqual([]);
  g = setCell(g, 1, "CA2", "12");
  g = setCell(g, 2, "Exam", "");
  g = setCell(g, 2, "CA1", "99"); // refused: never sent
  expect(changes(g)).toEqual([{ student_id: 1, scores: { CA2: 12 } }, { student_id: 2, scores: { Exam: null } }]);
  expect(changeCount(g)).toBe(2);
});

test("marks typed while a save was on its way go with the next one", () => {
  let g = gridFrom(sheet);
  g = setCell(g, 1, "CA2", "12");
  const sent = changes(g);
  g = setCell(g, 1, "Exam", "40"); // typed during the save
  g = markSent(g, sent);
  expect(changes(g)).toEqual([{ student_id: 1, scores: { Exam: 40 } }]);
});

test("marks kept on the phone go back into a fresh sheet", () => {
  const g = applyPending(gridFrom(sheet), [{ student_id: 1, scores: { Exam: 55 } }, { student_id: 99, scores: { Exam: 1 } }]);
  expect(g.typed[1].Exam).toBe("55");
  expect(changes(g)).toEqual([{ student_id: 1, scores: { Exam: 55 } }]);
});

test("totals, completeness and the next box", () => {
  const g = gridFrom(sheet);
  expect(rowTotal(g, 2)).toBe(85);
  expect(rowTotal(g, 1)).toBe(15);
  expect(maxTotal(g)).toBe(100);
  expect(completeCount(g)).toBe(1);
  expect(nextBox(g, 0, 2)).toEqual([1, 0]);
  expect(nextBox(g, 1, 2)).toBeNull();
});

test("Next moves on to the next box still empty, past marks already in", () => {
  // Adaeze's CA2 then Exam are empty; Bello's row is full.
  let g = gridFrom(sheet);
  expect(nextGap(g, 0, 0)).toEqual([0, 1]);
  expect(nextGap(g, 0, 1)).toEqual([0, 2]);
  expect(nextGap(g, 0, 2)).toBeNull(); // only full boxes after it
  g = setCell(g, 2, "CA1", "");
  expect(nextGap(g, 0, 2)).toEqual([1, 0]);
});

test("who may change results at each stage", () => {
  expect(editRule("draft", false).mode).toBe("open");
  expect(editRule("submitted", false).mode).toBe("locked");
  expect(editRule("submitted", true).mode).toBe("open");
  expect(editRule("released", true).mode).toBe("reason");
});

// Cloud test 2026-11-20: marks a teacher saved were gone when the sheet was
// opened again, because the phone's cached copy was the sheet as first
// opened. What the school took goes into that copy.
test("the cached sheet takes the marks the school took, and only those", () => {
  const after = sheetAfterSave(sheet, [{ student_id: 1, scores: { CA2: 12, Exam: null } }]);
  expect(after.rows![0].scores).toEqual({ CA1: 15, CA2: 12, Exam: null });
  expect(after.rows![1]).toBe(sheet.rows![1]);
  // The original is not changed: the query cache holds it.
  expect(sheet.rows![0].scores.CA2).toBeNull();
  const g = gridFrom(after);
  expect(g.typed[1].CA2).toBe("12");
  expect(changes(g)).toEqual([]);
});

test("the school's copy read again keeps what is typed and not yet sent", () => {
  // On screen: CA2 typed, not yet sent.
  const screen = setCell(gridFrom(sheet), 1, "CA2", "12");
  // Meanwhile the office put in Adaeze's Exam.
  const fresh = { ...sheet, rows: [{ ...sheet.rows![0], scores: { CA1: 15, CA2: null, Exam: 44 } }, sheet.rows![1]] } as Sheet;
  const g = withUnsent(fresh, changes(screen));
  expect(g.typed[1]).toEqual({ CA1: "15", CA2: "12", Exam: "44" });
  expect(changes(g)).toEqual([{ student_id: 1, scores: { CA2: 12 } }]);
});
