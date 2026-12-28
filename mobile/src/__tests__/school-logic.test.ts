// The School app's other rules: the register, remarks, fees and the Home
// dashboard by role.
import { changed, counts, cycle, markRest, marksFrom } from "@/features/school/register";
import { filled, picked } from "@/features/school/comments";
import { draftOf, isDone, toSave } from "@/features/school/remarks";
import { isOverdue, koboFrom, naira, proofProblem, totalOwed } from "@/features/school/fees";
import { tilesFor } from "@/features/school/dashboard";
import { pickSession, pickTerm, schoolDay } from "@/features/school/calendar";
import { rolesFrom } from "@/lib/roles";
import type { FeeMine, RosterEntry } from "@/api/school";

const roster = [1, 2, 3].map((id) => ({ id, first_name: "A", last_name: `S${id}`, middle_name: "", admission_no: `${id}`, gender: "f", status: "active" })) as RosterEntry[];

test("the register: everyone else present keeps the marks already made", () => {
  const saved = marksFrom(roster, [{ student_id: 2, status: "absent" }]);
  const now = markRest(saved, "present");
  expect(now).toEqual({ 1: "present", 2: "absent", 3: "present" });
  expect(changed(now, saved)).toEqual([{ student_id: 1, status: "present" }, { student_id: 3, status: "present" }]);
  expect(counts(now)).toMatchObject({ present: 2, absent: 1, unmarked: 0 });
  expect(cycle("")).toBe("present");
  expect(cycle("excused")).toBe("present");
});

test("ready-made comments: the name goes in, typed words stay, and a remark never runs over", () => {
  const list = ["{name} did well.", "Work harder, {Name}."];
  expect(filled(list[1], " Ada ")).toBe("Work harder, Ada.");
  expect(picked("", list[0], list, "Ada")).toBe("Ada did well.");
  expect(picked("Ada did well.", list[1], list, "Ada")).toBe("Work harder, Ada.");
  expect(picked("Bravo!", list[0], list, "Ada")).toBe("Bravo! Ada did well.");
  expect(picked("x".repeat(490), list[0], list, "Ada")).toBeNull();
});

test("remarks: a teacher's save never blanks the principal's", () => {
  const domains = [{ name: "Affective", traits: ["Punctuality"] }];
  const before = draftOf({ student_id: 1, name: "", first_name: "", admission_no: "", teacher_remark: "", principal_remark: "Good" }, undefined, domains);
  const now = { ...before, teacher: " Hard-working ", ratings: { Affective: { Punctuality: 4 } } };
  expect(toSave(before, now, false)).toEqual({ remarks: { teacher_remark: "Hard-working" }, ratings: { Affective: { Punctuality: 4 } } });
  expect(isDone(now, domains)).toBe(true);
  expect(isDone(before, domains)).toBe(false);
});

test("fees in kobo, written in naira", () => {
  expect(naira(8500000)).toBe("₦85,000");
  expect(naira(1050)).toBe("₦10.50");
  expect(koboFrom("50,000")).toBe(5000000);
  expect(koboFrom("12.5")).toBe(1250);
  expect(koboFrom("abc")).toBeNull();
  const list = [{ status: "part_paid", balance_kobo: 100, due_on: "2026-11-01" }, { status: "paid", balance_kobo: 0, due_on: null }, { status: "cancelled", balance_kobo: 900, due_on: null }] as FeeMine[];
  expect(totalOwed(list)).toBe(100);
  expect(isOverdue(list[0], "2026-11-11")).toBe(true);
  expect(proofProblem(200, 100)).toMatch(/more than/);
  expect(proofProblem(100, 100)).toBeNull();
});

test("Home's tiles follow the view's roles, the teacher's first", () => {
  // Within one view (staff) a teacher who is also a house master gets both.
  const teacherHouse = tilesFor(rolesFrom(["teacher", "house_master"])).map((t) => t.key);
  expect(teacherHouse[0]).toBe("scores");
  expect(teacherHouse).toEqual(expect.arrayContaining(["rollcall", "leave", "messages"]));
  expect(tilesFor(rolesFrom(["student"])).map((t) => t.key)).toEqual(["results", "timetable", "assignments", "exams", "leave"]);
  expect(tilesFor(rolesFrom(["gateman"])).map((t) => t.key)).toEqual(["gate", "leave"]);
  expect(tilesFor(rolesFrom(["parent"])).map((t) => t.key)).toEqual(["fees", "results", "timetable", "messages", "assignments", "leave"]);
  // A teacher's register is their form class's (while those are not known,
  // the form classes on Scores); the office's any class's.
  expect(tilesFor(rolesFrom(["teacher"])).find((t) => t.key === "register")?.href).toBe("/scores?show=forms");
  expect(tilesFor(rolesFrom(["admin"])).find((t) => t.key === "register")?.href).toBe("/school/registers");
  // Staff ask for leave for a student; a parent for their own child.
  expect(tilesFor(rolesFrom(["admin"])).find((t) => t.key === "leave")?.sub).toMatch(/Ask for a student/);
  expect(tilesFor(rolesFrom(["parent"])).find((t) => t.key === "leave")?.sub).toMatch(/Exeat/);
});

test("the school year and term a screen opens on", () => {
  const sessions = [{ id: 2, name: "old", starts_on: "2025-06-01", ends_on: "2026-04-01", is_current: false }, { id: 1, name: "now", starts_on: "2026-06-01", ends_on: "2027-04-01", is_current: true }];
  expect(pickSession(sessions, "2026-11-11")?.id).toBe(1);
  const terms = [{ id: 1, starts_on: "2026-09-01", ends_on: "2026-12-10", is_current: false }, { id: 2, starts_on: "2027-01-05", ends_on: "2027-04-01", is_current: false }] as never;
  expect(pickTerm(terms, "2026-11-11")?.id).toBe(1);
  expect(schoolDay("2026-11-13", 1)).toBe("2026-11-16");
});
