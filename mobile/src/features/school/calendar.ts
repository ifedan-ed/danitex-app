// Which school year and term a staff screen opens on: the school's current
// ones, or else what today falls in, as the website decides
// (web/src/staff/calendar.ts). Dates are YYYY-MM-DD and compare as text.
import type { SessionOut, TermOut } from "@/api/school";

export function pickSession(sessions: readonly SessionOut[], on: string): SessionOut | undefined {
  return sessions.find((s) => s.is_current) ?? sessions.find((s) => s.starts_on <= on && on <= s.ends_on) ?? sessions[0];
}

/** The current term, else the one today is in, else the last that has
 * begun, else the first. */
export function pickTerm(terms: readonly TermOut[], on: string): TermOut | undefined {
  const byStart = [...terms].sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  return terms.find((t) => t.is_current)
    ?? byStart.find((t) => t.starts_on <= on && on <= t.ends_on)
    ?? [...byStart].reverse().find((t) => t.starts_on <= on)
    ?? byStart[0];
}

/** Today in Lagos (danitex's schools' zone; the API decides a register's
 * day the same way), as YYYY-MM-DD. */
export function today(now: Date = new Date(), tz = "Africa/Lagos"): string {
  // en-CA writes dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The weekday `step` school days from `day` (Saturday and Sunday stepped over). */
export function schoolDay(day: string, step: 1 | -1): string {
  const d = new Date(`${day}T12:00:00Z`);
  do d.setUTCDate(d.getUTCDate() + step);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
}

/** Whether a day is a Saturday or Sunday: no register is kept. */
export function isWeekend(day: string): boolean {
  const wd = new Date(`${day}T12:00:00Z`).getUTCDay();
  return wd === 0 || wd === 6;
}

/** The day itself on a weekday; at a weekend, the Friday before. The
 * office's attendance opened on a Saturday with every class in red "Not
 * taken" (Android cloud test 2026-11-21): there was nothing to take. */
export function latestSchoolDay(day: string): string {
  return isWeekend(day) ? schoolDay(day, -1) : day;
}

/** "Friday 30 October", for a register's heading. */
export function dayTitle(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).replace(",", "");
}

/** "30 Oct 2026" from a date or a timestamp. */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: iso.length === 10 ? "UTC" : "Africa/Lagos" });
}

/** "2:05 pm" or "Yesterday" or "3 Nov", for a message list. */
export function whenShort(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = today(d);
  if (day === today(now)) return d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" });
  if (day === schoolDayBefore(today(now))) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" });
}

function schoolDayBefore(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
