// Mentoring's rules for the screens, pure so they are tested without a
// server (docs/mentoring.md). Copied from web/src/mentoring/rules.ts and the
// website's initials (MentoringHome.tsx); keep them in step. The API decides
// every request itself.
import type { components } from "@/api/schema";
import { timeLabel } from "@/components/TimePicker.shared";

type S = components["schemas"];
export type MyMentoring = S["MyMentoringView"];
export type Mentorship = S["MentorshipView"];
export type Meeting = S["MeetingView"];
export type MeetingOne = S["MeetingOneView"];
export type PathwayStep = S["PathwayStepView"];
export type MeetingIn = S["MeetingIn"];

/** A meeting's lengths, in minutes. */
export const lengths = [15, 30, 45, 60, 90, 120] as const;

/** "45 minutes", "1 hour", "1.5 hours": a length as the form lists it. */
export function lengthLabel(n: number): string {
  return n < 60 ? `${n} minutes` : n === 60 ? "1 hour" : `${n / 60} hours`;
}

// Nigerian time: every meeting is booked and shown in it.
const lagos = "Africa/Lagos";

/** Today in Nigeria, as YYYY-MM-DD, for the date picker's lower bound. */
export function lagosToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: lagos, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** A moment's day and time in Nigeria, for the form when editing a meeting:
 * ["2026-11-20", "15:00"]. */
export function lagosParts(iso: string): [string, string] {
  const d = new Date(iso);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: lagos, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  return [lagosToday(d), time];
}

/** What the meeting form sends, booking or editing: the day and time as
 * chosen (Nigerian time; the API reads them so), the texts trimmed, no
 * manager as none. The link is always sent, "" for none: an edit replaces
 * the whole meeting, so leaving it out would clear it. */
export function meetingBody(f: { date: string; time: string; minutes: number; topic: string; agenda: string; manager: number; link: string }): MeetingIn {
  return { date: f.date, time: f.time, minutes: f.minutes, topic: f.topic.trim(), agenda: f.agenda.trim(), link: f.link.trim(), manager_id: f.manager || undefined };
}

/** What is wrong with a meeting link as typed, or "" when nothing is: none
 * at all is fine, anything else must be an https:// address. Only the first
 * look, so a slip shows at once; the API checks the address fully (a real
 * host, no spaces, at most 500 characters) and says what is wrong. */
export function linkProblem(link: string): string {
  const l = link.trim();
  return l === "" || /^https:\/\//i.test(l) ? "" : "Use an https:// link.";
}

/** Whether the form can be sent: a day, a time, a topic of three letters
 * or more (the API's own floor), as the website's button, and a link that
 * passes the first look. */
export function meetingReady(f: { date: string; time: string; topic: string; link: string }): boolean {
  return !!f.date && timeLabel(f.time) !== "" && f.topic.trim().length >= 3 && linkProblem(f.link) === "";
}

/** A short time in Nigeria: "Fri 20 Nov, 3:00 pm". */
export function lagosShort(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: lagos, weekday: "short", day: "numeric", month: "short" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: lagos, hour: "numeric", minute: "2-digit", hour12: true }).format(d).replace(/\s?([ap])m$/i, " $1m").toLowerCase();
  return `${day}, ${time}`;
}

/** Whether a meeting's start has passed: from then the mentor can say it
 * did not happen. */
export function hasStarted(m: { starts_at: string }, now = Date.now()): boolean {
  return Date.parse(m.starts_at) <= now;
}

/** The link Join opens, or "" when there is no Join: only a meeting still
 * booked and not yet over that has a link. People meet outside the app (a
 * Google Meet, Zoom or WhatsApp call the mentor or a manager added). */
export function joinLink(m: { status: string; over: boolean; link: string }): string {
  return m.status === "scheduled" && !m.over ? m.link : "";
}

export const statusLabel: Record<string, string> = { scheduled: "Booked", cancelled: "Cancelled", missed: "Did not happen" };

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}

/** The meetings still to come, soonest first, and the rest as the API
 * lists them (newest first), as the website's Meetings tab splits them. */
export function splitMeetings(meetings: readonly Meeting[], now = Date.now()): { upcoming: Meeting[]; past: Meeting[] } {
  const upcoming = meetings.filter((x) => x.status === "scheduled" && Date.parse(x.ends_at) > now).reverse();
  return { upcoming, past: meetings.filter((x) => !upcoming.includes(x)) };
}

/** A step's day as the pathway says it: "By 20 November 2026". */
export function byDay(due: string | undefined): string | undefined {
  if (!due) return undefined;
  return `By ${new Date(`${due}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`;
}

/** The scholar's answer to a mentoring as a badge (docs/mentoring.md, "The
 * scholar accepts"; the website's answerBadge in web/src/mentoring/rules.ts,
 * with the app's tones): to the scholar an invitation waiting for them; to
 * the mentor one still unanswered; a declined one. Accepted, or none, shows
 * nothing. */
export function answerBadge(answer: string | undefined, side: string): { label: string; tone: "brand" | "warn" | "danger" } | null {
  if (answer === "invited") return side === "scholar" ? { label: "Invitation", tone: "brand" } : { label: "Invited", tone: "warn" };
  if (answer === "declined") return { label: "Declined", tone: "danger" };
  return null;
}
