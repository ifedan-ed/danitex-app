// A school exam's rules on the phone: what the list offers, why Safe Exam
// Browser exams and camera exams are not sat here, the PIN boxes, the
// countdown, the server's clock for saved_at, and what leaving the app
// logs.
import { leftTheApp, eventQueue } from "@/features/exams/proctor";
import { noResultText, verdict } from "@/features/exams/ExamResultScreen";
import { examLine } from "@/features/school/Results";
import {
  anchor, cameraReason, clockMoved, clockTone, isLastSection, nextSectionTitle, onBreak, startsAtText, leftNow, sectionRuns, myExamAction, myExamGroup, nextWhere, notInApp, pinFields, pinsProblem, sebReason, serverClock, windowText,
  type MyExam,
} from "@/features/exams/sitting";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

const exam = (over: Partial<MyExam> = {}): MyExam => ({
  id: 7, title: "Mid-term Test", subject_name: "Basic Science", duration_minutes: 20, opens_at: "2026-11-12T09:00:00Z", closes_at: "2026-11-12T12:00:00Z",
  phase: "open", attempts_left: 1, attempt_status: null, pin_mode: "candidate", proctoring: "hall", camera_required: false, snapshot_seconds: 45,
  consent_notice: "", instructions: "", result_policy: "after_close", seb_required: false, in_seb: false,
  // Sat in the hall: no permission to sit remotely ("" from the API).
  remote: "", ...over,
});

test("the list offers what the website offers for each exam", () => {
  expect(myExamAction(exam())).toEqual({ label: "Start", to: "sit", tone: "go" });
  expect(myExamAction(exam({ attempt_status: "in_progress" }))).toEqual({ label: "Continue", to: "sit", tone: "go" });
  expect(myExamAction(exam({ phase: "scheduled" }))).toEqual({ label: "Not open yet", to: null, tone: "wait" });
  expect(myExamAction(exam({ phase: "closed" }))).toEqual({ label: "Closed", to: null, tone: "done" });
  expect(myExamAction(exam({ attempt_status: "submitted", attempts_left: 0 }))).toEqual({ label: "See result", to: "result", tone: "done" });
  expect(myExamAction(exam({ attempt_status: "auto_submitted", attempts_left: 0, result_policy: "never" }))).toEqual({ label: "Submitted", to: null, tone: "done" });
  // A re-take the school granted, while the exam is open.
  expect(myExamAction(exam({ attempt_status: "submitted", attempts_left: 1 })).label).toBe("Sit again");
  expect([exam(), exam({ phase: "scheduled" }), exam({ phase: "closed" })].map(myExamGroup)).toEqual(["now", "soon", "done"]);
});

test("an exam set for Safe Exam Browser cannot be sat in the app, and it says why", () => {
  expect(sebReason(exam())).toBeNull();
  expect(sebReason(exam({ seb_required: true }))).toMatch(/Safe Exam Browser.*cannot be opened in this app/);
});

test("an exam that uses the camera is sat in a browser on a computer, required or not", () => {
  expect(cameraReason(exam())).toBeNull();
  for (const camera_required of [true, false]) {
    expect(cameraReason(exam({ proctoring: "remote", camera_required }))).toBe(
      "This exam uses your camera, so it has to be sat in a web browser on a computer. Sign in to your school's danitex there to sit it.");
  }
  // A hall exam runs here; the two that do not each say which they are,
  // Safe Exam Browser first when an exam is both.
  expect(notInApp(exam())).toBeNull();
  expect(notInApp(exam({ proctoring: "remote" }))).toMatchObject({ why: "camera", title: "Not in this app: sit it on a computer" });
  expect(notInApp(exam({ seb_required: true }))?.why).toBe("seb");
  expect(notInApp(exam({ seb_required: true, proctoring: "remote" }))?.why).toBe("seb");
});

test("the PIN boxes follow the exam's pin_mode and name the empty one", () => {
  expect(pinFields("exam")).toEqual({ pin: "Hall PIN (on the board)", examPin: null });
  expect(pinFields("both").examPin).toBe("Hall PIN (on the board)");
  expect(pinsProblem("candidate", " ", "")).toEqual({ box: "pin", message: "Type your own PIN from your slip." });
  expect(pinsProblem("both", "AB12", "")?.box).toBe("examPin");
  expect(pinsProblem("both", "AB12", "9911")).toBeNull();
});

test("the countdown runs from the server's seconds on the phone's monotonic clock", () => {
  const a = anchor(600, 1000);
  expect(leftNow(a, 1000)).toBe(600);
  expect(leftNow(a, 31_000)).toBe(570);
  expect(leftNow(a, 10_000_000)).toBe(0);
  expect([clockTone(601), clockTone(600), clockTone(120)]).toEqual(["calm", "warning", "danger"]);
});

test("saved_at is stamped on the server's clock, whatever the phone's date says", () => {
  // The phone is a day behind the server.
  const phone = Date.parse("2026-11-11T10:00:00Z");
  const stamp = serverClock("2026-11-12T10:00:00Z", phone);
  expect(stamp(phone + 90_000)).toBe("2026-11-12T10:01:30.000Z");
  // An unreadable server time leaves the phone's own.
  expect(serverClock("", phone)(phone)).toBe("2026-11-11T10:00:00.000Z");
});

test("the grid finds the next open question", () => {
  expect(nextWhere(5, 3, (i) => i === 1)).toBe(1);
  expect(nextWhere(5, 3, () => false)).toBeNull();
});

test("an exam's window reads in the school's time", () => {
  expect(windowText("2026-11-12T09:00:00Z", "2026-11-12T12:00:00Z")).toMatch(/^Thu,? 12 Nov,? 10:00 am – 1:00 pm$/i);
  expect(windowText("2026-11-12T09:00:00Z", "2026-11-14T12:00:00Z")).toMatch(/12 Nov.* – .*14 Nov/);
});

test("leaving the app is logged once per leaving", () => {
  expect(leftTheApp("active", "inactive")).toBe("the app was covered or left");
  expect(leftTheApp("active", "background")).toBe("the app was left");
  // iOS goes inactive, then background: one leaving.
  expect(leftTheApp("inactive", "background")).toBeNull();
  expect(leftTheApp("background", "active")).toBeNull();
});

test("events wait in a queue, go fifty at a time, and stay when a send fails", async () => {
  const sent: number[] = [];
  let fail = true;
  const q = eventQueue(async (ev) => { if (fail) throw new Error("offline"); sent.push(ev.length); }, () => new Date("2026-11-12T10:00:00Z"));
  for (let i = 0; i < 60; i++) q.add("focus_lost", "the app was left");
  await q.flush();
  expect(q.size()).toBe(60);
  fail = false;
  await q.flush();
  await q.flush();
  expect(sent).toEqual([50, 10]);
  expect(q.size()).toBe(0);
});

test("a result shows as the school allows", () => {
  expect(noResultText(403, "x")).toBe("Your school does not show results for this exam here.");
  expect(noResultText(409, "Results show once the exam has closed.")).toBe("Results show once the exam has closed.");
  expect(noResultText(500, "x")).toBeNull();
  expect(verdict({ pass_mark: null, passed: null, pending: 0, grade: null })).toBeNull();
  expect(verdict({ pass_mark: 50, passed: null, pending: 2, grade: null })).toEqual({ label: "Waiting for marking", tone: "warn" });
  expect(verdict({ pass_mark: 50, passed: true, pending: 0, grade: null })?.label).toBe("Pass");
  expect(verdict({ pass_mark: 50, passed: false, pending: 0, grade: null })?.label).toBe("Fail");
  // With grades, the grade is what the candidate sees.
  expect(verdict({ pass_mark: 50, passed: true, pending: 0, grade: "Distinction" })).toEqual({ label: "Distinction", tone: "ok" });
  expect(verdict({ pass_mark: 50, passed: false, pending: 0, grade: "Fail" })).toEqual({ label: "Fail", tone: "danger" });
  expect(examLine({ pending: 0, score: 18, max: 20, percent: 90, grade: "Distinction", passed: true })).toBe("18/20 · 90% · Distinction");
  expect(examLine({ pending: 1, score: 2, max: 20, percent: 10, grade: null, passed: null })).toBe("Being marked");
});

test("a paper in sections: a run each, its calculator, and the last timed section", () => {
  const runs = sectionRuns([{ title: "Reading and Writing", instructions: "", calculator: "none" }, { title: "Math", instructions: "", calculator: "graphing" }],
    [{ section: 0 }, { section: 0 }, { section: 1 }]);
  expect(runs.map((r) => [r.title, r.start, r.count, r.calculator])).toEqual([["Reading and Writing", 0, 2, "none"], ["Math", 2, 1, "graphing"]]);
  const sections = [{ title: "A", instructions: "", questions: 1, calculator: "none" as const, minutes: 32, state: "now" as const, break_minutes: null },
    { title: "B", instructions: "", questions: 1, calculator: "graphing" as const, minutes: 35, state: "next" as const, break_minutes: null }];
  expect(isLastSection({ sections, section_clock: { index: 0, break: false, ends: "", seconds_left: 60 } })).toBe(false);
  expect(isLastSection({ sections, section_clock: { index: 1, break: false, ends: "", seconds_left: 60 } })).toBe(true);
  // Untimed: one clock, so whatever runs is the paper's end.
  expect(isLastSection({ sections, section_clock: undefined })).toBe(true);
});

test("a break between timed sections: shown instead of the paper, the next section's title and start, and when to read the paper again", () => {
  const sections = [{ title: "Reading and Writing", instructions: "", questions: 1, calculator: "none" as const, minutes: 32, state: "done" as const, break_minutes: 10 },
    { title: "Math", instructions: "", questions: 1, calculator: "graphing" as const, minutes: 35, state: "next" as const, break_minutes: null }];
  const brk = { index: 0, break: true, ends: "2026-11-14T09:42:00Z", seconds_left: 600 };
  expect(onBreak({ section_clock: brk })).toBe(true);
  expect(onBreak({ section_clock: { ...brk, break: false } })).toBe(false);
  expect(onBreak({ section_clock: undefined })).toBe(false);
  expect(nextSectionTitle({ sections, section_clock: brk })).toBe("Math");
  expect(nextSectionTitle({ sections: [], section_clock: brk })).toBe("The next section");
  // The school's time, Lagos (UTC+1).
  expect(startsAtText(brk.ends)).toBe("10:42 am");
  // Into the break keeps the section's index; out of it moves it on: both
  // are a new paper to read.
  expect(clockMoved({ index: 0, break: false }, { index: 0, break: true })).toBe(true);
  expect(clockMoved({ index: 0, break: true }, { index: 1, break: false })).toBe(true);
  expect(clockMoved({ index: 0, break: true }, { index: 0, break: true })).toBe(false);
  expect(clockMoved({ index: 1 }, { index: 1, break: false })).toBe(false);
  expect(clockMoved(null, brk)).toBe(false);
});
