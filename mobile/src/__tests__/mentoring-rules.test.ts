// Mentoring's pure rules on the phone: Nigerian time for the booking form,
// what the form sends (the meeting link with it), the time picker's value,
// and when a meeting shows Join. The website's own tests (web/src/mentoring/rules.test.ts) hold the
// same rules there.
import { carrier, fromCarrier, timeLabel } from "@/components/TimePicker.shared";
import { joinLink, lagosParts, lagosToday, lengthLabel, linkProblem, meetingBody, meetingReady } from "@/features/mentoring/rules";
import { appRouteForLink } from "@/lib/links";

test("a day and a time are Nigeria's, whatever zone the phone is in", () => {
  // 23:30 UTC is already the next day in Lagos (UTC+1).
  expect(lagosToday(new Date("2026-11-19T23:30:00Z"))).toBe("2026-11-20");
  expect(lagosParts("2026-11-20T14:00:00Z")).toEqual(["2026-11-20", "15:00"]);
});

test("lengths read as people say them", () => {
  expect([15, 60, 90, 120].map(lengthLabel)).toEqual(["15 minutes", "1 hour", "1.5 hours", "2 hours"]);
});

test("the time picker's value is a wall time: read, shown and written back unchanged", () => {
  expect(timeLabel("16:05")).toBe("4:05 pm");
  expect(timeLabel("00:00")).toBe("12:00 am");
  expect(timeLabel("12:30")).toBe("12:30 pm");
  expect(timeLabel("24:00")).toBe("");
  expect(fromCarrier(carrier("09:35"))).toBe("09:35");
  // Nothing chosen yet opens at four in the afternoon.
  expect(fromCarrier(carrier(""))).toBe("16:00");
});

test("the form sends trimmed texts and no manager as none, and waits for a day, a time and a topic", () => {
  expect(meetingBody({ date: "2026-11-20", time: "16:00", minutes: 45, topic: "  Choosing a course ", agenda: " JAMB subjects\n", manager: 0, link: " https://meet.google.com/abc-defg-hij " }))
    .toEqual({ date: "2026-11-20", time: "16:00", minutes: 45, topic: "Choosing a course", agenda: "JAMB subjects", link: "https://meet.google.com/abc-defg-hij", manager_id: undefined });
  expect(meetingBody({ date: "2026-11-20", time: "16:00", minutes: 30, topic: "Abroad", agenda: "", manager: 7, link: "" })).toMatchObject({ manager_id: 7, link: "" });
  const f = { date: "2026-11-20", time: "16:00", topic: "JAMB", link: "" };
  expect(meetingReady(f)).toBe(true);
  expect(meetingReady({ ...f, date: "" })).toBe(false);
  expect(meetingReady({ ...f, time: "" })).toBe(false);
  expect(meetingReady({ ...f, topic: " ab " })).toBe(false);
  expect(meetingReady({ ...f, link: "http://meet.google.com/x" })).toBe(false);
});

test("a link is none, or an https address at first look; the API checks the rest", () => {
  expect(linkProblem("")).toBe("");
  expect(linkProblem("   ")).toBe("");
  expect(linkProblem("https://zoom.us/j/123")).toBe("");
  expect(linkProblem(" HTTPS://meet.google.com/abc ")).toBe("");
  expect(linkProblem("http://meet.google.com/abc")).toBe("Use an https:// link.");
  expect(linkProblem("meet.google.com/abc")).toBe("Use an https:// link.");
});

test("Join only for a meeting still booked, not over, with a link", () => {
  const m = { status: "scheduled", over: false, link: "https://meet.google.com/abc-defg-hij" };
  expect(joinLink(m)).toBe(m.link);
  expect(joinLink({ ...m, link: "" })).toBe("");
  expect(joinLink({ ...m, over: true })).toBe("");
  expect(joinLink({ ...m, status: "cancelled" })).toBe("");
});

test("the website's old call address has no app screen: it goes to the website", () => {
  const old = "https://app.danitex.org/mentoring/meetings/12/call";
  expect(appRouteForLink(old, "https://app.danitex.org", "prep")).toEqual({ kind: "web", url: old });
});
