// Dates as the API takes them (YYYY-MM-DD, a calendar day with no time or
// zone) and as the date picker needs them (a JavaScript Date). The picker
// works in the phone's own zone, so a day is built from its parts at noon
// local time and read back from its local parts: going through toISOString
// (UTC) would turn the 1st into the 31st for anyone west of Greenwich, and
// midnight is where daylight-saving jumps bite. Pure, so tests hold it.

/** "2026-11-30" → a Date at local noon that day; null for anything else. */
export function dayToDate(day: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day ?? "").trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
  // 2026-02-31 would roll into March: not a day.
  return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
}

/** A Date → "2026-11-30", by its local calendar day. */
export function dateToDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** "Mon 30 Nov 2026" for a day, as the picker's field shows it. */
export function dayLabel(day: string): string {
  const d = dayToDate(day);
  if (!d) return "";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

/** The day `n` days after `day` (negative for before). */
export function addDays(day: string, n: number): string {
  const d = dayToDate(day);
  if (!d) return day;
  d.setDate(d.getDate() + n);
  return dateToDay(d);
}
