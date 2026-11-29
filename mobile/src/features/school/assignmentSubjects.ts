// The subjects a teacher may post work for in one class, carried from the
// Scores tab's Set work list to the class's assignments as one route
// parameter ("12:Mathematics,15:Further Mathematics"). Without it the app
// posted every subject teacher's work to the whole class, with no subject,
// where the website asks which subject it is for.

export type PostSubject = { id: number; name: string };

/** The route parameter for a list of subjects. */
export function subjectParam(list: readonly PostSubject[]): string {
  return list.map((s) => `${s.id}:${s.name.replace(/,/g, " ")}`).join(",");
}

/** The subjects back from the parameter; nothing for none or a bad one. */
export function subjectsFrom(param: string | undefined): PostSubject[] {
  if (!param) return [];
  return param.split(",").flatMap((part) => {
    const at = part.indexOf(":");
    const id = Number(part.slice(0, at));
    const name = part.slice(at + 1).trim();
    return at > 0 && Number.isInteger(id) && id > 0 && name ? [{ id, name }] : [];
  });
}
