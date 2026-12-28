// Reading the weekly timetable (docs/timetable.md), as the website does
// (web/src/timetable/week.ts). Days are 1 Monday to 7 Sunday. Pure.
import type { components } from "@/api/schema";

export type Timetable = components["schemas"]["TimetableOutBody"];
type Period = components["schemas"]["TimetablePeriod"];
type Lesson = components["schemas"]["TimetableLesson"];

export const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** The day it opens on: today, or the week's first when school is out. */
export function openOn(t: Timetable): number {
  const days = t.week.days ?? [];
  return days.includes(t.today) ? t.today : days[0] ?? 1;
}

export type Row = { period: Period; starts: string; ends: string; lessons: Lesson[] };

/** A day's periods in order, each at its times that day with what is in it;
 * a period not held that day is left out. */
export function dayRows(t: Timetable, day: number): Row[] {
  const out: Row[] = [];
  for (const period of t.week.periods ?? []) {
    const o = period.other?.find((x) => x.day === day);
    if (o && !o.held) continue;
    const { starts, ends } = o ?? period;
    out.push({ period, starts, ends, lessons: (t.lessons ?? []).filter((l) => l.day === day && l.period_id === period.id) });
  }
  return out.sort((a, b) => a.starts.localeCompare(b.starts));
}
