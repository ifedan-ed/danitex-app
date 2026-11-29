// A day's register for one class arm: each student present, absent, late or
// excused (the website's web/src/staff/register.ts rules). Unmarked students
// stay unmarked; a save sends only the marks that changed.
import type { AttendanceMark, RosterEntry } from "@/api/school";

export const attendanceStatuses = ["present", "absent", "late", "excused"] as const;
export type AttendanceStatus = (typeof attendanceStatuses)[number];
export const attendanceLabels: Record<AttendanceStatus, string> = { present: "Present", absent: "Absent", late: "Late", excused: "Excused" };
export type Marks = Record<number, AttendanceStatus | "">;

const isStatus = (s: string): s is AttendanceStatus => (attendanceStatuses as readonly string[]).includes(s);

export function marksFrom(roster: readonly RosterEntry[], saved: readonly AttendanceMark[]): Marks {
  const by = new Map(saved.map((m) => [m.student_id, m.status]));
  const out: Marks = {};
  for (const s of roster) {
    const st = by.get(s.id) ?? "";
    out[s.id] = isStatus(st) ? st : "";
  }
  return out;
}

/** Everyone present at once (the usual morning), keeping nobody's other mark
 * unless asked: a teacher who marked two absent first then taps "Everyone
 * else present" does not lose those two. */
export function markRest(marks: Marks, status: AttendanceStatus): Marks {
  const out: Marks = {};
  for (const [id, m] of Object.entries(marks)) out[Number(id)] = m === "" ? status : m;
  return out;
}

/** The marks to send: only the changed ones (the API has no "unmarked"). */
export function changed(marks: Marks, saved: Marks): AttendanceMark[] {
  const out: AttendanceMark[] = [];
  for (const [id, status] of Object.entries(marks)) {
    if (status !== "" && status !== saved[Number(id)]) out.push({ student_id: Number(id), status });
  }
  return out;
}

export function counts(marks: Marks): Record<AttendanceStatus | "unmarked", number> {
  const c = { present: 0, absent: 0, late: 0, excused: 0, unmarked: 0 };
  for (const s of Object.values(marks)) c[s === "" ? "unmarked" : s]++;
  return c;
}

/** A tap on a student's row cycles present → absent → late → excused →
 * present: one thumb, no menu, for the rare marks past "present". */
export function cycle(m: AttendanceStatus | ""): AttendanceStatus {
  const i = m === "" ? -1 : attendanceStatuses.indexOf(m);
  return attendanceStatuses[(i + 1) % attendanceStatuses.length];
}

export function studentName(s: RosterEntry): string {
  return [s.last_name, s.first_name, s.middle_name].filter(Boolean).join(" ");
}
