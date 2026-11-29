// The office's view of one day across the school (GET /schools/attendance),
// turned into what the screen shows: the day's totals, each class's state
// (register taken, partly taken, not yet, or no students), the classes
// still to take theirs first, and who was away, by class. Pure, so tests
// hold it.
import type { SchoolDay, SchoolDayArm, SchoolDayAway } from "@/api/school";

export type ArmState = "taken" | "partial" | "none" | "empty";

export function armState(a: SchoolDayArm): ArmState {
  if (a.roll === 0) return "empty";
  if (a.marked === 0) return "none";
  return a.marked >= a.roll ? "taken" : "partial";
}

export type DaySummary = {
  /** Classes with students, and how many have their register taken. */
  classes: number;
  taken: number;
  roll: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  /** Present or late, of those marked: how many are in school (0 to 1). */
  inSchool: number;
};

export function summarise(d: SchoolDay): DaySummary {
  const arms = (d.arms ?? []).filter((a) => a.roll > 0);
  const sum = (f: (a: SchoolDayArm) => number) => arms.reduce((n, a) => n + f(a), 0);
  const marked = sum((a) => a.marked);
  const present = sum((a) => a.present);
  const late = sum((a) => a.late);
  return {
    classes: arms.length,
    taken: arms.filter((a) => armState(a) === "taken").length,
    roll: sum((a) => a.roll),
    present, late,
    absent: sum((a) => a.absent),
    excused: sum((a) => a.excused),
    inSchool: marked ? (present + late) / marked : 0,
  };
}

/** The classes in the order the office acts on them: not yet taken first,
 * then partly taken, then taken; classes with no students last. Within
 * each, the school's own order (as the API lists them, by level). */
export function armsInOrder(d: SchoolDay): SchoolDayArm[] {
  const rank: Record<ArmState, number> = { none: 0, partial: 1, taken: 2, empty: 3 };
  return (d.arms ?? []).map((a, i) => ({ a, i })).sort((x, y) => rank[armState(x.a)] - rank[armState(y.a)] || x.i - y.i).map((x) => x.a);
}

/** Who was away, grouped under their class in the school's order. */
export function awayByClass(d: SchoolDay): { arm: SchoolDayArm; students: SchoolDayAway[] }[] {
  const byArm = new Map<number, SchoolDayAway[]>();
  for (const s of d.away ?? []) byArm.set(s.arm_id, [...(byArm.get(s.arm_id) ?? []), s]);
  return (d.arms ?? []).filter((a) => byArm.has(a.arm_id)).map((arm) => ({ arm, students: byArm.get(arm.arm_id)! }));
}
