// "Report a problem" (docs/mentoring.md, "Reporting a problem"): the reasons
// a person picks from and when the report may be sent. The API holds the
// same rules (internal/reports); pure, so the tests hold them here too.
export type Reason = "unsafe" | "inappropriate" | "unkind" | "not_responding" | "other";

/** The reasons in the order the sheet lists them, in plain words: most who
 * report are children or parents on a phone. */
export const REASONS: [Reason, string][] = [
  ["unsafe", "It made me feel unsafe"],
  ["inappropriate", "Something said or asked was not right"],
  ["unkind", "Unkind or rude"],
  ["not_responding", "Not answering, or missing meetings"],
  ["other", "Something else (say what)"],
];

export const MAX_NOTE = 2000;

/** Whether the report may be sent: a reason, and a few words when it is
 * "something else", where the reason alone says nothing. */
export function reportReady(reason: Reason | null, note: string): boolean {
  if (!reason) return false;
  const n = note.trim().length;
  if (n > MAX_NOTE) return false;
  return reason !== "other" || n >= 3;
}
