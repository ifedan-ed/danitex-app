// The invigilator's side of a sitting on the phone (features/exams/live.ts).
import { addNotices, liveAction, pauseText, pollDelayMs, type ExamNotice } from "@/features/exams/live";

const notice = (id: number, body = `Message ${id}`): ExamNotice => ({ id, body, sent_at: "2026-11-13T09:00:00Z", student_id: null });

test("asks again as the server says, within sensible bounds", () => {
  expect(pollDelayMs(20)).toBe(20_000);
  expect(pollDelayMs(0)).toBe(20_000);
  expect(pollDelayMs(undefined)).toBe(20_000);
  expect(pollDelayMs(2)).toBe(10_000);
  expect(pollDelayMs(5, true)).toBe(5_000);
  expect(pollDelayMs(1, true)).toBe(5_000);
  expect(pollDelayMs(5, false)).toBe(10_000);
  expect(pollDelayMs(9999)).toBe(120_000);
});

test("a reply says carry on, pause, or leave for the result", () => {
  expect(liveAction({ status: "in_progress", paused: null })).toBe("run");
  expect(liveAction({ status: "in_progress", paused: { since: "2026-11-13T09:00:00Z", reason: "Fire drill" } })).toBe("paused");
  expect(liveAction({ status: "submitted", paused: null })).toBe("over");
  expect(liveAction({ status: "auto_submitted", paused: null })).toBe("over");
});

test("messages are shown once each, oldest first, and the newest id is kept", () => {
  let s = addNotices([], 0, [notice(3), notice(1)]);
  expect(s.notices.map((n) => n.id)).toEqual([1, 3]);
  expect(s.after).toBe(3);
  // A late reply carrying what was already shown adds nothing.
  s = addNotices(s.notices, s.after, [notice(3), notice(2)]);
  expect(s.notices.map((n) => n.id)).toEqual([1, 3]);
  s = addNotices(s.notices, s.after, [notice(4)]);
  expect(s.notices.map((n) => n.id)).toEqual([1, 3, 4]);
  expect(addNotices([], 5, null)).toEqual({ notices: [], after: 5 });
});

test("the pause says why when the invigilator gave a reason", () => {
  expect(pauseText({ since: "2026-11-13T09:00:00Z", reason: "Power cut" })).toBe("Reason: Power cut");
  expect(pauseText({ since: "2026-11-13T09:00:00Z", reason: "" })).toBe("Wait for the invigilator.");
});
