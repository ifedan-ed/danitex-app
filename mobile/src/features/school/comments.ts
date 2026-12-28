// A school's ready-made report card comments: what picking one puts in the
// remark's box (docs/schools-and-results.md, "Ready-made comments"). The same
// rules on the website (web/src/staff/comments.ts) and in the app
// (mobile/src/features/school/comments.ts).

export const maxRemark = 500;

/** The comment as it reads for this child: {name} is their first name. */
export function filled(comment: string, firstName: string): string {
  return comment.replace(/\{\s*name\s*\}/gi, () => firstName.trim());
}

/** The box after a comment is picked: an empty box, or one still holding
 * another ready-made comment untouched, takes the new one; words somebody
 * typed are kept and the comment follows them. Null: no room for it. */
export function picked(box: string, comment: string, list: readonly string[], firstName: string): string | null {
  const now = box.trim();
  const next = filled(comment, firstName);
  const out = now === "" || list.some((c) => filled(c, firstName) === now) ? next : `${now} ${next}`;
  return [...out].length > maxRemark ? null : out;
}
