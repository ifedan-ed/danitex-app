// One student's remarks and ratings as the form teacher edits them, and what
// a save sends: only what changed, so a teacher's save never blanks the
// principal's remark (the website's web/src/staff/remarks.ts).
import type { RatingDomain, StudentRatings, StudentRemarks } from "@/api/school";

export type Draft = { teacher: string; principal: string; ratings: Record<string, Record<string, number | null>> };

export function draftOf(remarks: StudentRemarks | undefined, ratings: StudentRatings | undefined, domains: readonly RatingDomain[]): Draft {
  const out: Draft = { teacher: remarks?.teacher_remark ?? "", principal: remarks?.principal_remark ?? "", ratings: {} };
  const given = (ratings?.ratings ?? {}) as Record<string, Record<string, number | null | undefined>>;
  for (const d of domains) {
    out.ratings[d.name] = {};
    for (const t of d.traits ?? []) out.ratings[d.name][t] = given[d.name]?.[t] ?? null;
  }
  return out;
}

export type Save = {
  remarks: { teacher_remark?: string; principal_remark?: string } | null;
  ratings: Record<string, Record<string, number | null>> | null;
};

export function toSave(before: Draft, now: Draft, mayPrincipal: boolean): Save {
  const remarks: { teacher_remark?: string; principal_remark?: string } = {};
  if (now.teacher.trim() !== before.teacher.trim()) remarks.teacher_remark = now.teacher.trim();
  if (mayPrincipal && now.principal.trim() !== before.principal.trim()) remarks.principal_remark = now.principal.trim();
  const ratings: Record<string, Record<string, number | null>> = {};
  for (const [group, traits] of Object.entries(now.ratings)) {
    for (const [trait, v] of Object.entries(traits)) {
      if (v !== (before.ratings[group]?.[trait] ?? null)) (ratings[group] ??= {})[trait] = v;
    }
  }
  return { remarks: Object.keys(remarks).length ? remarks : null, ratings: Object.keys(ratings).length ? ratings : null };
}

/** Whether the draft has anything a save would send: what leaving the
 * student, or the screen, would throw away. */
export function isChanged(before: Draft, now: Draft, mayPrincipal: boolean): boolean {
  const s = toSave(before, now, mayPrincipal);
  return !!(s.remarks || s.ratings);
}

/** Finished: the form teacher's remark and every trait rated. */
export function isDone(d: Draft | undefined, domains: readonly RatingDomain[]): boolean {
  if (!d || d.teacher.trim() === "") return false;
  return domains.every((g) => (g.traits ?? []).every((t) => d.ratings[g.name]?.[t] != null));
}
