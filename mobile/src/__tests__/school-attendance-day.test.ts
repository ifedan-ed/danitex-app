// The office's one day across the school: totals, each class's state, the
// classes still to take their register first, and who was away by class.
import type { SchoolDay } from "@/api/school";
import { armState, armsInOrder, awayByClass, summarise } from "@/features/school/attendanceDay";

const arm = (id: number, cls: string, roll: number, m: Partial<Record<"marked" | "present" | "late" | "absent" | "excused", number>> = {}) =>
  ({ arm_id: id, class: cls, form_teacher: "", roll, marked: 0, present: 0, late: 0, absent: 0, excused: 0, ...m });

const day: SchoolDay = {
  date: "2026-11-11", session_id: 1, session: "2026/2027",
  arms: [
    arm(1, "JSS1 A", 3, { marked: 3, present: 1, late: 1, absent: 1 }),
    arm(2, "JSS1 B", 2),
    arm(3, "JSS2 A", 2, { marked: 1, present: 1 }),
    arm(4, "SS3 A", 0),
  ],
  away: [
    { student_id: 9, arm_id: 1, name: "Bayo Adeyemi", admission_no: "D/2", status: "absent" },
    { student_id: 8, arm_id: 1, name: "Ada Okafor", admission_no: "D/1", status: "late" },
  ],
};

test("each class's register state", () => {
  expect((day.arms ?? []).map(armState)).toEqual(["taken", "none", "partial", "empty"]);
});

test("the day's totals count only classes with students", () => {
  expect(summarise(day)).toMatchObject({ classes: 3, taken: 1, roll: 7, present: 2, late: 1, absent: 1, excused: 0 });
  expect(summarise(day).inSchool).toBeCloseTo(3 / 4);
  expect(summarise({ ...day, arms: [] }).inSchool).toBe(0);
});

test("classes to act on come first, empty ones last", () => {
  expect(armsInOrder(day).map((a) => a.class)).toEqual(["JSS1 B", "JSS2 A", "JSS1 A", "SS3 A"]);
});

test("who was away, under their class", () => {
  const g = awayByClass(day);
  expect(g).toHaveLength(1);
  expect(g[0].arm.class).toBe("JSS1 A");
  expect(g[0].students.map((s) => s.name)).toEqual(["Bayo Adeyemi", "Ada Okafor"]);
});
